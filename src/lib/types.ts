/**
 * Tipe data inti Sanggah.
 * Kekuatan kasus hanya tiga label teks. Jangan memakai persentase atau skor angka.
 */

export type Kekuatan = "Kuat" | "Perlu bukti" | "Lemah";

export const DAFTAR_KEKUATAN: readonly Kekuatan[] = ["Lemah", "Perlu bukti", "Kuat"];

export type StatusSyarat = "Terpenuhi" | "Kurang" | "Tidak jelas";

/** Nomor bukti selalu berbentuk B1, B2, B3, ... */
export type IdBukti = `B${number}`;

export type KategoriRetur = "tidak-lengkap" | "berbeda-dipakai" | "jumlah-dana-salah";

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

/** Jenis foto yang boleh diunggah pengunjung. "lainnya" hanya untuk data contoh. */
export const JENIS_FOTO_UNGGAH = ["packing", "label_resi", "klaim_pembeli", "barang_retur"] as const;
export type JenisFoto = (typeof JENIS_FOTO_UNGGAH)[number] | "lainnya";

export const LABEL_JENIS_FOTO: Record<JenisFoto, string> = {
  packing: "Foto packing",
  label_resi: "Label resi",
  klaim_pembeli: "Klaim pembeli",
  barang_retur: "Barang retur",
  lainnya: "Lainnya",
};

export interface Bukti {
  id: IdBukti;
  judul: string;
  /** Deskripsi isi gambar, juga dipakai sebagai teks alternatif. */
  keterangan: string;
  jenis: JenisFoto;
  /** "syarat" = diminta aturan Shopee. "pendukung" = tambahan. NULL bila belum diperiksa. */
  peran: "syarat" | "pendukung" | null;
  kualitas: "Jelas" | "Buram" | null;
  sumber: "Seller" | "Pembeli";
  /** Ilustrasi SVG untuk kasus contoh. */
  ilustrasi?: JenisIlustrasi;
  teksResi?: string;
  /** URL baca sementara untuk foto unggahan. Tidak pernah disimpan. */
  url?: string;
  /** Id baris bukti, hanya untuk pemilik kasus (hapus foto dan ganti jenis). */
  uuid?: string;
}

/** Status satu syarat bukti Shopee pada sebuah pemeriksaan. */
export interface SyaratBukti {
  idSyarat: IdSyarat;
  status: StatusSyarat;
  bukti: IdBukti[];
  catatan: string;
}

export type StatusLangkah = "Menunggu" | "Berjalan" | "Selesai" | "Menunggu seller" | "Gagal";

export interface LangkahAgen {
  urutan: number;
  judul: string;
  hasil: string | null;
  status: StatusLangkah;
  /** ISO 8601. */
  waktu: string | null;
  /** Nama alat agen; dipakai untuk menggabung langkah yang diulang di tampilan. NULL untuk kasus contoh. */
  alat?: string | null;
}

export type StatusUji = "bertahan" | "lemah" | "gugur";

export interface Argumen {
  /** P1, P2 untuk Pembela; bantahan Penguji memakai kode yang sama dengan argumen yang dibantah. */
  id: string;
  /** Id baris argumen Pembela, dipakai saat seller menyetujui. Server memeriksa ulang kepemilikannya. */
  uuid?: string;
  pihak: "Pembela" | "Penguji";
  isi: string;
  bukti: IdBukti[];
  /** Hanya bantahan Penguji dari AI. */
  statusUji?: StatusUji | null;
  /** Syarat Shopee yang belum terpenuhi, dirujuk Penguji sebagai bukti yang tidak ada. */
  syaratKurang?: IdSyarat[];
  /** Bantahan Penguji: keberatan terkuat terhadap argumen. isi berisi penilaian. */
  celah?: string | null;
  /** Keterangan singkat dari sistem jika kode mengubah status. */
  keteranganSistem?: string | null;
}

export type AksiSeller = "Setujui" | "Ubah" | "Tolak";

/** Argumen Pembela seperti saat seller menyetujui. teksSeller null = memakai teks AI apa adanya. */
export interface ArgumenDisetujui {
  kode: string;
  urutan: number;
  dipakai: boolean;
  teksAi: string;
  teksSeller: string | null;
}

