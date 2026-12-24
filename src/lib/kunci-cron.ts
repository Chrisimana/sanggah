import { createHash, timingSafeEqual } from "node:crypto";

/** Panjang minimal CRON_SECRET. Rahasia yang lebih pendek dianggap belum diisi, jadi semua permintaan ditolak. */
export const PANJANG_MIN_CRON_SECRET = 32;

/** Alasan penolakan, aman dicatat di log (tidak berisi rahasia atau isi header). */
export type AlasanKunciCron = "rahasia_belum_diisi" | "header_tidak_ada" | "format_salah" | "kunci_salah";

/**
 * Cek header Authorization: Bearer <CRON_SECRET>. Vercel Cron mengirim header ini bila CRON_SECRET diisi di proyek.
 * Perbandingan memakai hash agar waktu pembandingan tidak bergantung pada panjang atau isi kiriman.
 * Mengembalikan null bila sah, atau alasan penolakan.
 */
export function alasanTolakCron(rahasia: string | undefined, header: string | null): AlasanKunciCron | null {
  if (!rahasia || rahasia.length < PANJANG_MIN_CRON_SECRET) return "rahasia_belum_diisi";
  if (!header) return "header_tidak_ada";
  const cocok = /^Bearer (\S+)$/.exec(header.trim());
  if (!cocok) return "format_salah";
  const a = createHash("sha256").update(rahasia).digest();
  const b = createHash("sha256").update(cocok[1]).digest();
  return timingSafeEqual(a, b) ? null : "kunci_salah";
}

export function kunciCronSah(rahasia: string | undefined, header: string | null): boolean {
  return alasanTolakCron(rahasia, header) === null;
}
