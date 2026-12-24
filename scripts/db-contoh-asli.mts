/**
 * Kasus contoh dengan foto dan hasil AI asli (tahap 8A menyiapkan, tahap 8B menjalankan SQL seizin pemilik).
 *
 *   npx tsx scripts/db-contoh-asli.mts --tulis
 *     Menulis foto ke public/kasus-asli/, src/data/kasus-asli.ts, dan SQL data serta SQL mundur di scripts/sql/.
 *     Tidak menyentuh database. Berkas yang sudah ada hanya ditulis ulang bila isinya sama persis (tidak pernah ditimpa
 *     dengan isi lain).
 *   node --env-file=.env.local --conditions=react-server --import tsx scripts/db-contoh-asli.mts --periksa [--skema nama]
 *     Hanya membaca: membandingkan isi database dengan salinan sumber (setiap kolom setiap baris, jumlah baris per
 *     tabel) dan sha256 foto statis. Melaporkan setiap perbedaan. Kode keluar 1 bila ada yang berubah atau hilang.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import {
  bacaSalinan,
  CATATAN_TIM_CADANGAN,
  KEPALA_SQL_ISI,
  KEPALA_SQL_MUNDUR,
  literal,
  sha256,
  sqlIsi,
  sqlMundur,
  SUMBER_ASLI,
  susunKasusAsli,
  TABEL_URUT,
  type KasusAsliTersusun,
} from "./contoh-asli/susun";

export const BERKAS_SQL_ISI = "scripts/sql/tahap8b-kasus-contoh-asli.sql";
export const BERKAS_SQL_MUNDUR = "scripts/sql/tahap8b-kasus-contoh-asli-mundur.sql";
export const BERKAS_DATA = "src/data/kasus-asli.ts";
export const BERKAS_CUPLIKAN = "src/data/cuplikan-beranda.ts";

/** Cuplikan beranda: kasus, foto sebelum dan sesudah, dan satu argumen Pembela beserta bantahan Penguji. */
export const PILIHAN_CUPLIKAN = { slug: "tutup-botol-hilang", fotoSebelum: 1, fotoSesudah: 3, argumen: "P1" } as const;

/** Lebar dan tinggi gambar WebP (VP8, VP8L, VP8X) dari isi berkas. */
export function ukuranWebp(b: Buffer): { lebar: number; tinggi: number } {
  if (b.toString("latin1", 0, 4) !== "RIFF" || b.toString("latin1", 8, 12) !== "WEBP") throw new Error("Bukan WebP.");
  const jenis = b.toString("latin1", 12, 16);
  if (jenis === "VP8X") return { lebar: 1 + b.readUIntLE(24, 3), tinggi: 1 + b.readUIntLE(27, 3) };
  if (jenis === "VP8 ") return { lebar: b.readUInt16LE(26) & 0x3fff, tinggi: b.readUInt16LE(28) & 0x3fff };
  if (jenis === "VP8L") {
    const v = b.readUInt32LE(21);
    return { lebar: 1 + (v & 0x3fff), tinggi: 1 + ((v >> 14) & 0x3fff) };
  }
  throw new Error(`Jenis WebP tidak dikenal: ${jenis}`);
}

const nilaiKolom = (x: unknown) => (x && typeof x === "object" && "v" in x ? (x as { v: unknown }).v : x);

