/**
 * Tahap 8B: jalankan SQL data kasus contoh asli SATU kali (seizin pemilik).
 *
 *   node --env-file=.env.local --conditions=react-server --import tsx scripts/db-jalankan-contoh-asli.mts \
 *     --sha256 <sha256 berkas SQL> --keluar <laporan.md>
 *
 * Syarat, semuanya di dalam satu transaksi; bila satu saja tidak terpenuhi, transaksi di-ROLLBACK:
 * - sha256 berkas sama dengan --sha256;
 * - isi berkas hanya INSERT (ditambah satu blok DO penjaga yang hanya membaca), dibungkus BEGIN/COMMIT;
 * - kasus asli belum ada (penjaga di SQL);
 * - setelah dijalankan, tepat 133 baris di bawah ketiga kasus, dan isinya sama dengan sumber (setiap kolom).
 * Lalu COMMIT. Tidak menimpa laporan yang sudah ada.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { sql } from "drizzle-orm";
import { buatDb } from "../src/db/klien";
import { BERKAS_SQL_ISI, bandingkanDenganSumber, susunSemua, type PelaksanaMentah } from "./db-contoh-asli.mjs";

const HARAP_BARIS = 133;
const { values } = parseArgs({ options: { sha256: { type: "string" }, keluar: { type: "string" }, coba: { type: "boolean" } } });
if (!values.sha256 || !values.keluar) throw new Error("Pakai --sha256 <hash> --keluar <laporan.md>.");
if (existsSync(values.keluar)) throw new Error(`${values.keluar} sudah ada; tidak ditimpa.`);
const url = process.env.DATABASE_URL_UNPOOLED;
if (!url) throw new Error("DATABASE_URL_UNPOOLED belum diisi.");

const catatan: string[] = [];
const catat = (t: string) => (catatan.push(t), console.log(t));
const isi = readFileSync(BERKAS_SQL_ISI);
const sha = createHash("sha256").update(isi).digest("hex");
const teks = isi.toString("utf8");
class Batal extends Error {}
class Coba extends Error {}

function tulisLaporan(status: string) {
  writeFileSync(
    values.keluar!,
    `# Tahap 8B: SQL data kasus contoh asli\n\nWaktu ${new Date().toISOString()}. Berkas ${BERKAS_SQL_ISI}, sha256 ${sha}.\n\nStatus: **${status}**\n\n\`\`\`\n${catatan.join("\n")}\n\`\`\`\n`,
  );
}

if (sha !== values.sha256) {
  catat(`DITOLAK: sha256 berkas ${sha} tidak sama dengan ${values.sha256}.`);
  tulisLaporan("DIBATALKAN, tidak ada yang dijalankan");
  process.exit(1);
}
catat(`sha256 sama: ${sha}`);

// Bentuk berkas: BEGIN; [DO penjaga] [INSERT ...]* COMMIT;
const tanpaKomentar = teks.replace(/^--.*$/gm, "");
const tubuh = tanpaKomentar.trim();
if (!tubuh.startsWith("BEGIN;") || !tubuh.endsWith("COMMIT;")) throw new Error("Berkas tidak dibungkus BEGIN/COMMIT.");
const inti = tubuh.slice("BEGIN;".length, -"COMMIT;".length);
const tanpaString = inti.replace(/'(?:[^']|'')*'/g, "''");
const perintah = tanpaString
  .split(/;\s*\n/)
  .map((s) => s.trim())
  .filter(Boolean)
  .map((s) => s.split(/\s+/)[0].toUpperCase());
const jenis = [...new Set(perintah)];
const hanyaInsert = jenis.every((j) => j === "INSERT" || j === "DO" || j === "END") && perintah.filter((p) => p === "DO").length === 1;
const kataTerlarang = /\b(UPDATE|DELETE|DROP|TRUNCATE|ALTER|GRANT|REVOKE|CREATE)\b/i.test(tanpaString.replace(/RAISE EXCEPTION ''/g, ""));
catat(`perintah: ${perintah.filter((p) => p === "INSERT").length} INSERT, ${perintah.filter((p) => p === "DO").length} blok DO penjaga; jenis ${jenis.join(",")}`);
if (!hanyaInsert || kataTerlarang) {
  catat("DITOLAK: berkas berisi perintah selain INSERT.");
  tulisLaporan("DIBATALKAN, tidak ada yang dijalankan");
  process.exit(1);
}

const sumber = susunSemua();
const { db, pool } = buatDb(url);
let status = "DIBATALKAN";
try {
  await db.transaction(async (tx) => {
    await tx.execute(sql.raw(inti));
    const n = sumber.reduce((a, k) => a + k.baris.length, 0);
    const beda = await bandingkanDenganSumber(tx as unknown as PelaksanaMentah, sumber);
    // Jumlah baris di database di bawah ketiga kasus (bandingkanDenganSumber juga memeriksa per tabel).
    const nilai = (x: unknown) => String(x && typeof x === "object" && "v" in x ? (x as { v: unknown }).v : x);
    const ids = sumber.map((k) => `'${nilai(k.baris.find((b) => b.tabel === "kasus")!.kolom.id).replace(/[^0-9a-f-]/g, "")}'`).join(", ");
    const r = await tx.execute(
      sql.raw(`SELECT
        (SELECT count(*) FROM kasus WHERE id IN (${ids}))
      + (SELECT count(*) FROM pesan_chat WHERE kasus_id IN (${ids}))
      + (SELECT count(*) FROM bukti WHERE kasus_id IN (${ids}))
      + (SELECT count(*) FROM pemeriksaan WHERE kasus_id IN (${ids}))
      + (SELECT count(*) FROM langkah_agen x JOIN pemeriksaan p ON p.id = x.pemeriksaan_id WHERE p.kasus_id IN (${ids}))
      + (SELECT count(*) FROM hasil_syarat x JOIN pemeriksaan p ON p.id = x.pemeriksaan_id WHERE p.kasus_id IN (${ids}))
      + (SELECT count(*) FROM hasil_syarat_bukti x JOIN bukti b ON b.id = x.bukti_id WHERE b.kasus_id IN (${ids}))
      + (SELECT count(*) FROM temuan_foto x JOIN pemeriksaan p ON p.id = x.pemeriksaan_id WHERE p.kasus_id IN (${ids}))
      + (SELECT count(*) FROM perbandingan_foto x JOIN pemeriksaan p ON p.id = x.pemeriksaan_id WHERE p.kasus_id IN (${ids}))
      + (SELECT count(*) FROM argumen x JOIN pemeriksaan p ON p.id = x.pemeriksaan_id WHERE p.kasus_id IN (${ids}))
      + (SELECT count(*) FROM argumen_bukti x JOIN bukti b ON b.id = x.bukti_id WHERE b.kasus_id IN (${ids}))
      + (SELECT count(*) FROM panggilan_model x JOIN pemeriksaan p ON p.id = x.pemeriksaan_id WHERE p.kasus_id IN (${ids})) AS n`),
    );
    const diDb = Number(r.rows[0].n);
    catat(`baris: sumber ${n}, di database ${diDb}, harus ${HARAP_BARIS}`);
    catat(`perbedaan isi dengan sumber: ${beda.length}${beda.length ? ` (${beda.slice(0, 5).join("; ")})` : ""}`);
    if (n !== HARAP_BARIS || diDb !== HARAP_BARIS || beda.length) throw new Batal();
    if (values.coba) throw new Coba();
  });
  status = "SELESAI, sudah di-COMMIT";
  catat("COMMIT.");
} catch (e) {
  if (e instanceof Coba) {
    status = "COBA: semua syarat terpenuhi, di-ROLLBACK (tidak disimpan)";
    catat("ROLLBACK (mode --coba).");
  } else if (e instanceof Batal) catat("ROLLBACK: syarat tidak terpenuhi, tidak ada yang disimpan.");
  else catat(`ROLLBACK karena galat: ${(e as Error).message.split("\n")[0]}`);
} finally {
  await pool.end();
}
tulisLaporan(status);
process.exit(status.startsWith("SELESAI") || status.startsWith("COBA") ? 0 : 1);
