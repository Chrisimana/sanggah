/**
 * Pembekuan putaran versi akhir: instruksi agen, aturan Shopee, konfigurasi (tanpa rahasia), sumber yang menentukan
 * perilaku agen dan skrip uji, serta berkas kasus. Semuanya disusun menjadi satu teks dengan urutan tetap, lalu
 * sha256 teks itu menjadi "sha256 beku gabungan". Putaran asli hanya mulai bila sha256 sama dengan yang dicatat, dan
 * diperiksa lagi sebelum setiap kasus: bila ada yang berubah selama putaran, putaran berhenti.
 *
 * Tidak ada rahasia di sini: dari variabel lingkungan hanya nama model dan batas yang dipakai konfigurasiDariEnv dan
 * batasPemeriksaanDariEnv; GEMINI_API_KEY hanya dicatat ada atau tidak.
 */
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ATURAN_SHOPEE, ATURAN_VERSI } from "../../src/data/aturan-shopee";
import { INSTRUKSI_PEMBELA, INSTRUKSI_PENGUJI } from "../../src/lib/agen/argumen";
import { batasHarian, batasMenit, batasPemeriksaanDariEnv, konfigurasiDariEnv, MODEL_FOTO_CADANGAN_DISETUJUI } from "../../src/lib/agen/konfigurasi";
import { INSTRUKSI_KOORDINATOR } from "../../src/lib/agen/koordinator";
import { INSTRUKSI_BACA_FOTO_SAJA, INSTRUKSI_PEMBACA_FOTO, skemaJsonBacaFoto, skemaJsonPengamatanFoto } from "../../src/lib/agen/periksa-foto";
import { ANGGARAN_BAWAAN, MAKS_FORMAT_BERUNTUN, SYARAT_MULAI_UJI_ULANG, TERBURUK_PER_PEMERIKSAAN } from "./putaran";

export const JUDUL_VERSI_AKHIR = "Uji 10 kasus Sanggah, versi akhir";
export const BERKAS_BEKU_AKHIR = "uji-ai/2026-12-24_versi-akhir_beku.md";
export const FOLDER_HASIL_AKHIR = "uji-ai/2026-12-24_versi-akhir_hasil";

/** Uji ulang kecil setelah perbaikan tahap 7G: K04 lalu K10, terpisah dari putaran versi akhir. */
export const JUDUL_UJI_ULANG = "Uji ulang setelah perbaikan (K04 dan K10)";
export const BERKAS_BEKU_ULANG = "uji-ai/2026-12-24_uji-ulang-setelah-perbaikan_beku.md";
export const FOLDER_HASIL_ULANG = "uji-ai/2026-12-24_uji-ulang-setelah-perbaikan_hasil";
export const KASUS_UJI_ULANG = ["K04", "K10"] as const;
/** Batas permintaan uji ulang (disepakati pemilik): 3 hydrogen, 4 gemini-3.6-flash, 14 flash-lite. */
export const ANGGARAN_UJI_ULANG = { foto: 3, cadangan: 4, agen: 14 } as const;

/**
 * Uji ulang kedua setelah perbaikan tahap 7H: K10, K04, lalu K01. Model foto utama dianggap kuotanya habis
 * (AI_BATAS_HARIAN hydrogen = pemakaian hari ini), jadi gemini-3.6-flash langsung dipakai: maks 8 permintaan, ditambah
 * maks 20 flash-lite dan nol hydrogen (disepakati pemilik).
 */
export const JUDUL_UJI_ULANG_KEDUA = "Uji ulang kedua setelah perbaikan (K10, K04, dan K01)";
export const BERKAS_BEKU_ULANG_KEDUA = "uji-ai/2026-12-24_uji-ulang-kedua-setelah-perbaikan_beku.md";
export const FOLDER_HASIL_ULANG_KEDUA = "uji-ai/2026-12-24_uji-ulang-kedua-setelah-perbaikan_hasil";
export const KASUS_UJI_ULANG_KEDUA = ["K10", "K04", "K01"] as const;
export const ANGGARAN_UJI_ULANG_KEDUA = { foto: 0, cadangan: 8, agen: 20 } as const;