export function isiBerkasCuplikan(kasus: KasusAsliTersusun[]): string {
  const k = kasus.find((x) => x.sumber.slug === PILIHAN_CUPLIKAN.slug);
  if (!k) throw new Error("Kasus cuplikan tidak ada.");
  const baris = (t: string) => k.baris.filter((b) => b.tabel === t).map((b) => b.kolom);
  const nomorBukti = new Map(baris("bukti").map((b) => [String(nilaiKolom(b.id)), Number(nilaiKolom(b.nomor))]));
  const argumen = baris("argumen");
  const rujukan = (id: unknown) =>
    baris("argumen_bukti")
      .filter((x) => nilaiKolom(x.argumen_id) === nilaiKolom(id))
      .sort((a, b) => Number(nilaiKolom(a.urutan)) - Number(nilaiKolom(b.urutan)))
      .map((x) => `B${nomorBukti.get(String(nilaiKolom(x.bukti_id)))}`);
  const pembela = argumen.find((a) => nilaiKolom(a.pihak) === "pembela" && nilaiKolom(a.kode) === PILIHAN_CUPLIKAN.argumen)!;
  const penguji = argumen.find((a) => nilaiKolom(a.pihak) === "penguji" && nilaiKolom(a.kode) === PILIHAN_CUPLIKAN.argumen)!;
  const p = baris("pemeriksaan")[0];
  const foto = (nomor: number) => {
    const f = k.foto.find((x) => x.foto.nomor === nomor)!;
    return { nomor, jenis: f.foto.jenis, berkas: f.foto.berkas, ...ukuranWebp(f.isi) };
  };
  const data = {
    slug: k.sumber.slug,
    judul: k.sumber.judul,
    kategori: nilaiKolom(k.baris.find((b) => b.tabel === "kasus")!.kolom.aturan_id),
    kekuatan: nilaiKolom(p.kekuatan),
    diperiksa: k.acuan,
    fotoSebelum: foto(PILIHAN_CUPLIKAN.fotoSebelum),
    fotoSesudah: foto(PILIHAN_CUPLIKAN.fotoSesudah),
    pembela: { kode: nilaiKolom(pembela.kode), isi: nilaiKolom(pembela.isi), bukti: rujukan(pembela.id) },
    penguji: { kode: nilaiKolom(penguji.kode), isi: nilaiKolom(penguji.isi), statusUji: nilaiKolom(penguji.status_uji), bukti: rujukan(penguji.id) },
  };
  return `/**
 * Cuplikan beranda dari kasus contoh asli "${k.sumber.judul}". DISUSUN scripts/db-contoh-asli.mts dari salinan hasil uji
 * yang sama dengan baris database; jangan diubah tangan. Teks Pembela dan Penguji (kolom argumen.isi) apa adanya;
 * Celah dan Penilaian dipisah saat tampil dengan pisahIsiBantahan. Ukuran foto dibaca dari berkasnya.
 */
export const CUPLIKAN_BERANDA = ${JSON.stringify(data, null, 2)} as const;
`;
}


export function susunSemua(): KasusAsliTersusun[] {
  return SUMBER_ASLI.map((s) => {
    const { salinan, mhtml } = bacaSalinan(s);
    return susunKasusAsli(s, salinan, mhtml);
  });
}

export function isiBerkasData(kasus: KasusAsliTersusun[]): string {
  const data = kasus.map((k) => ({
    slug: k.sumber.slug,
    judul: k.sumber.judul,
    catatanTim: CATATAN_TIM_CADANGAN,
    acuan: k.acuan,
    batasBanding: k.batasBanding,
    foto: k.foto.map((f) => f.foto),
  }));
  return `/**
 * Kasus contoh dengan foto milik tim dan hasil AI asli. DISUSUN scripts/db-contoh-asli.mts dari salinan hasil uji;
 * jangan diubah tangan. Baris database (tahap 8B) disusun dari sumber yang sama.
 * - catatanTim: catatan tim yang tampil terpisah dari jawaban AI.
 * - acuan: waktu pemeriksaan asli selesai; sisa waktu banding contoh dihitung dari waktu ini.
 * - foto: berkas statis di public/ beserta sha256 dan ukuran, untuk memeriksa salinan "Coba periksa sendiri".
 */
export interface FotoKasusAsli {
  nomor: number;
  jenis: "packing" | "label_resi" | "klaim_pembeli" | "barang_retur";
  berkas: string;
  sha256: string;
  ukuran: number;
  tipe: "image/webp";
}
export interface KasusAsli {
  slug: string;
  judul: string;
  catatanTim: string;
  acuan: string;
  batasBanding: string;
  foto: readonly FotoKasusAsli[];
}

export const CATATAN_TIM_CADANGAN = ${JSON.stringify(CATATAN_TIM_CADANGAN)};

export const KASUS_ASLI: readonly KasusAsli[] = ${JSON.stringify(data, null, 2).replace(new RegExp(JSON.stringify(CATATAN_TIM_CADANGAN).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"), "CATATAN_TIM_CADANGAN")};

export const kasusAsliDariSlug = (slug: string) => KASUS_ASLI.find((k) => k.slug === slug) ?? null;
`;
}