/** Keputusan seller atas satu pemeriksaan. */
export interface Keputusan {
  id: string;
  pemeriksaanId: string;
  aksi: AksiSeller;
  kekuatanSeller?: Kekuatan;
  /** Catatan Ubah penilaian, atau alasan Tolak. */
  catatan?: string;
  waktu: string;
  /** Hanya Setujui. */
  argumen?: ArgumenDisetujui[];
}

export type SebabTinjau = "foto_baru" | "pemeriksaan_baru" | "argumen_diperbarui";

/** Persetujuan terakhir sesi ini atas kasus, beserta apakah masih berlaku sebagai versi terbaru. */
export interface InfoPersetujuan {
  keputusan: Keputusan;
  /** true: persetujuan atas pemeriksaan yang sedang tampil. false: atas pemeriksaan sebelumnya. */
  padaPemeriksaanIni: boolean;
  usang: boolean;
  sebab: SebabTinjau[];
  /** Foto yang disahkan sesudah persetujuan. */
  fotoBaru: IdBukti[];
}

export interface PesanChat {
  dari: "Pembeli" | "Seller";
  isi: string;
  waktu: string | null;
}

export interface DataPesanan {
  produk: string;
  varian: string | null;
  jumlah: number;
  harga: number | null;
  dikirim: string | null;
  returDiajukan: string | null;
  paketReturDiterima: string | null;
  /** Tuntutan pembeli, ditulis netral. */
  tuntutan: string;
}

export type StatusPemeriksaan = "Menunggu" | "Berjalan" | "Selesai" | "Gagal";

/** Arah temuan terhadap alasan banding seller. Dihitung kode, bukan dipilih model. */
export type ArahTemuan = "mendukung" | "bertentangan" | "belum_pasti";

/** Pembacaan satu foto oleh layanan AI. */
export interface TemuanFoto {
  bukti: IdBukti;
  kualitas: "jelas" | "kurang_jelas" | "tidak_terbaca";
  terlihat: string;
  tidakPasti: string;
}

/** Perbandingan foto awal dan foto retur (atau jumlah pesanan). Hasil dihitung kode. */
/** Identitas barang: barang di foto retur sama dengan barang di foto awal, berbeda, atau belum pasti. */
export interface IdentitasBarangTampil {
  hasil: "sama" | "berbeda" | "tidak_pasti";
  /** Kalimat bahasa biasa, disusun kode. */
  keterangan: string;
  /** Perbedaan yang tidak dihitung sebagai tanda barang berbeda (cahaya, sudut foto, bagian terlepas, ...). */
  diabaikan: string[];
}

export interface PerbandinganFotoTampil {
  jenis: "kelengkapan" | "jumlah" | "kondisi";
  hal: string;
  hasil: "sama" | "berbeda" | "tidak_pasti";
  buktiAwal: IdBukti | null;
  buktiRetur: IdBukti | null;
  keterangan: string;
  /** Hanya kelengkapan pada hasil AI: bagian ini disebut di klaim seller (dari pengamatan foto tersimpan). */
  diklaim?: boolean;
}

/** Satu hasil pemeriksaan agen. Kasus bisa punya banyak; yang lama tidak ditimpa. */
export interface Pemeriksaan {
  id: string;
  sumber: "simulasi" | "ai";
  status: StatusPemeriksaan;
  rencana: LangkahAgen[];
  syarat: SyaratBukti[];
  argumen: Argumen[];
  kekuatan: Kekuatan | null;
  alasan: string | null;
  buktiKurang: string[];
  selesaiPada: string | null;
  /** Hanya pemeriksaan AI; kosong atau null untuk hasil simulasi. */
  kodeGalat: string | null;
  arah: ArahTemuan | null;
  model: string | null;
  modelFoto: string | null;
  temuanFoto: TemuanFoto[];
  perbandingan: PerbandinganFotoTampil[];
  /** Hanya hasil AI yang menilai identitas barang; NULL untuk hasil lama dan simulasi. */
  identitas?: IdentitasBarangTampil | null;
  /** Foto dibaca model cadangan (bukan model foto utama). */
  modelFotoCadangan?: boolean;
  fotoTambahan: { permintaan: string; terkait: string }[];
  /** Pembela dan Penguji (hanya AI). "belum" untuk hasil simulasi dan hasil AI sebelum tahap 4. */
  statusArgumen: "belum" | "berjalan" | "selesai" | "gagal";
  kodeGalatArgumen: string | null;
  /** Kekuatan dari Koordinator; kekuatan di atas adalah kekuatan akhir (tidak pernah lebih tinggi). */
  kekuatanKoordinator: Kekuatan | null;
  catatanPembela: string | null;
  risikoPenguji: string | null;
  /** Sudah berapa kali pemeriksaan atau uji argumen dilanjutkan (maks 1). */
  lanjutan: number;
  /** Pemeriksaan gagal setelah foto terbaca: bisa dilanjutkan sekali tanpa membaca foto ulang. */
  bisaLanjutkan?: boolean;
  /** Uji argumen gagal atau belum: bisa dilanjutkan sekali per baris (juga pada baris lanjutan pemeriksaan). */
  bisaLanjutkanArgumen?: boolean;
  /** Baris ini hasil Lanjutkan pemeriksaan (lanjutan_dari terisi), jadi tidak bisa dilanjutkan sebagai pemeriksaan lagi. */
  dariLanjutan?: boolean;
  /** Detik sejak pekerjaan dimulai saat halaman disusun server (hanya pemeriksaan yang berjalan). */
  detikBerjalan?: number | null;
}