/**
 * Tahap 8A: K08 dijalankan ulang SATU kali dengan versi sekarang untuk kasus contoh asli. Sama seperti uji ulang kedua,
 * model foto utama dianggap kuotanya habis: maks 3 gemini-3.6-flash, maks 10 flash-lite, nol hydrogen (disepakati pemilik).
 * Hanya gangguan teknis yang boleh diulang.
 */
export const JUDUL_CONTOH_K08 = "Jalankan ulang K08 untuk kasus contoh asli (versi sekarang)";
export const BERKAS_BEKU_CONTOH_K08 = "uji-ai/2026-12-24_k08-contoh-asli_beku.md";
export const FOLDER_HASIL_CONTOH_K08 = "uji-ai/2026-12-24_k08-contoh-asli_hasil";
export const KASUS_CONTOH_K08 = ["K08"] as const;
export const ANGGARAN_CONTOH_K08 = { foto: 0, cadangan: 3, agen: 10 } as const;

/** Bagian yang berbeda antara putaran versi akhir dan uji ulang. */
export interface VarianBeku {
  judul: string;
  anggaran: Readonly<{ foto: number; cadangan: number; agen: number }>;
  kasus?: readonly string[];
  /** Catatan tambahan yang ikut dibekukan (misalnya model foto utama dianggap kuotanya habis). */
  catatan?: string;
}
export const VARIAN_AKHIR: VarianBeku = { judul: JUDUL_VERSI_AKHIR, anggaran: ANGGARAN_BAWAAN };
export const VARIAN_ULANG: VarianBeku = { judul: JUDUL_UJI_ULANG, anggaran: ANGGARAN_UJI_ULANG, kasus: KASUS_UJI_ULANG };
export const VARIAN_ULANG_KEDUA: VarianBeku = {
  judul: JUDUL_UJI_ULANG_KEDUA,
  anggaran: ANGGARAN_UJI_ULANG_KEDUA,
  kasus: KASUS_UJI_ULANG_KEDUA,
  catatan:
    "Model foto utama dianggap kuotanya habis: server dan skrip dijalankan dengan AI_BATAS_HARIAN yang mengisi batas hydrogen sama dengan pemakaian hari ini, sehingga gemini-3.6-flash langsung dipakai tanpa mencoba hydrogen.",
};
export const VARIAN_CONTOH_K08: VarianBeku = {
  judul: JUDUL_CONTOH_K08,
  anggaran: ANGGARAN_CONTOH_K08,
  kasus: KASUS_CONTOH_K08,
  catatan: VARIAN_ULANG_KEDUA.catatan,
};

/** Sumber yang ikut dibekukan: semua berkas agen, aturan, dan bagian server yang menjalankan pemeriksaan. */
export function berkasSumberBeku(akar = "."): string[] {
  const agen = readdirSync(join(akar, "src/lib/agen"))
    .filter((n) => n.endsWith(".ts"))
    .sort()
    .map((n) => `src/lib/agen/${n}`);
  const skrip = readdirSync(join(akar, "scripts/uji-kasus"))
    .filter((n) => /\.m?ts$/.test(n))
    .sort()
    .map((n) => `scripts/uji-kasus/${n}`);
  return [
    ...agen,
    "src/data/aturan-shopee.ts",
    "src/lib/foto-dibaca.ts",
    "src/lib/isi-bantahan.ts",
    "src/lib/pesan-ai.ts",
    "src/lib/samarkan.ts",
    "src/lib/status-pemeriksaan.ts",
    "src/lib/server/kuota-ai.ts",
    "src/lib/server/pemeriksaan-ai.ts",
    ...skrip,
  ];
}

const sha = (b: string | Buffer) => createHash("sha256").update(b).digest("hex");

