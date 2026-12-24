/**
 * Label jenis kasus di Ruang sidang, riwayat, dan berkas banding. Label simulasi HANYA untuk kasus contoh.
 * Kasus pengguna boleh kasus asli, tanpa data pribadi pembeli (tahap 7A).
 */
import type { JenisContoh } from "./types";

export const LABEL_KASUS_CONTOH = "Kasus contoh simulasi";
/** Kasus contoh dengan foto milik tim dan hasil AI asli (migrasi 0007). */
export const LABEL_KASUS_CONTOH_ASLI = "Kasus contoh, hasil AI asli";
export const LABEL_KASUS_PENGGUNA = "Kasus Anda";

export const labelKasus = (contoh: boolean, jenis?: JenisContoh | null) =>
  contoh ? (jenis === "asli" ? LABEL_KASUS_CONTOH_ASLI : LABEL_KASUS_CONTOH) : LABEL_KASUS_PENGGUNA;

/** Kasus contoh asli: label hasil, asal foto dan data. Ditampilkan terpisah dari jawaban AI. */
export const LABEL_HASIL_AI_ASLI = "Hasil AI asli";
export const TEKS_SUMBER_ASLI = "Foto milik tim Sanggah. Data pesanan buatan untuk contoh.";
export const TEKS_BEDA_SIMULASI =
  "Berbeda dari kasus contoh simulasi yang memakai ilustrasi dan hasil tulisan tim, hasil di kasus ini ditulis layanan AI Google dari foto nyata dan ditampilkan apa adanya.";

/** Catatan kaki berkas banding (layar dan cetak). */
export const CATATAN_BERKAS_CONTOH =
  "Simulasi. Disusun Sanggah dari keputusan seller; keputusan banding ada di tangan Shopee. Tidak dikirim ke Shopee.";
export const CATATAN_BERKAS_PENGGUNA =
  "Bukan dokumen resmi Shopee. Disusun Sanggah dari keputusan seller; keputusan banding ada di tangan Shopee. Tidak dikirim ke Shopee.";

export const CATATAN_BERKAS_CONTOH_ASLI =
  "Contoh dengan hasil AI asli: foto milik tim Sanggah, data pesanan buatan. Bukan dokumen resmi Shopee. Disusun Sanggah dari keputusan seller; keputusan banding ada di tangan Shopee. Tidak dikirim ke Shopee.";

export const catatanBerkas = (contoh: boolean, jenis?: JenisContoh | null) =>
  contoh ? (jenis === "asli" ? CATATAN_BERKAS_CONTOH_ASLI : CATATAN_BERKAS_CONTOH) : CATATAN_BERKAS_PENGGUNA;

/** Ditulis di dekat foto label resi pada berkas banding: foto di Sanggah sudah ditutup seller. */
export const CATATAN_FOTO_RESI = "Lampirkan foto resi lengkap langsung di Shopee.";

/** Pernyataan wajib di formulir kasus baru. */
export const TEKS_PERNYATAAN_DATA =
  "Saya tidak memasukkan data pribadi pembeli (nama, alamat, nomor telepon, email) dan menutup data itu di foto.";

/** Pernyataan wajib saat menyalin kasus contoh asli ("Coba periksa sendiri dengan foto ini"). */
export const TEKS_PERNYATAAN_SALINAN =
  "Data dan foto kasus ini berasal dari contoh Sanggah. Saya tidak menambahkan data pribadi pembeli.";

/** Ditampilkan di kasus salinan: hasil pemeriksaan sendiri bisa berbeda dari hasil contoh. */
export const TEKS_SALINAN_BISA_BERBEDA =
  "Ini salinan kasus contoh. AI tidak selalu menjawab sama, jadi hasil Anda bisa berbeda dari hasil contoh.";
