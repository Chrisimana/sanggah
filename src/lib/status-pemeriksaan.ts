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

/**
 * Batas lanjutan per pemeriksaan awal: paling banyak SATU lanjutan pemeriksaan (baris baru dengan lanjutan_dari,
 * dijaga indeks unik di DB) dan SATU lanjutan uji argumen per baris (kolom lanjutan, CHECK 0..1).
 *
 * Pemeriksaan gagal bisa dilanjutkan tanpa membaca foto ulang bila: pemeriksaan AI, hasil baca foto tersimpan,
 * belum pernah dilanjutkan (lanjutan 0; ditandai 1 saat dilanjutkan), dan bukan baris lanjutan itu sendiri
 * (lanjutan_dari NULL), supaya tidak ada rantai lanjutan tanpa batas.
 */
export function bisaLanjutkanPemeriksaan(p: {
  sumber: string;
  status: string;
  pengamatanFoto: unknown;
  modelFoto: string | null;
  lanjutan: number;
  lanjutanDari: string | null;
}): boolean {
  return p.sumber === "ai" && p.status === "gagal" && !!p.pengamatanFoto && !!p.modelFoto && p.lanjutan === 0 && p.lanjutanDari === null;
}

/** Uji argumen bisa dilanjutkan sekali per baris: pemeriksaan selesai, uji argumen gagal atau belum, lanjutan 0. */
export function bisaLanjutkanArgumen(p: { sumber: string; status: string; statusArgumen: string; lanjutan: number }): boolean {
  return p.sumber === "ai" && p.status === "selesai" && (p.statusArgumen === "gagal" || p.statusArgumen === "belum") && p.lanjutan === 0;
}