/** Konfigurasi yang dipakai aplikasi, tanpa rahasia. */
export function konfigurasiBeku(env: Record<string, string | undefined>, varian: VarianBeku = VARIAN_AKHIR) {
  const cfg = konfigurasiDariEnv(env);
  const model = [cfg.modelFoto, cfg.modelFotoCadangan, cfg.modelAgen].filter((m): m is string => !!m);
  return {
    konfigurasi: cfg,
    modelFotoCadanganDisetujui: [...MODEL_FOTO_CADANGAN_DISETUJUI],
    batasHarian: Object.fromEntries(model.map((m) => [m, batasHarian(m, env)])),
    batasMenit: Object.fromEntries(model.map((m) => [m, batasMenit(m)])),
    batasPemeriksaan: batasPemeriksaanDariEnv(env),
    kunciGeminiAda: !!env.GEMINI_API_KEY,
    anggaranPutaran: varian.anggaran,
    ...(varian.kasus
      ? {
          kasus: varian.kasus,
          syaratMulaiPemeriksaan: SYARAT_MULAI_UJI_ULANG,
          batasKerasLewat: "AI_BATAS_HARIAN (kuota harian server)",
          ...(varian.catatan ? { catatan: varian.catatan } : {}),
        }
      : { terburukPerPemeriksaan: TERBURUK_PER_PEMERIKSAAN }),
    maksFormatBeruntun: MAKS_FORMAT_BERUNTUN,
    ulangTeknisPerKasus: 1,
  };
}

/** Teks beku lengkap (Markdown) dengan urutan tetap. sha256 dihitung dari teks ini. */
export function bahanBekuAkhir(env: Record<string, string | undefined>, berkasKasus: string, akar = ".", varian: VarianBeku = VARIAN_AKHIR): string {
  const sumber = berkasSumberBeku(akar).map((f) => `${sha(readFileSync(join(akar, f)))}  ${f}`);
  return [
    `# ${varian.judul}: bahan yang dibekukan`,
    "",
    `- Berkas kasus: ${berkasKasus} (sha256 ${sha(readFileSync(join(akar, berkasKasus)))})`,
    `- Aturan Shopee versi ${ATURAN_VERSI}`,
    "",
    "## Konfigurasi (tanpa rahasia)",
    "```json",
    JSON.stringify(konfigurasiBeku(env, varian), null, 2),
    "```",
    "",
    "## sha256 sumber",
    "```",
    ...sumber,
    "```",
    "",
    "## Instruksi Koordinator",
    "```",
    INSTRUKSI_KOORDINATOR,
    "```",
    "",
    "## Instruksi pembaca foto",
    "```",
    INSTRUKSI_PEMBACA_FOTO,
    "```",
    "",
    "## Skema jawaban pembaca foto",
    "```json",
    JSON.stringify(skemaJsonPengamatanFoto(), null, 2),
    "```",
    "",
    ...(varian === VARIAN_ULANG_KEDUA || varian === VARIAN_CONTOH_K08
      ? [
          "## Instruksi pembaca foto tanpa foto pembanding (permintaan kecil)",
          "```",
          INSTRUKSI_BACA_FOTO_SAJA,
          "```",
          "",
          "## Skema kecil pembaca foto (bacaan saja; contoh nomor B1 packing, B2 label resi)",
          "```json",
          JSON.stringify(skemaJsonBacaFoto("bacaan", { semua: ["B1", "B2"], awal: ["B1", "B2"], packing: ["B1"], retur: [] }), null, 2),
          "```",
          "",
          "## Contoh enum nomor bukti pada skema lengkap (B1 packing, B2 dan B3 foto retur)",
          "```json",
          JSON.stringify(skemaJsonPengamatanFoto({ semua: ["B1", "B2", "B3"], awal: ["B1"], packing: ["B1"], retur: ["B2", "B3"] }), null, 2),
          "```",
          "",
        ]
      : []),
    "## Instruksi Pembela",
    "```",
    INSTRUKSI_PEMBELA,
    "```",
    "",
    "## Instruksi Penguji",
    "```",
    INSTRUKSI_PENGUJI,
    "```",
    "",
    "## Aturan Shopee",
    "```json",
    JSON.stringify(ATURAN_SHOPEE, null, 2),
    "```",
    "",
  ].join("\n");
}

export const hashBekuAkhir = (env: Record<string, string | undefined>, berkasKasus: string, akar = ".", varian: VarianBeku = VARIAN_AKHIR) =>
  sha(bahanBekuAkhir(env, berkasKasus, akar, varian));
