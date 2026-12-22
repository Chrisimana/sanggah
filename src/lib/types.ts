/**
 * Tipe data inti Sanggah.
 * Kekuatan kasus hanya tiga label teks. Jangan memakai persentase atau skor angka.
 */

export type Kekuatan = "Kuat" | "Perlu bukti" | "Lemah";

export const DAFTAR_KEKUATAN: readonly Kekuatan[] = ["Lemah", "Perlu bukti", "Kuat"];

export type StatusSyarat = "Terpenuhi" | "Kurang" | "Tidak jelas";

/** Nomor bukti selalu berbentuk B1, B2, B3, ... */
export type IdBukti = `B${number}`;

export type KategoriRetur =
  | "tidak-lengkap"
  | "berbeda-dipakai"
  | "jumlah-dana-salah";

export type IdSyarat =
  | "kemasan-diterima"
  | "jumlah-barang"
  | "resi-retur"
  | "bukti-ketidaksesuaian"
  | "penjelasan";

export type JenisIlustrasi =
  | "botol-paket-retur"
  | "botol-isi-paket"
  | "botol-packing"
  | "sepatu-paket-retur"
  | "sepatu-sepasang"
  | "sepatu-sol"
  | "sepatu-packing"
  | "mug-packing"
  | "mug-foto-pembeli"
  | "catatan-stok"
  | "resi";

export interface Bukti {
  id: IdBukti;
  judul: string;
  /** Deskripsi isi gambar, juga dipakai sebagai teks alternatif. */
  keterangan: string;
  /** "syarat" = diminta aturan Shopee. "pendukung" = tambahan, bukan syarat resmi. */
  peran: "syarat" | "pendukung";
  kualitas: "Jelas" | "Buram";
  ilustrasi: JenisIlustrasi;
  /** Teks pada ilustrasi resi, jika ada. */
  teksResi?: string;
  sumber: "Seller" | "Pembeli";
}

/** Status satu syarat bukti Shopee untuk sebuah kasus. */
export interface SyaratBukti {
  idSyarat: IdSyarat;
  status: StatusSyarat;
  bukti: IdBukti[];
  catatan: string;
}

export interface LangkahAgen {
  urutan: number;
  judul: string;
  hasil: string;
  status: "Selesai" | "Menunggu seller";
  /** ISO 8601, waktu simulasi. */
  waktu: string;
}

export interface Argumen {
  /** P1, P2 untuk Pembela; bantahan Penguji memakai id yang sama dengan argumen yang dibantah. */
  id: string;
  pihak: "Pembela" | "Penguji";
  isi: string;
  bukti: IdBukti[];
}

export type AksiSeller = "Setujui" | "Ubah" | "Tolak";

/** Keputusan seller atas saran agen. Disimpan di browser sebagai simulasi. */
export interface Keputusan {
  idKasus: string;
  aksi: AksiSeller;
  /** Diisi saat seller memilih Ubah. */
  kekuatanSeller?: Kekuatan;
  catatan?: string;
  waktu: string;
}

export interface PesanChat {
  dari: "Pembeli" | "Seller";
  isi: string;
  waktu: string;
}

export interface DataPesanan {
  produk: string;
  varian: string;
  jumlah: number;
  harga: number;
  dikirim: string;
  returDiajukan: string;
  paketReturDiterima?: string;
  /** Tuntutan pembeli, ditulis netral. */
  tuntutan: string;
}

export interface Kasus {
  id: string;
  nomorPesanan: string;
  judul: string;
  kategori: KategoriRetur;
  alasanPembeli: string;
  /** Batas waktu banding dalam simulasi (ISO 8601). Bukan aturan resmi. */
  batasBanding: string;
  pesanan: DataPesanan;
  bukti: Bukti[];
  chat: PesanChat[];
  rencana: LangkahAgen[];
  syarat: SyaratBukti[];
  argumen: Argumen[];
  kekuatan: Kekuatan;
  alasan: string;
  buktiKurang: string[];
}

export type StatusKasus =
  | "Menunggu keputusan"
  | "Disetujui seller"
  | "Diubah seller"
  | "Ditolak seller";

export interface CatatanRiwayat {
  id: string;
  idKasus: string;
  waktu: string;
  pelaku: "Agen" | "Seller";
  aksi: string;
}
