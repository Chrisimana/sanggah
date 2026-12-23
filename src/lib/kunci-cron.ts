import { createHash, timingSafeEqual } from "node:crypto";

/** Panjang minimal CRON_SECRET. Rahasia yang lebih pendek dianggap belum diisi, jadi semua permintaan ditolak. */
export const PANJANG_MIN_CRON_SECRET = 32;

/**
 * Cek header Authorization: Bearer <CRON_SECRET>. Vercel Cron mengirim header ini bila CRON_SECRET diisi di proyek.
 * Perbandingan memakai hash agar waktu pembandingan tidak bergantung pada panjang atau isi kiriman.
 */
export function kunciCronSah(rahasia: string | undefined, header: string | null): boolean {
  if (!rahasia || rahasia.length < PANJANG_MIN_CRON_SECRET || !header) return false;
  const cocok = /^Bearer (\S+)$/.exec(header.trim());
  if (!cocok) return false;
  const a = createHash("sha256").update(rahasia).digest();
  const b = createHash("sha256").update(cocok[1]).digest();
  return timingSafeEqual(a, b);
}
