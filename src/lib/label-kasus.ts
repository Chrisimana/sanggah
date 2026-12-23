/**
 * Label jenis kasus di Ruang sidang, riwayat, dan berkas banding. Label simulasi HANYA untuk kasus contoh.
 * Kasus pengguna boleh kasus asli, tanpa data pribadi pembeli (tahap 7A).
 */
export const LABEL_KASUS_CONTOH = "Kasus contoh simulasi";
export const LABEL_KASUS_PENGGUNA = "Kasus Anda";

export const labelKasus = (contoh: boolean) => (contoh ? LABEL_KASUS_CONTOH : LABEL_KASUS_PENGGUNA);

/** Catatan kaki berkas banding (layar dan cetak). */
export const CATATAN_BERKAS_CONTOH =
  "Simulasi. Disusun Sanggah dari keputusan seller; keputusan banding ada di tangan Shopee. Tidak dikirim ke Shopee.";
export const CATATAN_BERKAS_PENGGUNA =
  "Bukan dokumen resmi Shopee. Disusun Sanggah dari keputusan seller; keputusan banding ada di tangan Shopee. Tidak dikirim ke Shopee.";

export const catatanBerkas = (contoh: boolean) => (contoh ? CATATAN_BERKAS_CONTOH : CATATAN_BERKAS_PENGGUNA);

/** Ditulis di dekat foto label resi pada berkas banding: foto di Sanggah sudah ditutup seller. */
export const CATATAN_FOTO_RESI = "Lampirkan foto resi lengkap langsung di Shopee.";

/** Pernyataan wajib di formulir kasus baru. */
export const TEKS_PERNYATAAN_DATA =
  "Saya tidak memasukkan data pribadi pembeli (nama, alamat, nomor telepon, email) dan menutup data itu di foto.";
