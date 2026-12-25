/**
 * Uji 10 kasus Sanggah.
 *
 *   npx tsx scripts/uji-kasus/jalankan.mts --cek
 *       Hanya memeriksa berkas kasus: sha256, foto terbaca, kategori dan jenis foto cocok dengan aplikasi,
 *       dan benturan kunci dengan aturan kode. Tanpa jaringan.
 *   npx tsx scripts/uji-kasus/jalankan.mts --tiruan [--keluar folder]
 *       Putaran dengan jawaban tiruan (tanpa Google, browser, atau database), untuk menguji skrip dan laporan.
 *   npx tsx scripts/uji-kasus/jalankan.mts --browser-tiruan [--keluar folder]
 *       Alur lengkap lewat browser terhadap server dev dengan SANGGAH_AI_TIRUAN=1 (label "Mode tiruan" wajib tampil).
 *       Tanpa kuota Google. Kasus uji tiruan dihapus lewat tombol hapus aplikasi setelah setiap kasus.
 *   npx tsx scripts/uji-kasus/jalankan.mts --bekukan
 *       Menulis berkas beku versi akhir (instruksi, aturan, konfigurasi, sha256 sumber) dan mencetak sha256 gabungan.
 *       Tidak menimpa berkas beku yang sudah ada.
 *   npx tsx scripts/uji-kasus/jalankan.mts --asli --sha256 <hash kasus> --beku <hash beku> [--url http://localhost:3000]
 *       Putaran asli lewat browser terhadap server yang sudah berjalan TANPA mode tiruan. MEMAKAI KUOTA GOOGLE: hanya
 *       seizin pemilik. Berhenti bila sha256 berkas kasus atau sha256 beku berbeda (diperiksa lagi sebelum setiap kasus).
 *       Bisa dilanjutkan: kasus yang sudah selesai dilewati.
 *
 *   --uji-ulang-kedua (bersama --bekukan, --tiruan, --browser-tiruan, atau --asli)
 *       "Uji ulang kedua setelah perbaikan" (7H): K10, K04, lalu K01; anggaran 0 hydrogen, 8 gemini-3.6-flash, 20
 *       flash-lite. Model foto utama dianggap kuotanya habis: jalankan server dan skrip dengan AI_BATAS_HARIAN berisi
 *       hydrogen = pemakaian hari ini, dan model lain = pemakaian hari ini + anggaran.
 *
 *   --uji-ulang (bersama --bekukan, --tiruan, --browser-tiruan, atau --asli)
 *       "Uji ulang setelah perbaikan": hanya K04 lalu K10, anggaran bawaan 3 hydrogen, 4 gemini-3.6-flash, dan 14
 *       flash-lite, berkas beku dan folder hasil sendiri (terpisah dari putaran versi akhir). Batas keras per model
 *       dijaga kuota harian server: jalankan server dan skrip dengan AI_BATAS_HARIAN = pemakaian hari ini + anggaran.
 *
 * Opsi umum: --berkas <kasus-uji.json> (bawaan uji-ai/kasus-uji-final/kasus-uji.json), --foto <maks model foto utama>
 * (bawaan 17), --cadangan <maks model foto cadangan> (bawaan 17), --agen <maks model teks> (bawaan 110).
 * Anggaran hanya bisa diturunkan dari bawaan, tidak dinaikkan.
 */
import { config } from "dotenv";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import {
  bahanBekuAkhir,
  BERKAS_BEKU_AKHIR,
  BERKAS_BEKU_ULANG,
  BERKAS_BEKU_ULANG_KEDUA,
  BERKAS_BEKU_CONTOH_K08,
  FOLDER_HASIL_AKHIR,
  FOLDER_HASIL_ULANG,
  FOLDER_HASIL_ULANG_KEDUA,
  FOLDER_HASIL_CONTOH_K08,
  hashBekuAkhir,
  VARIAN_AKHIR,
  VARIAN_ULANG,
  VARIAN_ULANG_KEDUA,
  VARIAN_CONTOH_K08,
} from "./beku";
import { laporanMarkdown, ringkas } from "./laporan";
import { laporanVersiAkhir } from "./laporan-akhir";
import { BERKAS_BAWAAN, muatKasusUji } from "./muat";
import { buatPelaksanaTiruan } from "./pelaksana-tiruan";
import { jalankanPutaran, SYARAT_MULAI_UJI_ULANG, type Pelaksana } from "./putaran";
import type { Permintaan } from "./nilai";