/** Kasus seperti yang dilihat satu pengunjung (hasil query dengan pemeriksaan kepemilikan). */
/** Jenis kasus contoh (migrasi 0007): simulasi = ilustrasi dan hasil tulisan tangan; asli = foto tim dan hasil AI asli. */
export type JenisContoh = "simulasi" | "asli";

/** Keterangan hasil AI asli pada kasus contoh asli. Tanggal dan model dari baris pemeriksaan yang disalin. */
export interface InfoHasilAsli {
  /** Waktu pemeriksaan asli selesai (ISO). */
  tanggal: string;
  modelFoto: string | null;
  modelFotoCadangan: boolean;
  modelAgen: string | null;
  /** Catatan tim, ditampilkan terpisah dari jawaban AI. */
  catatanTim: string | null;
}

export interface Kasus {
  /** Id untuk alamat: slug untuk kasus contoh, uuid untuk kasus pengunjung. */
  id: string;
  uuid: string;
  contoh: boolean;
  nomorPesanan: string;
  judul: string;
  kategori: KategoriRetur;
  aturanVersi: string;
  alasanPembeli: string;
  /** Diisi seller dari Seller Centre (ISO 8601). Bukan dihitung otomatis. */
  batasBanding: string;
  pesanan: DataPesanan;
  bukti: Bukti[];
  chat: PesanChat[];
  /** Pemeriksaan terbaru yang boleh dilihat pengunjung ini, atau null. */
  pemeriksaan: Pemeriksaan | null;
  /** Keputusan aktif pengunjung ini atas pemeriksaan di atas. */
  keputusan: Keputusan | null;
  /**
   * Pemeriksaan yang lebih baru dari pemeriksaan di atas tetapi belum selesai (berjalan atau gagal).
   * Hasil selesai sebelumnya dan keputusan atasnya tetap berlaku.
   */
  pemeriksaanBaru: Pemeriksaan | null;
  /** Penilaian seller dari "Ubah penilaian". Tidak pernah menimpa penilaian sistem. */
  penilaianSeller: Kekuatan | null;
  persetujuan: InfoPersetujuan | null;
  /** Foto sah yang ditambahkan sesudah pemeriksaan AI di atas dimulai. */
  fotoBelumDiperiksa: IdBukti[];
  status: StatusKasus;
  kedaluwarsaPada: string | null;
  /** Foto yang masih bisa ditambahkan (hanya kasus milik sendiri). */
  slotFotoTersisa: number;
  /** Batas pemeriksaan AI per sesi per hari dari konfigurasi server (bawaan 2). */
  batasPeriksaHarian: number;
  /** Pernyataan seller (opsional). Bukan bukti. */
  klaimSeller: string | null;
  /** true setelah ada pemeriksaan AI apa pun: foto lama tidak bisa dihapus atau diganti jenisnya. */
  fotoTerkunci: boolean;
  /** Hanya di komputer pengembang (SANGGAH_AI_TIRUAN=1, bukan produksi): pemeriksaan memakai klien tiruan. */
  aiTiruan?: boolean;
  /** Kasus contoh: simulasi atau asli. NULL untuk kasus pengunjung. */
  jenisContoh?: JenisContoh | null;
  /** Kasus contoh: waktu acuan sisa waktu banding (jam simulasi, atau waktu pemeriksaan asli selesai). */
  waktuAcuan?: string | null;
  /** Kasus contoh asli: tanggal, model, dan catatan tim. */
  infoAsli?: InfoHasilAsli | null;
  /** Kasus pengunjung yang disalin dari kasus contoh asli ("Coba periksa sendiri dengan foto ini"). */
  disalinDari?: { id: string; judul: string } | null;
}

