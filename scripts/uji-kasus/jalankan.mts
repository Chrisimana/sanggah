/**
 * Uji 10 kasus Sanggah.
 *
 *   npx tsx scripts/uji-kasus/jalankan.mts --cek
 *       Hanya memeriksa berkas kasus: sha256, foto terbaca, kategori dan jenis foto cocok dengan aplikasi,
 *       dan benturan kunci dengan aturan kode. Tanpa jaringan.
 *   npx tsx scripts/uji-kasus/jalankan.mts --tiruan [--keluar folder]
 *       Putaran dengan jawaban tiruan (tanpa Google, browser, atau database), untuk menguji skrip dan laporan.
 *   npx tsx scripts/uji-kasus/jalankan.mts --asli --sha256 <hash> [--url http://localhost:3000] [--keluar folder]
 *       Putaran asli lewat browser terhadap server yang sudah berjalan. MEMAKAI KUOTA GOOGLE: hanya seizin pemilik.
 *       Berhenti bila sha256 berkas kasus berbeda dari yang disebut. Bisa dilanjutkan: kasus yang sudah selesai dilewati.
 *
 * Opsi umum: --berkas <kasus-uji.json> (bawaan uji-ai/kasus-uji-final/kasus-uji.json), --foto <maks hydrogen> (bawaan 17), --agen <maks flash-lite> (bawaan 90).
 * Anggaran hanya bisa diturunkan dari bawaan, tidak dinaikkan.
 */
import { config } from "dotenv";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { laporanMarkdown, ringkas } from "./laporan";
import { BERKAS_BAWAAN, muatKasusUji } from "./muat";
import { buatPelaksanaTiruan } from "./pelaksana-tiruan";
import { ANGGARAN_BAWAAN, jalankanPutaran, type Pelaksana } from "./putaran";

config({ path: [".env.local", ".env"], quiet: true });

const { values: a } = parseArgs({
  options: {
    cek: { type: "boolean" },
    tiruan: { type: "boolean" },
    asli: { type: "boolean" },
    sha256: { type: "string" },
    berkas: { type: "string", default: BERKAS_BAWAAN },
    keluar: { type: "string" },
    url: { type: "string", default: "http://localhost:3000" },
    edge: { type: "string", default: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" },
    foto: { type: "string" },
    agen: { type: "string" },
    tampil: { type: "boolean" },
  },
});

const cek = muatKasusUji(a.berkas!);
console.log(`Berkas: ${cek.berkas}`);
console.log(`sha256: ${cek.sha256 ?? "-"}`);
console.log(`Kasus siap: ${cek.kasus.length}`);
for (const r of cek.rincian) console.log(`- ${r}`);
for (const p of cek.peringatan) console.log(`Peringatan: ${p}`);
for (const g of cek.galat) console.log(`Galat: ${g}`);
if (a.cek || (!a.tiruan && !a.asli)) process.exit(cek.galat.length ? 1 : 0);
if (cek.galat.length || !cek.sha256) {
  console.log("Berhenti: perbaiki galat berkas kasus dulu.");
  process.exit(1);
}

const batas = (nilai: string | undefined, bawaan: number) => {
  const n = nilai ? Number(nilai) : bawaan;
  if (!Number.isInteger(n) || n < 0 || n > bawaan) throw new Error(`Anggaran harus bilangan bulat 0..${bawaan}.`);
  return n;
};
const anggaran = { foto: batas(a.foto, ANGGARAN_BAWAAN.foto), agen: batas(a.agen, ANGGARAN_BAWAAN.agen) };
const tanggal = new Date().toISOString().slice(0, 10);
const keluar = a.keluar ?? `uji-ai/${tanggal}_tahap6c_${a.asli ? "hasil" : "tiruan"}`;
mkdirSync(keluar, { recursive: true });

let pelaksana: Pelaksana;
let tutup = async () => {};
if (a.asli) {
  if (a.sha256 !== cek.sha256) {
    console.log("Berhenti: --sha256 wajib dan harus sama dengan sha256 berkas kasus (berkas tidak boleh berubah).");
    process.exit(1);
  }
  const { buatPelaksanaBrowser } = await import("./pelaksana-browser");
  const { konfigurasiDariEnv } = await import("../../src/lib/agen/konfigurasi");
  const cfg = konfigurasiDariEnv(process.env);
  const p = await buatPelaksanaBrowser({
    baseUrl: a.url!,
    edge: a.edge!,
    databaseUrl: process.env.DATABASE_URL!,
    // Nama model diambil dengan fungsi yang sama dengan aplikasi (GEMINI_MODEL_AGEN, GEMINI_MODEL_FOTO, atau bawaan).
    modelFoto: cfg.modelFoto,
    modelAgen: cfg.modelAgen,
    tampil: a.tampil,
    catat: console.log,
    folderTangkapan: join(keluar, "tangkapan"),
  });
  pelaksana = p;
  tutup = p.tutup;
} else {
  // Pola tiruan: setiap jenis hasil muncul minimal sekali.
  const pola = ["baik", "tuduhan", "teknis_sekali", "rujukan_salah", "teknis_terus"] as const;
  pelaksana = buatPelaksanaTiruan((m) => pola[cek.kasus.findIndex((k) => k.masukan.id === m.id) % pola.length]).pelaksana;
}

try {
  const progres = await jalankanPutaran({
    kasus: cek.kasus,
    sha256: cek.sha256,
    pelaksana,
    pathProgres: join(keluar, "progres.json"),
    anggaran,
    catat: console.log,
  });
  const judul = a.asli ? "Uji 10 kasus Sanggah" : "Uji 10 kasus Sanggah (jawaban tiruan)";
  writeFileSync(join(keluar, "laporan.md"), laporanMarkdown(progres, cek.kasus.length, judul, !a.asli));
  writeFileSync(join(keluar, "laporan.json"), JSON.stringify({ ringkasan: ringkas(progres, cek.kasus.length), progres }, null, 2));
  console.log(`Laporan: ${join(keluar, "laporan.md")}`);
} finally {
  await tutup();
}
