/**
 * Konfigurasi agen dan kuota layanan AI. Tanpa rahasia: kunci API dibaca terpisah di server.
 * Angka bisa diubah lewat variabel lingkungan; nilai bawaan mengikuti keputusan pemilik proyek.
 */

/** Batas permintaan harian per model, di bawah kuota gratis Google (hydrogen 20, flash-lite 500). */
export const BATAS_HARIAN_MODEL: Record<string, number> = {
  "gemini-3.5-flash-lite": 450,
  "gemini-4-hydrogen": 18,
  "gemini-3.8-flash": 18,
  "gemini-3.6-flash": 18,
};
/** Model lain yang belum dikenal memakai batas paling ketat. */
export const BATAS_HARIAN_BAWAAN = 18;

/** Batas permintaan per menit untuk semua pengunjung, per model. */
export const BATAS_MENIT_MODEL: Record<string, number> = {
  "gemini-3.5-flash-lite": 15,
  "gemini-4-hydrogen": 5,
  "gemini-3.8-flash": 5,
  "gemini-3.6-flash": 5,
};
export const BATAS_MENIT_BAWAAN = 5;

/**
 * Batas harian model. Bisa diperketat lewat AI_BATAS_HARIAN, misalnya "gemini-4-hydrogen=16,gemini-3.5-flash-lite=400".
 * Nilai dari variabel lingkungan tidak bisa melebihi batas bawaan.
 */
export function batasHarian(model: string, env: Record<string, string | undefined> = process.env): number {
  const bawaan = BATAS_HARIAN_MODEL[model] ?? BATAS_HARIAN_BAWAAN;
  for (const bagian of (env.AI_BATAS_HARIAN ?? "").split(",")) {
    const [nama, angka] = bagian.split("=").map((x) => x.trim());
    const n = Number(angka);
    if (nama === model && Number.isInteger(n) && n >= 0) return Math.min(n, bawaan);
  }
  return bawaan;
}
export const batasMenit = (model: string) => BATAS_MENIT_MODEL[model] ?? BATAS_MENIT_BAWAAN;

export interface KonfigurasiAgen {
  modelAgen: string;
  modelFoto: string;
  /**
   * Model foto cadangan yang AKTIF: hanya bila GEMINI_MODEL_FOTO_CADANGAN diisi DAN model itu ada di
   * MODEL_FOTO_CADANGAN_DISETUJUI. Selain itu NULL (nonaktif).
   */
  modelFotoCadangan: string | null;
  /** Panggilan utama per pemeriksaan (Koordinator, Pembela, Penguji). */
  maksPanggilan: number;
  /** Ulangan model teks per pemeriksaan: coba ulang 429/5xx, perbaikan format, dan revisi rencana. */
  maksUlangan: number;
  /** Ulangan model foto per pemeriksaan, terpisah dari ulangan model teks. */
  maksUlanganFoto: number;
  /** Batas waktu Koordinator. */
  batasWaktuTotalMs: number;
  /** Batas waktu seluruh pekerjaan latar (Koordinator + Pembela + Penguji), di bawah maxDuration 300 detik. */
  batasWaktuPekerjaanMs: number;
  /** Pembela atau Penguji hanya dimulai jika sisa waktu minimal ini. */
  minSisaArgumenMs: number;
  batasWaktuPermintaanMs: number;
  /**
   * Model foto utama melewati batasWaktuPermintaanMs: cadangan dipakai hanya bila waktu yang tersisa untuknya, setelah
   * menyisakan cadanganSisaSyaratMs (penilaian syarat, dalam batas Koordinator) dan cadanganSisaArgumenMs (Pembela dan
   * Penguji, dalam batas pekerjaan), minimal cadanganMinMs. Permintaan cadangan dibatasi ke waktu itu.
   */
  cadanganMinMs: number;
  cadanganSisaSyaratMs: number;
  cadanganSisaArgumenMs: number;
  /** Jeda coba ulang untuk 429/5xx: dasar x 2^coba (paling lama jedaMaksMs), separuh acak. Lihat hitungJeda. */
  jedaDasarMs: number;
  jedaMaksMs: number;
  /** Paling lama menunggu giliran per menit sebelum gagal. */
  maksTungguGiliranMs: number;
}

export const STATUS_COBA_ULANG: ReadonlySet<number> = new Set([429, 500, 503, 504]);

/** Batas di database per baris pemeriksaan: jumlah_panggilan 0..12 dan jumlah_ulangan 0..4. */
export const MAKS_PANGGILAN_DB = 12;
export const MAKS_ULANGAN_DB = 4;

