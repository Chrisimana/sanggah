import { waktuResetKuota } from "@/lib/agen/konfigurasi";
import { formatWaktu } from "@/lib/waktu";

/**
 * Teks persetujuan yang wajib dicentang sebelum pemeriksaan AI. Jangan diubah tanpa izin pemilik proyek.
 * Tahap 7A (izin pemilik): kalimat terakhir "Gunakan data simulasi saja." diganti.
 * Sesudah 7A (izin pemilik): kalimat pertama menyebut foto yang sudah ditutup, dan bahwa nomor pesanan serta tanggal
 * tidak dikirim (lihat susunDataPesanan).
 */
export const TEKS_PERSETUJUAN_AI =
  "Foto yang sudah ditutup dan isi kasus, kecuali nomor pesanan dan tanggal, dikirim ke layanan AI Google dan dapat dipakai untuk mengembangkan produk mereka. Jangan sertakan data pribadi pembeli.";

/** Penjelasan batas harian pemeriksaan AI untuk pengunjung, dengan angka dari konfigurasi. */
export function teksBatasAi(batas: { perSesi: number; global: number }): string {
  return `Pemeriksaan AI dibatasi ${batas.perSesi} kali per hari untuk setiap pengunjung dan ${batas.global} kali per hari untuk semua pengunjung.`;
}

export const PESAN_SIBUK_AI = "Layanan AI sedang sibuk, mencoba lagi";
export const PESAN_MENUNGGU_GILIRAN = "Menunggu giliran";

/** Pesan untuk pengguna per kode galat pemeriksaan AI. Tidak pernah menampilkan galat mentah. */
export function pesanGagalAi(kode: string | null, sekarang: Date = new Date()): string {
  switch (kode) {
    case "kuota_habis":
      return `Kuota pemeriksaan AI hari ini sudah habis. Kasus contoh tetap bisa dibuka. Perkiraan tersedia kembali: ${formatWaktu(waktuResetKuota(sekarang).toISOString())} WIB.`;
    case "antrean_penuh":
      return "Antrean layanan AI penuh lebih dari 60 detik. Coba lagi beberapa menit lagi.";
    case "sibuk":
      return "Layanan AI sedang sibuk dan belum menjawab setelah dicoba ulang. Coba lagi nanti.";
    case "batas_waktu":
      return "Pemeriksaan melewati batas waktu 4 menit. Coba lagi.";
    case "batas_panggilan":
      return "Pemeriksaan dihentikan karena mencapai batas permintaan ke layanan AI.";
    case "keluaran_tidak_sah":
      return "Jawaban layanan AI tidak lolos pemeriksaan format, jadi tidak ada hasil yang disimpan. Coba lagi.";
    case "foto_tidak_tersedia":
      return "Foto bukti tidak bisa dibaca dari penyimpanan. Coba unggah ulang fotonya.";
    case "foto_tidak_lengkap":
      return "Ada foto bukti sah yang tidak ikut dibaca, jadi pemeriksaan dihentikan dan tidak dianggap selesai. Tidak ada hasil yang disimpan. Coba lagi.";
    case "macet":
      return "Pemeriksaan berhenti tanpa kabar lebih dari 5 menit dan ditandai gagal. Coba lagi.";
    default:
      return "Pemeriksaan gagal karena galat layanan. Coba lagi.";
  }
}

export const LABEL_ARAH_TEMUAN = {
  mendukung: "Mendukung banding",
  bertentangan: "Bertentangan dengan banding",
  belum_pasti: "Belum pasti",
} as const;

export const LABEL_KUALITAS_FOTO = {
  jelas: "Jelas",
  kurang_jelas: "Kurang jelas",
  tidak_terbaca: "Tidak terbaca",
} as const;

export const LABEL_HASIL_BANDING = {
  sama: "Sama",
  berbeda: "Berbeda",
  tidak_pasti: "Tidak pasti",
} as const;

export const LABEL_JENIS_BANDING = {
  kelengkapan: "Kelengkapan",
  jumlah: "Jumlah",
  kondisi: "Kondisi",
} as const;

/** E8: pesan khusus saat kasus contoh diperiksa (ulang). */
export const PESAN_KASUS_CONTOH_AI =
  "Kasus contoh tidak memakai AI. Hasilnya simulasi tetap. Buat kasus baru untuk mencoba pemeriksaan AI.";

/** Pemberitahuan sebelum menekan "Periksa bukti" (keputusan pemilik proyek: foto terkunci setelah pemeriksaan AI apa pun). */
export const TEKS_FOTO_TERKUNCI =
  "Setelah pemeriksaan dimulai, foto yang sudah ada terkunci: tidak bisa dihapus atau diganti jenisnya. Foto tambahan tetap bisa diunggah untuk periksa ulang.";

export const LABEL_STATUS_UJI = {
  bertahan: "Bertahan",
  lemah: "Lemah",
  gugur: "Gugur",
} as const;

export const PENJELASAN_STATUS_UJI = {
  bertahan: "didukung bukti dan tidak ada celah besar",
  lemah: "bukti kurang, tidak jelas, atau belum cukup",
  gugur: "foto yang terbaca bertentangan dengan argumen",
} as const;

export const TEKS_TANPA_ARGUMEN = "Tidak ada argumen yang didukung bukti";

export const PESAN_UJI_ARGUMEN_BELUM_SELESAI = "Uji argumen belum selesai";

/** Pesan untuk kegagalan Pembela atau Penguji. Hasil pemeriksaan foto tetap tampil. */
export function pesanGagalArgumen(kode: string | null, sekarang: Date = new Date()): string {
  switch (kode) {
    case "kuota_habis":
      return pesanGagalAi(kode, sekarang);
    case "batas_waktu":
      return "Waktu pekerjaan habis sebelum Pembela atau Penguji selesai.";
    case "batas_panggilan":
      return "Jatah permintaan ke layanan AI untuk pemeriksaan ini sudah habis sebelum Pembela atau Penguji selesai.";
    case "keluaran_tidak_sah":
      return "Jawaban Pembela atau Penguji tidak lolos pemeriksaan, jadi tidak disimpan.";
    case "sibuk":
      return "Layanan AI sedang sibuk dan belum menjawab setelah dicoba ulang.";
    case "macet":
      return "Uji argumen berhenti tanpa kabar lebih dari 5 menit.";
    default:
      return "Uji argumen gagal karena galat layanan.";
  }
}
