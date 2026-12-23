/**
 * Tahap 6A: tambahkan hasil pemeriksaan simulasi dengan alur agen asli ke 3 kasus contoh yang sudah ada di database.
 *
 *   npx tsx scripts/db-perbarui-contoh.mts              tulis SQL ke scripts/sql/tahap6a-kasus-contoh.sql (tanpa DB)
 *   npx tsx scripts/db-perbarui-contoh.mts --jalankan   jalankan berkas SQL itu dalam satu transaksi (seizin pemilik)
 *
 * --jalankan hanya menjalankan berkas yang sama persis dengan yang disusun dari src/data/kasus-contoh.ts, jadi SQL
 * yang dijalankan adalah SQL yang sudah ditunjukkan. Isinya hanya INSERT dan satu UPDATE klaim_seller yang masih
 * kosong; tanpa DELETE, DROP, atau TRUNCATE. Keputusan dan log yang ada tidak disentuh.
 */
import { config } from "dotenv";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { Pool } from "@neondatabase/serverless";
import { kasusContoh } from "../src/data/kasus-contoh";
import { sqlSemuaContoh } from "../src/db/kasus-contoh-sql";

const BERKAS = "scripts/sql/tahap6a-kasus-contoh.sql";
const KEPALA = `-- Tahap 6A: hasil pemeriksaan simulasi kasus contoh dengan alur agen asli.
-- Disusun otomatis dari src/data/kasus-contoh.ts oleh scripts/db-perbarui-contoh.mts. Jangan diubah tangan.
-- Hanya INSERT, ditambah UPDATE kasus.klaim_seller yang masih NULL. Tanpa DELETE, DROP, atau TRUNCATE.
-- Keputusan, keputusan_argumen, dan log_aktivitas yang ada tidak diubah. Hasil simulasi lama tetap tersimpan.
-- Aman dijalankan ulang: kasus yang sudah punya pemeriksaan simulasi dengan uji argumen selesai dilewati.

`;

const isi = KEPALA + sqlSemuaContoh(kasusContoh, "sekarang");

if (!process.argv.includes("--jalankan")) {
  // Berkas 6A sudah dijalankan (23 Des 2026) dan menjadi catatan SQL yang dijalankan; jangan ditimpa.
  if (existsSync(BERKAS)) {
    console.log(`${BERKAS} sudah ada dan sudah dijalankan. Tidak ditimpa.`);
    process.exit(0);
  }
  mkdirSync("scripts/sql", { recursive: true });
  writeFileSync(BERKAS, isi);
  console.log(`SQL ditulis ke ${BERKAS} (${isi.split("\n").length} baris). Database tidak disentuh.`);
  process.exit(0);
}

let tersimpan: string;
try {
  tersimpan = readFileSync(BERKAS, "utf8");
} catch {
  console.error(`${BERKAS} belum ada. Jalankan tanpa --jalankan dulu dan tunjukkan isinya ke pemilik proyek.`);
  process.exit(2);
}
if (tersimpan !== isi) {
  console.error(`${BERKAS} berbeda dari data contoh saat ini. Tulis ulang berkasnya dan tunjukkan lagi sebelum menjalankan.`);
  process.exit(2);
}

config({ path: [".env.local", ".env"], quiet: true });
const url = process.env.DATABASE_URL_UNPOOLED;
if (!url) {
  console.error("DATABASE_URL_UNPOOLED belum diisi.");
  process.exit(2);
}

const pool = new Pool({ connectionString: url });
const klien = await pool.connect();
const hitung = async () =>
  (
    await klien.query(
      `SELECT k.slug,
         (SELECT count(*)::int FROM pemeriksaan p WHERE p.kasus_id = k.id) AS pemeriksaan,
         (SELECT count(*)::int FROM keputusan x JOIN pemeriksaan p ON p.id = x.pemeriksaan_id WHERE p.kasus_id = k.id) AS keputusan,
         (SELECT count(*)::int FROM log_aktivitas l WHERE l.kasus_id = k.id) AS log,
         k.klaim_seller IS NOT NULL AS ada_klaim
       FROM kasus k WHERE k.contoh = true ORDER BY k.slug`,
    )
  ).rows;
try {
  const sebelum = await hitung();
  await klien.query("BEGIN");
  await klien.query(tersimpan);
  await klien.query("COMMIT");
  const sesudah = await hitung();
  console.log("Sebelum:", JSON.stringify(sebelum));
  console.log("Sesudah:", JSON.stringify(sesudah));
} catch (e) {
  await klien.query("ROLLBACK").catch(() => {});
  console.error("Gagal, tidak ada yang diubah:", (e as Error).message);
  process.exitCode = 1;
} finally {
  klien.release();
  await pool.end();
}
