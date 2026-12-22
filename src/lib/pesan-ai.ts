import { waktuResetKuota } from "@/lib/agen/konfigurasi";
import { formatWaktu } from "@/lib/waktu";

/** Teks persetujuan yang wajib dicentang sebelum pemeriksaan AI. Jangan diubah tanpa izin pemilik proyek. */
export const TEKS_PERSETUJUAN_AI =
  "Foto dan isi kasus dikirim ke layanan AI Google dan dapat dipakai untuk mengembangkan produk mereka. Gunakan data simulasi saja.";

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
