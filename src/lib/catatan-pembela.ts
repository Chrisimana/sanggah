/**
 * Catatan Pembela yang ditampilkan. Kekuatan kasus dihitung sistem, jadi catatan yang memakai istilah
 * penilaian kekuatan (kuat, lemah, perlu bukti, layak) disembunyikan dan diganti kalimat netral dari kode.
 * Argumen Pembela tidak disentuh, dan jawaban model tidak ditolak karena kata-kata ini.
 * Berlaku juga untuk catatan lama di database tanpa mengubah datanya.
 */

const POLA_ISTILAH_KEKUATAN = /\b(kuat|lemah|perlu\s+bukti|layak)\b/i;

export function memakaiIstilahKekuatan(teks: string): boolean {
  return POLA_ISTILAH_KEKUATAN.test(teks);
}

export function catatanPembelaTampil(
  catatan: string,
  jumlahArgumen: number,
): { teks: string; diganti: boolean } {
  if (!memakaiIstilahKekuatan(catatan)) return { teks: catatan, diganti: false };
  return {
    teks:
      jumlahArgumen > 0
        ? `Pembela menyusun ${jumlahArgumen} argumen dari foto yang terbaca. Kekuatan kasus dinilai sistem, bukan Pembela.`
        : "Pembela tidak menemukan foto terbaca yang mendukung alasan banding. Kekuatan kasus dinilai sistem, bukan Pembela.",
    diganti: true,
  };
}