function tulisSama(berkas: string, isi: Buffer | string) {
  if (existsSync(berkas)) {
    const lama = readFileSync(berkas);
    if (Buffer.compare(lama, Buffer.from(isi)) !== 0) throw new Error(`${berkas} sudah ada dengan isi lain; tidak ditimpa.`);
    console.log(`sama: ${berkas}`);
    return;
  }
  writeFileSync(berkas, isi);
  console.log(`tulis: ${berkas}`);
}

/** Pelaksana kueri mentah (transaksi drizzle). */
export interface PelaksanaMentah {
  execute(q: ReturnType<typeof import("drizzle-orm").sql.raw>): Promise<{ rows: Record<string, unknown>[] }>;
}

/**
 * Bandingkan isi database dengan sumber: setiap kolom setiap baris (IS NOT DISTINCT FROM literal), dan jumlah baris
 * per tabel per kasus. Mengembalikan daftar perbedaan (kosong = sama). Tidak mengubah apa pun.
 */
export async function bandingkanDenganSumber(tx: PelaksanaMentah, kasus: KasusAsliTersusun[]): Promise<string[]> {
  const { sql } = await import("drizzle-orm");
  const beda: string[] = [];
  for (const k of kasus) {
    for (const b of k.baris) {
      const syarat = (kol: string[]) => kol.map((c) => `${c} IS NOT DISTINCT FROM ${literal(b.kolom[c])}`).join(" AND ");
      const ada = await tx.execute(sql.raw(`SELECT count(*)::int AS n FROM ${b.tabel} WHERE ${syarat(b.kunci)}`));
      if (Number(ada.rows[0].n) !== 1) {
        beda.push(`${k.sumber.slug}: ${b.tabel} ${b.kunci.map((c) => literal(b.kolom[c])).join(",")} tidak ada`);
        continue;
      }
      for (const c of Object.keys(b.kolom)) {
        if (b.kunci.includes(c)) continue;
        const r = await tx.execute(sql.raw(`SELECT count(*)::int AS n FROM ${b.tabel} WHERE ${syarat(b.kunci)} AND ${c} IS NOT DISTINCT FROM ${literal(b.kolom[c])}`));
        if (Number(r.rows[0].n) !== 1) beda.push(`${k.sumber.slug}: ${b.tabel}.${c} berubah (${b.kunci.map((x) => literal(b.kolom[x])).join(",")})`);
      }
    }
    // Tidak ada baris tambahan di bawah kasus ini, selain keputusan pengunjung (tidak berasal dari sumber).
    const kasusId = literal(k.baris.find((b) => b.tabel === "kasus")!.kolom.id);
    const hitung: Record<string, string> = {
      kasus: `SELECT count(*)::int AS n FROM kasus WHERE id = ${kasusId}`,
      pesan_chat: `SELECT count(*)::int AS n FROM pesan_chat WHERE kasus_id = ${kasusId}`,
      bukti: `SELECT count(*)::int AS n FROM bukti WHERE kasus_id = ${kasusId}`,
      pemeriksaan: `SELECT count(*)::int AS n FROM pemeriksaan WHERE kasus_id = ${kasusId}`,
      langkah_agen: `SELECT count(*)::int AS n FROM langkah_agen l JOIN pemeriksaan p ON p.id = l.pemeriksaan_id WHERE p.kasus_id = ${kasusId}`,
      hasil_syarat: `SELECT count(*)::int AS n FROM hasil_syarat h JOIN pemeriksaan p ON p.id = h.pemeriksaan_id WHERE p.kasus_id = ${kasusId}`,
      hasil_syarat_bukti: `SELECT count(*)::int AS n FROM hasil_syarat_bukti x JOIN bukti b ON b.id = x.bukti_id WHERE b.kasus_id = ${kasusId}`,
      temuan_foto: `SELECT count(*)::int AS n FROM temuan_foto t JOIN pemeriksaan p ON p.id = t.pemeriksaan_id WHERE p.kasus_id = ${kasusId}`,
      perbandingan_foto: `SELECT count(*)::int AS n FROM perbandingan_foto t JOIN pemeriksaan p ON p.id = t.pemeriksaan_id WHERE p.kasus_id = ${kasusId}`,
      argumen: `SELECT count(*)::int AS n FROM argumen a JOIN pemeriksaan p ON p.id = a.pemeriksaan_id WHERE p.kasus_id = ${kasusId}`,
      argumen_bukti: `SELECT count(*)::int AS n FROM argumen_bukti x JOIN bukti b ON b.id = x.bukti_id WHERE b.kasus_id = ${kasusId}`,
      panggilan_model: `SELECT count(*)::int AS n FROM panggilan_model t JOIN pemeriksaan p ON p.id = t.pemeriksaan_id WHERE p.kasus_id = ${kasusId}`,
    };
    for (const t of TABEL_URUT) {
      const r = await tx.execute(sql.raw(hitung[t]));
      const harap = k.baris.filter((b) => b.tabel === t).length;
      if (Number(r.rows[0].n) !== harap) beda.push(`${k.sumber.slug}: ${t} berisi ${r.rows[0].n} baris, seharusnya ${harap}`);
    }
  }
  return beda;
}

