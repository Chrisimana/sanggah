import { waktuResetKuota } from "@/lib/agen/konfigurasi";
import { formatWaktu } from "@/lib/waktu";
import type { KategoriRetur } from "@/lib/types";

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

export const TEKS_PERKIRAAN_WAKTU = "biasanya 1 sampai 4 menit";
/** Pekerjaan berjalan di server (after), terpisah dari halaman. Dibuktikan uji tampilan: tutup lalu buka lagi. */
export const TEKS_BOLEH_TUTUP =
  "Halaman ini boleh ditutup. Pemeriksaan tetap berjalan di server; buka lagi kasus ini nanti untuk melihat hasilnya.";
export const TEKS_MODE_TIRUAN = "Mode tiruan: tidak memanggil Google. Hasil disusun klien tiruan untuk uji tampilan.";

/** "45 detik", "1 menit 5 detik". */
export function teksLamaBerjalan(detik: number): string {
  const d = Math.max(0, Math.floor(detik));
  const m = Math.floor(d / 60);
  const s = d % 60;
  return m === 0 ? `${s} detik` : `${m} menit${s ? ` ${s} detik` : ""}`;
}

export const BUKAN_KARENA_FOTO = "Ini bukan karena foto Anda.";

/** Kode galat yang berasal dari layanan AI, bukan dari foto. */
const GALAT_LAYANAN = new Set(["sibuk", "antrean_penuh", "batas_waktu", "batas_waktu_cadangan", "batas_panggilan", "keluaran_tidak_sah", "layanan_ai", "macet"]);

/**
 * Penyebab kegagalan pemeriksaan AI dalam bahasa sederhana. Tidak pernah menampilkan galat mentah.
 * Untuk galat layanan, pesan menegaskan bahwa fotonya tidak salah. Langkah berikutnya: {@link langkahGagalAi}.
 */
export function pesanGagalAi(kode: string | null, sekarang: Date = new Date()): string {
  switch (kode) {
    case "kuota_habis":
      return `Kuota pemeriksaan AI hari ini sudah habis. Kasus contoh tetap bisa dibuka. Perkiraan tersedia kembali: ${formatWaktu(waktuResetKuota(sekarang).toISOString())} WIB.`;
    case "antrean_penuh":
      return `Terlalu banyak permintaan ke layanan AI dalam satu menit, jadi pemeriksaan tidak mendapat giliran. ${BUKAN_KARENA_FOTO}`;
    case "sibuk":
      return `Layanan AI Google sedang sibuk dan belum menjawab setelah dicoba beberapa kali. ${BUKAN_KARENA_FOTO}`;
    case "batas_waktu":
      return `Layanan AI terlalu lama menjawab, jadi pemeriksaan dihentikan karena melewati batas waktu. ${BUKAN_KARENA_FOTO}`;
    case "batas_waktu_cadangan":
      return `Model foto utama tidak bisa dipakai, dan model foto cadangan juga tidak menjawab dalam batas waktu. Pemeriksaan dihentikan dan tidak diulang otomatis. ${BUKAN_KARENA_FOTO}`;
    case "batas_panggilan":
      return `Pemeriksaan mencapai batas permintaan ke layanan AI, biasanya karena layanan sibuk atau jawaban AI perlu diperbaiki. ${BUKAN_KARENA_FOTO}`;
    case "keluaran_tidak_sah":
      return `Jawaban layanan AI tidak sesuai format yang diperiksa sistem, jadi tidak disimpan. Masalahnya ada di jawaban AI. ${BUKAN_KARENA_FOTO}`;
    case "foto_tidak_tersedia":
      return "Foto bukti tidak bisa diambil dari penyimpanan, jadi tidak bisa dikirim ke layanan AI.";
    case "foto_tidak_lengkap":
      return "Ada foto bukti yang tidak ikut dibaca, jadi pemeriksaan dihentikan supaya hasilnya tidak setengah jalan.";
    case "macet":
      return `Pemeriksaan berhenti tanpa kabar lebih dari 5 menit, biasanya karena server terputus. ${BUKAN_KARENA_FOTO}`;
    default:
      return `Layanan AI gagal memproses permintaan. ${BUKAN_KARENA_FOTO}`;
  }
}

/** Langkah berikutnya untuk seller setelah pemeriksaan gagal. Kosong bila pesan penyebab sudah memuatnya (kuota habis). */
/** Penjelasan saat tombol lanjutan sudah dipakai satu kali (tampil menggantikan tombol). */
export const TEKS_LANJUTAN_TERPAKAI =
  "Lanjutkan pemeriksaan sudah dipakai satu kali untuk pemeriksaan ini, jadi tidak bisa dilanjutkan lagi.";
export const TEKS_LANJUTAN_ARGUMEN_TERPAKAI =
  "Lanjutkan uji argumen sudah dipakai satu kali untuk pemeriksaan ini, jadi tidak bisa dilanjutkan lagi.";
