// Penjaga data pengunjung untuk uji tampilan (HANYA BACA). Uji tampilan memakai database yang sama dengan produksi.
// Sebelum uji: catat kasus pengunjung yang sudah ada (termasuk yang sudah kedaluwarsa) dan waktu mulai.
// Sesudah uji: semua kasus itu harus masih ada, dan tidak ada baris log_pembersihan sumber "kasus_baru" sejak mulai
// (pembersihan kecil dilewati di mode AI tiruan). Kasus yang hilang hanya dimaafkan bila ada putaran cron atau manual
// yang tercatat di log_pembersihan selama uji (itu bukan perbuatan skrip ini).
import { createRequire } from "node:module";

export async function buatPenjagaData(proyek) {
  const req = createRequire(`${proyek}package.json`);
  req("dotenv").config({ path: [`${proyek}.env.local`], quiet: true });
  const url = process.env.DATABASE_URL;
  if (!url) return null;
  const sql = req("@neondatabase/serverless").neon(url);
  const [{ mulai }] = await sql.query("SELECT now() AS mulai");
  const awal = await sql.query("SELECT id::text AS id, (kedaluwarsa_pada < now()) AS kedaluwarsa FROM kasus WHERE NOT contoh");
  return {
    jumlahAwal: awal.length,
    jumlahKedaluwarsa: awal.filter((k) => k.kedaluwarsa).length,
    /** Kueri HANYA BACA untuk uji (dipakai uji hak akses): selain satu SELECT ditolak. */
    async baca(kueri, param = []) {
      if (!/^\s*SELECT\b/i.test(kueri) || kueri.includes(";")) throw new Error("hanya SELECT");
      return sql.query(kueri, param);
    },
    async periksa() {
      const ids = new Set((await sql.query("SELECT id::text AS id FROM kasus WHERE NOT contoh")).map((k) => k.id));
      const hilang = awal.filter((k) => !ids.has(k.id));
      const log = await sql.query("SELECT sumber, count(*)::int AS n FROM log_pembersihan WHERE dijalankan_pada >= $1 GROUP BY sumber", [mulai]);
      const n = (s) => log.find((x) => x.sumber === s)?.n ?? 0;
      return {
        hilang: hilang.length,
        hilangKedaluwarsa: hilang.filter((k) => k.kedaluwarsa).length,
        logKasusBaru: n("kasus_baru"),
        logCronAtauManual: n("cron") + n("manual"),
      };
    },
  };
}