async function periksa(kasus: KasusAsliTersusun[], skema: string | undefined) {
  const { sql } = await import("drizzle-orm");
  const { buatDb } = await import("../src/db/klien");
  const url = process.env.DATABASE_URL_UNPOOLED;
  if (!url) throw new Error("DATABASE_URL_UNPOOLED belum diisi.");
  if (skema && !/^uji_[a-z0-9_]{1,40}$/.test(skema)) throw new Error("Nama skema uji tidak sah.");
  const { db, pool } = buatDb(url);
  const beda: string[] = [];
  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql.raw("SET TRANSACTION READ ONLY"));
      if (skema) await tx.execute(sql.raw(`SET LOCAL search_path TO "${skema}", public`));
      beda.push(...(await bandingkanDenganSumber(tx as unknown as PelaksanaMentah, kasus)));
    });
  } finally {
    await pool.end();
  }
  for (const k of kasus) {
    for (const f of k.foto) {
      const p = `public${f.foto.berkas}`;
      if (!existsSync(p)) beda.push(`${k.sumber.slug}: ${p} tidak ada`);
      else if (sha256(readFileSync(p)) !== f.foto.sha256) beda.push(`${k.sumber.slug}: ${p} berubah`);
    }
  }
  if (beda.length) {
    console.log(`BERBEDA (${beda.length}):`);
    for (const b of beda) console.log(`- ${b}`);
    return 1;
  }
  console.log(`Sama dengan sumber: ${kasus.length} kasus, ${kasus.reduce((n, k) => n + k.baris.length, 0)} baris, ${kasus.reduce((n, k) => n + k.foto.length, 0)} foto.`);
  return 0;
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("scripts/db-contoh-asli.mts")) {
  const { values } = parseArgs({ options: { tulis: { type: "boolean" }, periksa: { type: "boolean" }, skema: { type: "string" } } });
  const kasus = susunSemua();
  if (values.tulis) {
    mkdirSync("public/kasus-asli", { recursive: true });
    for (const k of kasus) for (const f of k.foto) tulisSama(`public${f.foto.berkas}`, f.isi);
    tulisSama(BERKAS_DATA, isiBerkasData(kasus));
    tulisSama(BERKAS_CUPLIKAN, isiBerkasCuplikan(kasus));
    tulisSama(BERKAS_SQL_ISI, `${KEPALA_SQL_ISI}\nBEGIN;\n\n${sqlIsi(kasus)}\nCOMMIT;\n`);
    tulisSama(BERKAS_SQL_MUNDUR, `${KEPALA_SQL_MUNDUR}\nBEGIN;\n${sqlMundur(kasus)}COMMIT;\n`);
  } else if (values.periksa) {
    process.exit(await periksa(kasus, values.skema));
  } else {
    for (const k of kasus) console.log(`${k.sumber.slug}: ${k.baris.length} baris, ${k.foto.length} foto, acuan ${k.acuan}`);
    console.log("Pakai --tulis atau --periksa.");
  }
}
