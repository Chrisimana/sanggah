/**
 * Status pemeriksaan AI yang menghalangi pemeriksaan baru. Dipakai bersama oleh mulai/lanjut dan penanda macet,
 * supaya setiap status yang bisa mengunci kasus juga bisa dibebaskan setelah {@link MENIT_MACET} menit tanpa kabar.
 * Baris tidak pernah dihapus; statusnya diubah menjadi gagal dengan kode "macet".
 */
export const STATUS_PEMERIKSAAN_AKTIF = ["menunggu", "berjalan"] as const;
export const MENIT_MACET = 5;

export function sudahMacet(diperbaruiPada: Date, sekarang: Date = new Date()): boolean {
  return sekarang.getTime() - diperbaruiPada.getTime() > MENIT_MACET * 60_000;
}