/**
 * Model foto cadangan yang sudah diuji dan disetujui pemilik proyek. Cadangan aktif hanya bila
 * GEMINI_MODEL_FOTO_CADANGAN berisi salah satu nama ini. gemini-3.6-flash (5 per menit, 18 per hari) disetujui pemilik
 * pada 2026-12-24 setelah uji pembacaan foto 10 kasus LULUS (uji-ai/2026-12-24_cadangan-3.6-flash_hasil/).
 * Nama lain hanya boleh ditambahkan setelah diuji dan disetujui pemilik.
 */
export const MODEL_FOTO_CADANGAN_DISETUJUI: ReadonlySet<string> = new Set<string>(["gemini-3.6-flash"]);

/**
 * Apakah model foto yang tersimpan di hasil adalah model cadangan: namanya ada di daftar yang disetujui dan bukan model
 * foto utama. Awalan "tiruan-" (mode tiruan) diabaikan.
 */
export function adalahModelCadangan(modelFoto: string | null, env: Record<string, string | undefined> = process.env): boolean {
  if (!modelFoto) return false;
  const nama = modelFoto.replace(/^tiruan-/, "");
  return MODEL_FOTO_CADANGAN_DISETUJUI.has(nama) && nama !== (env.GEMINI_MODEL_FOTO || "gemini-4-hydrogen");
}

export function modelCadanganAktif(
  nilai: string | undefined,
  disetujui: ReadonlySet<string> = MODEL_FOTO_CADANGAN_DISETUJUI,
): string | null {
  const nama = nilai?.trim();
  return nama && disetujui.has(nama) ? nama : null;
}
/** Jatah untuk satu kali melanjutkan uji argumen tanpa membaca foto ulang. */
export const JATAH_LANJUTAN = { utama: 2, ulangan: 2 } as const;

function angka(nilai: string | undefined, bawaan: number, min: number, maks: number) {
  const n = Number(nilai);
  return Number.isInteger(n) && n >= min && n <= maks ? n : bawaan;
}

export function konfigurasiDariEnv(env: Record<string, string | undefined>): KonfigurasiAgen {
  return {
    modelAgen: env.GEMINI_MODEL_AGEN || "gemini-3.5-flash-lite",
    modelFoto: env.GEMINI_MODEL_FOTO || "gemini-4-hydrogen",
    modelFotoCadangan: modelCadanganAktif(env.GEMINI_MODEL_FOTO_CADANGAN),
    maksPanggilan: angka(env.AI_MAKS_PANGGILAN, 6, 1, 8),
    maksUlangan: 2,
    maksUlanganFoto: 2,
    batasWaktuTotalMs: 240_000,
    batasWaktuPekerjaanMs: 270_000,
    minSisaArgumenMs: 30_000,
    batasWaktuPermintaanMs: 90_000,
    // Angka dari catatan panggilan: model teks p90 sekitar 5 detik, maks 7,4 detik; pembacaan foto cadangan 28-80 detik.
    cadanganMinMs: 45_000,
    cadanganSisaSyaratMs: 20_000,
    // Pembela (sekitar 15 detik dengan satu perbaikan) lalu Penguji yang hanya mulai bila sisa minimal 30 detik.
    cadanganSisaArgumenMs: 50_000,
    jedaDasarMs: 6_000,
    jedaMaksMs: 30_000,
    maksTungguGiliranMs: 60_000,
  };
}

/** Batas pemeriksaan AI yang dimulai per hari (tanggal Pasifik). */
export function batasPemeriksaanDariEnv(env: Record<string, string | undefined>) {
  return {
    perSesi: angka(env.AI_BATAS_PEMERIKSAAN_SESI, 2, 0, 100),
    global: angka(env.AI_BATAS_PEMERIKSAAN_GLOBAL, 50, 0, 10_000),
  };
}

/**
 * Waktu kuota harian Google direset: tengah malam waktu Pasifik berikutnya.
 * Dipakai untuk perkiraan "tersedia kembali" dalam WIB.
 */
export function waktuResetKuota(sekarang: Date = new Date()): Date {
  const tanggal = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Los_Angeles",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(sekarang);
  const [y, m, d] = tanggal.split("-").map(Number);
  const jamPasifik = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    hour: "numeric",
    hourCycle: "h23",
  });
  // Tengah malam Pasifik = 07:00 UTC (PDT) atau 08:00 UTC (PST).
  for (const jamUtc of [7, 8]) {
    const calon = new Date(Date.UTC(y, m - 1, d + 1, jamUtc));
    if (Number(jamPasifik.format(calon)) === 0) return calon;
  }
  return new Date(Date.UTC(y, m - 1, d + 1, 8));
}