config({ path: [".env.local", ".env"], quiet: true });

const { values: a } = parseArgs({
  options: {
    cek: { type: "boolean" },
    tiruan: { type: "boolean" },
    "browser-tiruan": { type: "boolean" },
    bekukan: { type: "boolean" },
    asli: { type: "boolean" },
    sha256: { type: "string" },
    beku: { type: "string" },
    berkas: { type: "string", default: BERKAS_BAWAAN },
    keluar: { type: "string" },
    url: { type: "string", default: "http://localhost:3000" },
    edge: { type: "string", default: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" },
    foto: { type: "string" },
    cadangan: { type: "string" },
    agen: { type: "string" },
    tampil: { type: "boolean" },
    "uji-ulang": { type: "boolean" },
    "uji-ulang-kedua": { type: "boolean" },
    "contoh-k08": { type: "boolean" },
  },
});
const contohK08 = !!a["contoh-k08"];
const ujiUlangKedua = !!a["uji-ulang-kedua"];
const ujiUlang = !!a["uji-ulang"] || ujiUlangKedua || contohK08;
if ([a["uji-ulang"], ujiUlangKedua, contohK08].filter(Boolean).length > 1) {
  throw new Error("Pilih salah satu: --uji-ulang, --uji-ulang-kedua, atau --contoh-k08.");
}
const varian = contohK08 ? VARIAN_CONTOH_K08 : ujiUlangKedua ? VARIAN_ULANG_KEDUA : ujiUlang ? VARIAN_ULANG : VARIAN_AKHIR;
const BERKAS_BEKU = contohK08 ? BERKAS_BEKU_CONTOH_K08 : ujiUlangKedua ? BERKAS_BEKU_ULANG_KEDUA : ujiUlang ? BERKAS_BEKU_ULANG : BERKAS_BEKU_AKHIR;
const FOLDER_HASIL = contohK08 ? FOLDER_HASIL_CONTOH_K08 : ujiUlangKedua ? FOLDER_HASIL_ULANG_KEDUA : ujiUlang ? FOLDER_HASIL_ULANG : FOLDER_HASIL_AKHIR;
const awalanTiruan = contohK08
  ? "uji-ai/2026-12-24_k08-contoh-asli"
  : ujiUlangKedua
  ? "uji-ai/2026-12-24_uji-ulang-kedua-setelah-perbaikan"
  : ujiUlang
    ? "uji-ai/2026-12-24_uji-ulang-setelah-perbaikan"
    : "uji-ai/2026-12-24_versi-akhir";

const cekPenuh = muatKasusUji(a.berkas!);
// Uji ulang: hanya kasus yang disepakati, dengan urutan itu.
const cek = varian.kasus
  ? { ...cekPenuh, kasus: varian.kasus.map((id) => cekPenuh.kasus.find((k) => k.masukan.id === id)).filter((k) => k !== undefined) }
  : cekPenuh;
if (varian.kasus && cek.kasus.length !== varian.kasus.length) cek.galat.push(`Kasus uji ulang tidak lengkap: ${varian.kasus.join(", ")}.`);
console.log(`Berkas: ${cek.berkas}`);
console.log(`sha256: ${cek.sha256 ?? "-"}`);
console.log(`Kasus siap: ${cek.kasus.length}`);
for (const r of cek.rincian) console.log(`- ${r}`);
for (const p of cek.peringatan) console.log(`Peringatan: ${p}`);
for (const g of cek.galat) console.log(`Galat: ${g}`);
const browserTiruan = !!a["browser-tiruan"];
if (a.cek || (!a.tiruan && !a.asli && !browserTiruan && !a.bekukan)) process.exit(cek.galat.length ? 1 : 0);
if (cek.galat.length || !cek.sha256) {
  console.log("Berhenti: perbaiki galat berkas kasus dulu.");
  process.exit(1);
}

if (a.bekukan) {
  if (existsSync(BERKAS_BEKU)) {
    console.log(`Berhenti: ${BERKAS_BEKU} sudah ada dan tidak ditimpa.`);
    process.exit(1);
  }
  const bahan = bahanBekuAkhir(process.env, a.berkas!, ".", varian);
  writeFileSync(BERKAS_BEKU, bahan);
  console.log(`Berkas beku: ${BERKAS_BEKU}`);
  console.log(`sha256 beku gabungan: ${hashBekuAkhir(process.env, a.berkas!, ".", varian)}`);
  process.exit(0);
}

const batas = (nilai: string | undefined, bawaan: number) => {
  const n = nilai ? Number(nilai) : bawaan;
  if (!Number.isInteger(n) || n < 0 || n > bawaan) throw new Error(`Anggaran harus bilangan bulat 0..${bawaan}.`);
  return n;
};
const anggaran: Permintaan = {
  foto: batas(a.foto, varian.anggaran.foto),
  cadangan: batas(a.cadangan, varian.anggaran.cadangan),
  agen: batas(a.agen, varian.anggaran.agen),
};
const mulai = new Date();
const cap = mulai.toISOString().replace(/[-:]/g, "").slice(0, 15);
const keluar =
  a.keluar ?? (a.asli ? FOLDER_HASIL : browserTiruan ? `${awalanTiruan}_tiruan-browser-${cap}` : `${awalanTiruan}_tiruan-${cap}`);
mkdirSync(keluar, { recursive: true });

let sha256Beku: string | null = null;
let cekSebelumKasus: (() => string | null) | undefined;
if (a.asli) {
  if (a.sha256 !== cek.sha256) {
    console.log("Berhenti: --sha256 wajib dan harus sama dengan sha256 berkas kasus (berkas tidak boleh berubah).");
    process.exit(1);
  }
  sha256Beku = hashBekuAkhir(process.env, a.berkas!, ".", varian);
  if (!a.beku || a.beku !== sha256Beku) {
    console.log(`Berhenti: --beku wajib dan harus sama dengan sha256 beku gabungan sekarang (${sha256Beku}).`);
    process.exit(1);
  }
  cekSebelumKasus = () => {
    const kini = hashBekuAkhir(process.env, a.berkas!, ".", varian);
    return kini === a.beku ? null : `sha256 beku berubah selama putaran (${kini}); putaran dihentikan.`;
  };
}

const { konfigurasiDariEnv } = await import("../../src/lib/agen/konfigurasi");
const cfg = konfigurasiDariEnv(process.env);
const model = { foto: cfg.modelFoto, cadangan: cfg.modelFotoCadangan, agen: cfg.modelAgen };
console.log(`Model foto utama ${model.foto}, cadangan ${model.cadangan ?? "nonaktif"}, teks ${model.agen}.`);

let pelaksana: Pelaksana;
let tutup = async () => {};
if (a.asli || browserTiruan) {
  const { buatPelaksanaBrowser } = await import("./pelaksana-browser");
  const p = await buatPelaksanaBrowser({
    baseUrl: a.url!,
    edge: a.edge!,
    databaseUrl: process.env.DATABASE_URL!,
    model,
    mode: a.asli ? "asli" : "tiruan",
    tampil: a.tampil,
    catat: console.log,
    folderTangkapan: join(keluar, "tangkapan"),
    folderSalinan: join(keluar, "salinan"),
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
    catat: (t) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${t}`),
    cekSebelumKasus,
    ...(ujiUlang ? { syaratMulai: SYARAT_MULAI_UJI_ULANG } : {}),
  });
  const tiruan = !a.asli;
  const judul = a.asli ? varian.judul : `${varian.judul} (jawaban tiruan${browserTiruan ? " lewat browser" : ""})`;
  writeFileSync(join(keluar, "ringkasan.md"), laporanMarkdown(progres, cek.kasus.length, judul, tiruan));
  writeFileSync(
    join(keluar, "laporan.md"),
    laporanVersiAkhir(progres, cek.kasus, {
      judul,
      tiruan,
      lewatBrowser: browserTiruan,
      sha256Kasus: cek.sha256,
      sha256Beku,
      model,
      mulai: mulai.toISOString(),
      selesai: new Date().toISOString(),
    }),
  );
  writeFileSync(join(keluar, "laporan.json"), JSON.stringify({ ringkasan: ringkas(progres, cek.kasus.length), sha256Beku, model, progres }, null, 2));
  console.log(`Laporan: ${join(keluar, "laporan.md")}`);
} finally {
  await tutup();
}
