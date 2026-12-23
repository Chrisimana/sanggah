import "server-only";
import { and, asc, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { ambilDb, schema } from "@/db/klien";
import { dariDbKekuatan } from "@/db/peta";
import { lipatKeputusan, sebabTinjau, type SebabTinjau } from "@/lib/keputusan";
import type { ArgumenDisetujui, AksiSeller, Keputusan } from "@/lib/types";

/**
 * Keadaan keputusan satu sesi atas satu kasus. Dipakai halaman kasus, berkas banding, daftar kasus,
 * dan server action putuskan (di dalam transaksi, sesudah kunci diambil).
 *
 * - "acuan": pemeriksaan SELESAI terbaru yang terlihat oleh sesi. Keputusan baru hanya boleh atasnya.
 * - "terbaru": pemeriksaan terbaru apa pun statusnya. Bila berbeda dari acuan, ia sedang berjalan atau gagal.
 */

type Db = ReturnType<typeof ambilDb>;
export type Pelaksana = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

const { pemeriksaan, keputusan, keputusanArgumen, bukti, logAktivitas } = schema;

export type BarisPemeriksaan = typeof pemeriksaan.$inferSelect;
type BarisKeputusan = typeof keputusan.$inferSelect;

export interface PersetujuanMentah {
  baris: BarisKeputusan;
  argumen: (typeof keputusanArgumen.$inferSelect)[];
  padaAcuan: boolean;
  usang: boolean;
  sebab: SebabTinjau[];
  fotoBaru: number[];
}

export interface KeadaanKeputusan {
  daftar: BarisPemeriksaan[];
  terbaru: BarisPemeriksaan | null;
  acuan: BarisPemeriksaan | null;
  aktif: BarisKeputusan | null;
  penilaianSeller: BarisKeputusan["kekuatanSeller"];
  persetujuan: PersetujuanMentah | null;
  /** Nomor foto sah yang disahkan sesudah pemeriksaan AI acuan dibuat. */
  fotoBelumDiperiksa: number[];
}

export function syaratPemeriksaanTerlihat(sesiId: string | null) {
  return sesiId ? or(isNull(pemeriksaan.sesiId), eq(pemeriksaan.sesiId, sesiId))! : isNull(pemeriksaan.sesiId);
}

export async function keadaanKeputusan(q: Pelaksana, sesiId: string | null, kasusId: string): Promise<KeadaanKeputusan> {
  const daftar = await q
    .select()
    .from(pemeriksaan)
    .where(and(eq(pemeriksaan.kasusId, kasusId), syaratPemeriksaanTerlihat(sesiId)))
    .orderBy(desc(pemeriksaan.dibuatPada), desc(pemeriksaan.id));
  const terbaru = daftar[0] ?? null;
  const iAcuan = daftar.findIndex((p) => p.status === "selesai");
  const acuan = iAcuan >= 0 ? daftar[iAcuan] : null;

  const fotoSetelah = async (batas: SQLWaktu) => {
    const baris = await q
      .select({ nomor: bukti.nomor })
      .from(bukti)
      .where(and(eq(bukti.kasusId, kasusId), eq(bukti.status, "sah"), gt(bukti.disahkanPada, batas)))
      .orderBy(asc(bukti.nomor));
    return baris.map((b) => b.nomor!).filter((n) => n !== null);
  };

  const fotoBelumDiperiksa =
    acuan && acuan.sumber === "ai" ? await fotoSetelah(sql`(SELECT dibuat_pada FROM pemeriksaan WHERE id = ${acuan.id})`) : [];

  const kosong: KeadaanKeputusan = {
    daftar,
    terbaru,
    acuan,
    aktif: null,
    penilaianSeller: null,
    persetujuan: null,
    fotoBelumDiperiksa,
  };
  if (!sesiId || daftar.length === 0) return kosong;

  const semua = await q
    .select()
    .from(keputusan)
    .where(and(eq(keputusan.sesiId, sesiId), inArray(keputusan.pemeriksaanId, daftar.map((p) => p.id))))
    .orderBy(asc(keputusan.dibuatPada), asc(keputusan.id));
  const lipat = new Map(daftar.map((p) => [p.id, lipatKeputusan(semua.filter((k) => k.pemeriksaanId === p.id))]));

  const padaAcuan = acuan ? lipat.get(acuan.id)! : { aktif: null, penilaianSeller: null };
  const aktif = padaAcuan.aktif;

  // Persetujuan yang relevan: atas acuan, atau (bila acuan belum diputuskan) atas pemeriksaan selesai sebelumnya.
  let setuju: BarisKeputusan | null = aktif?.aksi === "setujui" ? aktif : null;
  if (!aktif && acuan) {
    for (const p of daftar.slice(iAcuan + 1)) {
      const a = lipat.get(p.id)!.aktif;
      if (a?.aksi === "setujui" && (!setuju || a.dibuatPada > setuju.dibuatPada)) setuju = a;
    }
  }

  let persetujuan: PersetujuanMentah | null = null;
  if (setuju) {
    const waktuSetuju = sql`(SELECT dibuat_pada FROM keputusan WHERE id = ${setuju.id})`;
    const [fotoBaru, [agen], argumen] = await Promise.all([
      fotoSetelah(waktuSetuju),
      q
        .select({ ada: sql<boolean>`true` })
        .from(logAktivitas)
        .where(
          and(
            eq(logAktivitas.pemeriksaanId, setuju.pemeriksaanId),
            eq(logAktivitas.pelaku, "agen"),
            gt(logAktivitas.dibuatPada, waktuSetuju),
          ),
        )
        .limit(1),
      q.select().from(keputusanArgumen).where(eq(keputusanArgumen.keputusanId, setuju.id)).orderBy(asc(keputusanArgumen.urutan)),
    ]);
    const padaIni = setuju.pemeriksaanId === acuan?.id;
    const sebab = sebabTinjau({ fotoBaru, pemeriksaanBaruSelesai: !padaIni, hasilAgenBaru: !!agen });
    persetujuan = { baris: setuju, argumen, padaAcuan: padaIni, usang: sebab.length > 0, sebab, fotoBaru };
  }

  return { ...kosong, aktif, penilaianSeller: padaAcuan.penilaianSeller, persetujuan };
}

type SQLWaktu = ReturnType<typeof sql>;

const AKSI: Record<BarisKeputusan["aksi"], AksiSeller | null> = {
  setujui: "Setujui",
  ubah: "Ubah",
  tolak: "Tolak",
  batal: null,
};

export function keKeputusan(b: BarisKeputusan, argumen?: (typeof keputusanArgumen.$inferSelect)[]): Keputusan {
  return {
    id: b.id,
    pemeriksaanId: b.pemeriksaanId,
    aksi: AKSI[b.aksi] ?? "Tolak",
    kekuatanSeller: dariDbKekuatan(b.kekuatanSeller) ?? undefined,
    catatan: b.catatan ?? undefined,
    waktu: b.dibuatPada.toISOString(),
    argumen: argumen?.map(
      (a): ArgumenDisetujui => ({
        kode: a.kode,
        urutan: a.urutan,
        dipakai: a.dipakai,
        teksAi: a.teksAi,
        teksSeller: a.teksSeller,
      }),
    ),
  };
}

/** Argumen persetujuan aktif atas acuan, bila keputusan aktif adalah Setujui. */
export async function argumenKeputusan(q: Pelaksana, keputusanId: string) {
  return q.select().from(keputusanArgumen).where(eq(keputusanArgumen.keputusanId, keputusanId)).orderBy(asc(keputusanArgumen.urutan));
}

/**
 * Catat di log bila sesi ini punya persetujuan atas kasus dan persetujuan itu kini perlu ditinjau lagi.
 * Dipanggil sesudah foto disahkan atau pemeriksaan baru SELESAI, di transaksi yang sama.
 * Pemeriksaan yang gagal tidak memanggil fungsi ini.
 */
export async function catatPerluDitinjau(
  q: Pelaksana,
  kasusId: string,
  sesiId: string | null,
  sebab: string,
  pemeriksaanId?: string,
) {
  if (!sesiId) return;
  const k = await keadaanKeputusan(q, sesiId, kasusId);
  if (!k.persetujuan?.usang) return;
  await q.insert(logAktivitas).values({
    kasusId,
    sesiId,
    pemeriksaanId: pemeriksaanId ?? null,
    pelaku: "sistem",
    aksi: `Persetujuan perlu ditinjau lagi: ${sebab}. Berkas banding lama tidak bisa dicetak sebagai versi terbaru.`,
  });
}
