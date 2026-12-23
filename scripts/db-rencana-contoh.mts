/**
 * Tahap 6C: teks langkah 1 (rencana) pada hasil simulasi kasus contoh menyebut keenam langkah rencana,
 * termasuk Pembela dan Penguji, sama seperti agen asli.
 *
 *   npx tsx scripts/db-rencana-contoh.mts              tulis SQL ke scripts/sql/tahap6c-rencana-contoh.sql (tanpa DB)
 *   npx tsx scripts/db-rencana-contoh.mts --jalankan   jalankan berkas itu dalam satu transaksi (HANYA seizin pemilik)
 *
 * Hanya satu UPDATE pada langkah_agen.hasil untuk langkah susun_rencana di pemeriksaan simulasi bersama kasus contoh
 * yang teksnya masih teks lama. Tanpa INSERT ke log (tidak memicu "Perlu ditinjau lagi"), tanpa DELETE.
 * --jalankan menolak bila berkas berbeda dari SQL yang disusun ulang, dan membatalkan bila baris yang berubah bukan 3.
 */
import { config } from "dotenv";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { Pool } from "@neondatabase/serverless";
import { TEKS_RENCANA_CONTOH } from "../src/data/kasus-contoh";

const BERKAS = "scripts/sql/tahap6c-rencana-contoh.sql";
const TEKS_LAMA =
  "Rencana: 1) Membaca data pesanan dan chat; 2) Mencari syarat bukti Shopee; 3) Membaca dan membandingkan foto; 4) Menilai syarat bukti.";
const BARIS_DIHARAPKAN = 3;
const kutip = (s: string) => `'${s.replaceAll("'", "''")}'`;

export const isi = `-- Tahap 6C: teks langkah 1 (rencana) kasus contoh menyebut keenam langkah, termasuk Pembela dan Penguji.
-- Disusun otomatis oleh scripts/db-rencana-contoh.mts. Jangan diubah tangan.
-- Satu UPDATE pada langkah_agen.hasil. Tanpa INSERT, DELETE, DROP, TRUNCATE, atau ALTER.
-- Keputusan dan log tidak disentuh, jadi persetujuan yang ada tidak menjadi "Perlu ditinjau lagi".
-- Aman dijalankan ulang: baris yang sudah memakai teks baru tidak cocok lagi dengan syarat teks lama.
UPDATE langkah_agen AS l
SET hasil = ${kutip(TEKS_RENCANA_CONTOH)}
FROM pemeriksaan AS p
JOIN kasus AS k ON k.id = p.kasus_id
WHERE l.pemeriksaan_id = p.id
  AND k.contoh = true
  AND p.sumber = 'simulasi'
  AND p.sesi_id IS NULL
  AND p.status_argumen = 'selesai'
  AND l.alat = 'susun_rencana'
  AND l.hasil = ${kutip(TEKS_LAMA)};
`;

if (!process.argv.includes("--jalankan")) {
  mkdirSync("scripts/sql", { recursive: true });
  writeFileSync(BERKAS, isi);
  console.log(`SQL ditulis ke ${BERKAS}. Database tidak disentuh.`);
  process.exit(0);
}

if (readFileSync(BERKAS, "utf8") !== isi) {
  console.error(`${BERKAS} berbeda dari SQL yang disusun ulang. Tulis ulang dan tunjukkan lagi ke pemilik proyek.`);
  process.exit(2);
}
config({ path: [".env.local", ".env"], quiet: true });
const pool = new Pool({ connectionString: process.env.DATABASE_URL_UNPOOLED });
const klien = await pool.connect();
try {
  await klien.query("BEGIN");
  const r = await klien.query(isi);
  if (r.rowCount !== BARIS_DIHARAPKAN) throw new Error(`baris berubah ${r.rowCount}, diharapkan ${BARIS_DIHARAPKAN}`);
  await klien.query("COMMIT");
  console.log(`Selesai: ${r.rowCount} langkah rencana diperbarui.`);
} catch (e) {
  await klien.query("ROLLBACK").catch(() => {});
  console.error("Dibatalkan, tidak ada yang diubah:", (e as Error).message);
  process.exitCode = 1;
} finally {
  klien.release();
  await pool.end();
}
