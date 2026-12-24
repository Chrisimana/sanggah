import "server-only";
import { sql } from "drizzle-orm";
import { ambilDb, type Db } from "@/db/klien";
import { GalatAgen } from "@/lib/agen/koordinator";
import { batasHarian, batasMenit, waktuResetKuota } from "@/lib/agen/konfigurasi";
import { formatWaktu } from "@/lib/waktu";

/**
 * Kuota layanan AI, semuanya di database (bukan memori server) agar berlaku untuk semua pengunjung:
 * - pembatas per menit per model (jendela tetap 60 detik),
 * - pemakaian harian per model per tanggal Pasifik (reset kuota Google),
 * - jumlah pemeriksaan per sesi dan global per tanggal Pasifik.
 * Semua penambahan atomik: INSERT ... ON CONFLICT DO UPDATE ... WHERE jumlah < batas.
 */

export const TANGGAL_PASIFIK = sql`(now() AT TIME ZONE 'America/Los_Angeles')::date`;

type Eksekutor = Pick<Db, "execute">;

/** Coba ambil satu giliran per menit. Mengembalikan 0 jika dapat, atau milidetik sampai jendela berikutnya. */
export async function ambilGiliranMenit(model: string, db: Eksekutor = ambilDb()): Promise<number> {
  const batas = batasMenit(model);
  const r = await db.execute(sql`
    INSERT INTO pembatas_model_menit AS p (model, jendela_mulai, jumlah)
    VALUES (${model}, now(), 1)
    ON CONFLICT (model) DO UPDATE SET
      jendela_mulai = CASE WHEN p.jendela_mulai <= now() - interval '60 seconds' THEN now() ELSE p.jendela_mulai END,
      jumlah = CASE WHEN p.jendela_mulai <= now() - interval '60 seconds' THEN 1 ELSE p.jumlah + 1 END
    WHERE p.jendela_mulai <= now() - interval '60 seconds' OR p.jumlah < ${batas}
    RETURNING 1 AS ok`);
  if (r.rows.length) return 0;
  const t = await db.execute(sql`
    SELECT GREATEST(0, EXTRACT(EPOCH FROM (jendela_mulai + interval '60 seconds' - now())) * 1000)::int AS tunggu
    FROM pembatas_model_menit WHERE model = ${model}`);
  return Math.max(250, Number((t.rows[0] as { tunggu?: number } | undefined)?.tunggu ?? 1_000));
}

/** Tambah pemakaian harian model jika masih di bawah batas. false = kuota harian habis. */
export async function ambilJatahHarian(model: string, db: Eksekutor = ambilDb()): Promise<boolean> {
  const r = await db.execute(sql`
    INSERT INTO pemakaian_model_harian AS p (model, tanggal, jumlah_permintaan)
    VALUES (${model}, ${TANGGAL_PASIFIK}, 1)
    ON CONFLICT (model, tanggal) DO UPDATE SET jumlah_permintaan = p.jumlah_permintaan + 1, diperbarui_pada = now()
    WHERE p.jumlah_permintaan < ${batasHarian(model)}
    RETURNING jumlah_permintaan`);
  // Baris baru selalu bernilai 1; jika batas model 0, tetap tolak.
  return r.rows.length > 0 && batasHarian(model) > 0;
}

export async function sisaHarian(model: string, db: Eksekutor = ambilDb()): Promise<number> {
  const r = await db.execute(sql`
    SELECT jumlah_permintaan FROM pemakaian_model_harian WHERE model = ${model} AND tanggal = ${TANGGAL_PASIFIK}`);
  const dipakai = Number((r.rows[0] as { jumlah_permintaan?: number } | undefined)?.jumlah_permintaan ?? 0);
  return Math.max(0, batasHarian(model) - dipakai);
}

/**
 * Jatah satu permintaan: tunggu giliran per menit (paling lama maksTungguMs), lalu pemakaian harian.
 * Dipakai PortAgen.jatah.
 */
export async function jatahPermintaan(opsi: {
  model: string;
  maksTungguMs: number;
  saatMenunggu: () => Promise<void>;
  tidur: (ms: number, sinyal: AbortSignal) => Promise<void>;
  sinyal: AbortSignal;
}): Promise<void> {
  // Kuota harian yang sudah habis tidak perlu menunggu giliran per menit lebih dulu.
  if ((await sisaHarian(opsi.model)) < 1) throw new GalatAgen("kuota_habis", "Kuota harian model habis.");
  const mulai = Date.now();
  let sudahDiberitahu = false;
  for (;;) {
    const tunggu = await ambilGiliranMenit(opsi.model);
    if (tunggu === 0) break;
    if (Date.now() - mulai + tunggu > opsi.maksTungguMs) {
      throw new GalatAgen("antrean_penuh", "Giliran layanan AI tidak didapat dalam 60 detik.");
    }
    if (!sudahDiberitahu) {
      sudahDiberitahu = true;
      await opsi.saatMenunggu();
    }
    await opsi.tidur(tunggu, opsi.sinyal);
  }
  if (!(await ambilJatahHarian(opsi.model))) throw new GalatAgen("kuota_habis", "Kuota harian model habis.");
}

/** Tambah hitungan pemeriksaan per sesi dan global dalam transaksi pemanggil. false = batas tercapai. */
export async function ambilJatahPemeriksaan(
  tx: Eksekutor,
  sesiId: string,
  batas: { perSesi: number; global: number },
): Promise<"ok" | "sesi" | "global"> {
  const s = await tx.execute(sql`
    INSERT INTO kuota_pemeriksaan_sesi AS k (sesi_id, tanggal, jumlah)
    SELECT ${sesiId}, ${TANGGAL_PASIFIK}, 1 WHERE ${batas.perSesi} > 0
    ON CONFLICT (sesi_id, tanggal) DO UPDATE SET jumlah = k.jumlah + 1
    WHERE k.jumlah < ${batas.perSesi}
    RETURNING jumlah`);
  if (!s.rows.length) return "sesi";
  const g = await tx.execute(sql`
    INSERT INTO kuota_pemeriksaan_global AS k (tanggal, jumlah)
    SELECT ${TANGGAL_PASIFIK}, 1 WHERE ${batas.global} > 0
    ON CONFLICT (tanggal) DO UPDATE SET jumlah = k.jumlah + 1
    WHERE k.jumlah < ${batas.global}
    RETURNING jumlah`);
  if (!g.rows.length) return "global";
  return "ok";
}

/** Perkiraan waktu kuota tersedia kembali, dalam WIB. */
export function teksTersediaKembali(sekarang: Date = new Date()) {
  return `${formatWaktu(waktuResetKuota(sekarang).toISOString())} WIB`;
}

export const PESAN_KUOTA_HABIS = "Kuota pemeriksaan AI hari ini sudah habis. Kasus contoh tetap bisa dibuka.";

export function pesanKuotaHabis(sekarang: Date = new Date()) {
  return `${PESAN_KUOTA_HABIS} Perkiraan tersedia kembali: ${teksTersediaKembali(sekarang)}.`;
}