export const LANGKAH_SETELAH_ARGUMEN_TERPAKAI =
  "Hasil pemeriksaan foto dan syarat di bawah tetap bisa dipakai untuk keputusan Anda. Untuk mendapatkan argumen dan bantahan, jalankan pemeriksaan baru beberapa menit lagi; pemeriksaan baru memakai satu jatah pemeriksaan harian dan membaca foto lagi.";

export function langkahGagalAi(kode: string | null, o: { bisaLanjut?: boolean } = {}): string {
  if (kode === "kuota_habis") return "";
  if (o.bisaLanjut) {
    return "Hasil baca foto sudah tersimpan. Tunggu beberapa menit, lalu tekan Lanjutkan pemeriksaan. Foto tidak dibaca ulang dan tidak memakai jatah pemeriksaan harian.";
  }
  if (kode === "foto_tidak_tersedia") {
    return "Muat ulang halaman ini. Bila foto tidak tampil di daftar bukti, buat kasus baru dan unggah ulang fotonya.";
  }
  if (kode === "foto_tidak_lengkap") return "Jalankan pemeriksaan lagi. Pemeriksaan ulang memakai satu jatah pemeriksaan harian.";
  if (!kode || GALAT_LAYANAN.has(kode)) {
    return "Tunggu beberapa menit, lalu jalankan pemeriksaan lagi. Pemeriksaan ulang memakai satu jatah pemeriksaan harian.";
  }
  return "Jalankan pemeriksaan lagi beberapa menit lagi.";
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

/** Identitas barang di foto retur dibanding foto awal (dihitung sistem). */
export const LABEL_IDENTITAS = {
  sama: "Barang yang sama",
  berbeda: "Barang berbeda",
  tidak_pasti: "Belum pasti",
} as const;

/** Kategori tidak lengkap, tetapi barang di foto retur tampak berbeda: seller disarankan memeriksa kategori. */
export const SARAN_CEK_KATEGORI =
  'Barang di foto retur tampak berbeda dari barang di foto awal, jadi kelengkapannya belum bisa dibandingkan. Periksa kategori kasus: bila barang yang dikembalikan memang barang lain, kategori yang sesuai adalah "Barang retur berbeda atau sudah dipakai".';

/** Keterangan bila foto dibaca model cadangan. */
export const TEKS_MODEL_CADANGAN =
  "Foto dibaca model cadangan karena model foto utama sedang sibuk, kuotanya hari ini habis, atau tidak menjawab dalam 90 detik. Alasannya tercatat di langkah membaca foto.";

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
  "Kasus contoh tidak bisa diperiksa ulang. Buat kasus baru, atau pakai Coba periksa sendiri pada kasus contoh dengan hasil AI asli.";

/** Pemberitahuan sebelum menekan "Periksa bukti" (keputusan pemilik proyek: foto terkunci setelah pemeriksaan AI apa pun). */
/**
 * Pemberitahuan sebelum Periksa bukti bila foto pembanding yang dibutuhkan kategori ini belum ada (lihat
 * fotoPembandingKurang di foto-dibaca.ts). NULL bila lengkap. Seller tetap boleh melanjutkan.
 */
export function teksFotoPembandingKurang(
  kurang: { packing: boolean; retur: boolean },
  kategori: KategoriRetur,
  batasHarian: number,
): string | null {
  let awal: string;
  if (kurang.packing && kurang.retur) {
    awal = "Foto packing dan foto barang retur belum ada. Tanpa keduanya, barang sebelum dikirim dan sesudah dikembalikan tidak bisa dibandingkan, jadi hasilnya kemungkinan Belum pasti.";
  } else if (kurang.retur) {
    awal = "Foto barang retur belum ada. Tanpa foto itu, barang yang dikembalikan tidak bisa dibandingkan dengan foto packing, jadi hasilnya kemungkinan Belum pasti.";
  } else if (kurang.packing) {
    awal =
      kategori === "jumlah-dana-salah"
        ? "Foto packing belum ada. Tanpa foto itu, jumlah barang saat dikemas tidak bisa dihitung, jadi hasilnya kemungkinan Belum pasti."
        : "Foto packing belum ada. Tanpa foto itu, tidak ada foto barang sebelum dikirim sebagai pembanding, jadi hasilnya kemungkinan Belum pasti.";
  } else return null;
  return `${awal} Pemeriksaan ini tetap memakai satu dari ${batasHarian} jatah pemeriksaan hari ini. Anda tetap boleh melanjutkan, atau tambahkan fotonya dulu.`;
}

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
      return `Layanan AI sedang sibuk dan belum menjawab setelah dicoba ulang. ${BUKAN_KARENA_FOTO}`;
    case "macet":
      return "Uji argumen berhenti tanpa kabar lebih dari 5 menit.";
    default:
      return "Uji argumen gagal karena galat layanan.";
  }
}
