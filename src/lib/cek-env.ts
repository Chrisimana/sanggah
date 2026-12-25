import { PANJANG_MIN_CRON_SECRET } from "./kunci-cron";

/**
 * Daftar variabel lingkungan server. Hanya NAMA yang pernah dicetak, tidak pernah nilainya.
 * Rahasia tidak pernah memakai awalan NEXT_PUBLIC.
 */
export const VARIABEL_WAJIB = [
  { nama: "DATABASE_URL", guna: "database, koneksi pooled" },
  { nama: "STORAGE_ENDPOINT", guna: "penyimpanan foto" },
  { nama: "STORAGE_REGION", guna: "penyimpanan foto" },
  { nama: "STORAGE_ACCESS_KEY_ID", guna: "penyimpanan foto" },
  { nama: "STORAGE_SECRET_ACCESS_KEY", guna: "penyimpanan foto" },
  { nama: "STORAGE_BUCKET", guna: "penyimpanan foto" },
  { nama: "GEMINI_API_KEY", guna: "pemeriksaan AI" },
  { nama: "CRON_SECRET", guna: "pembersihan terjadwal" },
] as const;

/*
 * Opsional (kosong berarti nilai bawaan di kode dipakai; tidak diperiksa saat server mulai): GEMINI_MODEL_AGEN,
 * GEMINI_MODEL_FOTO, GEMINI_MODEL_FOTO_CADANGAN, AI_MAKS_PANGGILAN, AI_BATAS_HARIAN, AI_BATAS_PEMERIKSAAN_SESI,
 * AI_BATAS_PEMERIKSAAN_GLOBAL, SITUS_URL. DATABASE_URL_UNPOOLED hanya untuk migrasi (drizzle-kit) dan skrip.
 * Hanya pengembangan (diabaikan di produksi): SANGGAH_AI_TIRUAN, SANGGAH_UJI_LOKAL, SANGGAH_DB_SKEMA_UJI.
 */

/** Pesan untuk log server. Kosong jika semua variabel wajib terisi. Tidak pernah memuat nilai variabel. */
export function periksaVariabel(env: Record<string, string | undefined>): string[] {
  const pesan: string[] = [];
  const kosong = VARIABEL_WAJIB.filter((v) => !env[v.nama]?.trim());
  if (kosong.length) {
    pesan.push(
      `Variabel lingkungan belum diisi: ${kosong.map((v) => `${v.nama} (${v.guna})`).join(", ")}. Fitur yang memakainya akan gagal dengan pesan ramah.`,
    );
  }
  const cron = env.CRON_SECRET?.trim();
  if (cron && cron.length < PANJANG_MIN_CRON_SECRET) {
    pesan.push(`CRON_SECRET terlalu pendek (minimal ${PANJANG_MIN_CRON_SECRET} karakter). Pembersihan terjadwal akan selalu ditolak.`);
  }
  const bocor = Object.keys(env).filter((k) => k.startsWith("NEXT_PUBLIC_") && /KEY|SECRET|TOKEN|PASSWORD|DATABASE/i.test(k));
  if (bocor.length) {
    pesan.push(`Variabel berawalan NEXT_PUBLIC_ yang tampak rahasia akan terkirim ke browser: ${bocor.join(", ")}. Hapus awalannya.`);
  }
  return pesan;
}