/** Langkah agen pada kasus contoh, dengan nama alat yang sama seperti agen asli. */
export interface LangkahContoh extends LangkahAgen {
  status: "Selesai";
  hasil: string;
  waktu: string;
  alat: "susun_rencana" | "ambil_pesanan" | "cari_kebijakan" | "periksa_foto" | "nilai_syarat" | "susun_argumen" | "uji_argumen";
  /** Detik dari awal pemeriksaan, untuk menyusun waktu langkah. */
  detikMulai: number;
  detikSelesai: number;
}

/**
 * Data sumber kasus contoh yang ditulis tangan (simulasi). Kekuatan, alasan, bukti kurang, dan rencana
 * disusun kode dengan fungsi yang sama seperti agen asli (src/data/kasus-contoh.ts).
 */
export interface SpekKasusContoh {
  id: string;
  nomorPesanan: string;
  judul: string;
  kategori: KategoriRetur;
  alasanPembeli: string;
  batasBanding: string;
  /** Pernyataan seller, bukan bukti. Maks 200 karakter seperti formulir. */
  klaimSeller: string;
  pesanan: DataPesanan & { dikirim: string; returDiajukan: string };
  bukti: (Omit<Bukti, "url" | "peran" | "kualitas" | "jenis"> & {
    peran: "syarat" | "pendukung";
    kualitas: "Jelas" | "Buram";
    ilustrasi: JenisIlustrasi;
  })[];
  chat: (PesanChat & { waktu: string })[];
  /** Awal pemeriksaan simulasi (ISO). */
  mulai: string;
  /** Perbandingan foto (simulasi). Arah temuan dihitung kode dari daftar ini. */
  perbandingan: {
    jenis: "kelengkapan" | "jumlah" | "kondisi";
    hal: string;
    hasil: "sama" | "berbeda" | "tidak_pasti";
    buktiAwal: IdBukti | null;
    buktiRetur: IdBukti | null;
    /** Hanya jumlah-dana-salah: jumlah di foto awal dikurangi jumlah pesanan. */
    selisihPesanan?: number;
    keterangan: string;
  }[];
  syarat: SyaratBukti[];
  /** Bagian penjelasan yang ditulis "model" pada alasan; kalimat arah dan status syarat ditambah kode. */
  penjelasan: string;
  pembela: { kode: string; isi: string; bukti: IdBukti[] }[];
  catatanPembela: string;
  bantahan: {
    kode: string;
    status: StatusUji;
    celah: string;
    penilaian: string;
    bukti: IdBukti[];
    syaratKurang: IdSyarat[];
  }[];
  risiko: string;
}

/** Kasus contoh lengkap: data sumber ditambah hasil yang disusun kode (dipakai seed dan landing). */
export interface KasusContoh extends SpekKasusContoh {
  arah: ArahTemuan;
  rencana: LangkahContoh[];
  argumen: Argumen[];
  kekuatanKoordinator: Kekuatan;
  kekuatan: Kekuatan;
  alasan: string;
  buktiKurang: string[];
}

export type StatusKasus =
  | "Menunggu pemeriksaan"
  | "Pemeriksaan berjalan"
  | "Pemeriksaan gagal"
  | "Menunggu keputusan"
  | "Perlu ditinjau lagi"
  | "Disetujui seller"
  | "Diubah seller"
  | "Ditolak seller";

export type PelakuRiwayat = "AI" | "Seller" | "Sistem";

export interface CatatanRiwayat {
  id: string;
  waktu: string;
  pelaku: PelakuRiwayat;
  /** true: catatan contoh bersama (simulasi), bukan keluaran AI sungguhan. */
  simulasi: boolean;
  aksi: string;
  /** Perubahan teks argumen oleh seller. */
  perubahan?: { kode: string; teksAi: string; teksSeller: string };
}

/** Riwayat satu kasus, terbaru di atas. */
export interface RiwayatKasus {
  /** Id alamat kasus (slug atau uuid). */
  idKasus: string;
  nomorPesanan: string;
  judul: string;
  contoh: boolean;
  jenisContoh?: JenisContoh | null;
  status: StatusKasus;
  catatan: CatatanRiwayat[];
}
