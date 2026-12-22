import type { IdSyarat, KategoriRetur } from "@/lib/types";

/**
 * Aturan bukti banding retur Shopee yang dipakai Sanggah.
 * HANYA berisi aturan dari sumber di bawah. Jangan menambah atau mengarang aturan lain.
 * Foto packing adalah bukti pendukung, bukan syarat resmi pada daftar ini.
 */

export const SUMBER_ATURAN = {
  url: "https://seller.shopee.co.id/edu/article/24725",
  tanggal: "2026-08-10",
  tanggalTeks: "10 Agustus 2026",
} as const;

/** Versi aturan yang disimpan pada setiap kasus (kolom aturan_versi). */
export const ATURAN_VERSI = "2026-08-10";

export interface AturanSyarat {
  id: IdSyarat;
  nama: string;
  /**
   * true = syarat ini membuktikan keadaan PAKET RETUR yang diterima seller. Foto jenis packing (diambil sebelum
   * barang dikirim) tidak boleh dipakai untuk memenuhi atau menilai syarat ini; foto packing hanya pembanding.
   * Ini penegakan Sanggah atas makna syarat, bukan aturan Shopee tambahan.
   */
  buktiPaketRetur: boolean;
}

export interface AturanKategori {
  kategori: KategoriRetur;
  judul: string;
  syarat: AturanSyarat[];
  /** Kategori yang ditandai "perlu dicek ulang". */
  perluDicekUlang: boolean;
}

const SYARAT_FOTO_RETUR: AturanSyarat[] = [
  { id: "kemasan-diterima", nama: "Foto kemasan saat diterima", buktiPaketRetur: true },
  { id: "jumlah-barang", nama: "Foto jumlah barang", buktiPaketRetur: true },
  { id: "resi-retur", nama: "Foto resi paket retur", buktiPaketRetur: true },
];

export const ATURAN_SHOPEE: Record<KategoriRetur, AturanKategori> = {
  "tidak-lengkap": {
    kategori: "tidak-lengkap",
    judul: "Barang retur tidak lengkap",
    syarat: SYARAT_FOTO_RETUR,
    perluDicekUlang: false,
  },
  "berbeda-dipakai": {
    kategori: "berbeda-dipakai",
    judul: "Barang retur berbeda atau sudah dipakai",
    syarat: SYARAT_FOTO_RETUR,
    perluDicekUlang: true,
  },
  "jumlah-dana-salah": {
    kategori: "jumlah-dana-salah",
    judul: "Jumlah barang atau dana yang diajukan pembeli salah",
    syarat: [
      {
        id: "bukti-ketidaksesuaian",
        nama: "Foto atau video yang menunjukkan ketidaksesuaian",
        // Ketidaksesuaian jumlah dibuktikan dari kondisi sebelum dikirim, jadi foto packing sah.
        buktiPaketRetur: false,
      },
      { id: "penjelasan", nama: "Penjelasan ketidaksesuaian", buktiPaketRetur: false },
    ],
    perluDicekUlang: false,
  },
};

export const DAFTAR_KATEGORI: AturanKategori[] = Object.values(ATURAN_SHOPEE);

/**
 * Teks arah temuan per kategori. Arah dinilai terhadap alasan banding SELLER, bukan klaim pembeli,
 * dan DIHITUNG KODE dari perbandingan foto (lihat src/lib/agen/arah.ts).
 * Ini pedoman penilaian Sanggah, bukan aturan Shopee.
 */
export interface PedomanArah {
  mendukung: string;
  bertentangan: string;
}

export const PEDOMAN_ARAH: Record<KategoriRetur, PedomanArah> = {
  "tidak-lengkap": {
    mendukung: "Ada bagian atau jumlah barang yang tidak terlihat di foto retur.",
    bertentangan: "Barang retur terlihat lengkap dibanding foto awal.",
  },
  "berbeda-dipakai": {
    mendukung: "Ada perbedaan kondisi antara foto awal dan foto retur.",
    bertentangan: "Kondisi barang retur terlihat sama dengan foto awal.",
  },
  "jumlah-dana-salah": {
    mendukung: "Jumlah di foto packing sesuai pesanan.",
    bertentangan: "Jumlah di foto packing kurang dari pesanan.",
  },
};

export const PEDOMAN_BELUM_PASTI = "Foto belum cukup untuk menilai alasan banding.";

/** Penjelasan untuk tanda "perlu dicek ulang". */
export const CATATAN_PERLU_DICEK_ULANG =
  "Periksa kembali halaman sumber sebelum mengajukan banding.";

export const CATATAN_FOTO_PACKING =
  "Foto packing adalah bukti pendukung, bukan syarat resmi pada daftar ini.";

/** Syarat yang membuktikan paket retur: foto packing tidak boleh dipakai untuknya. */
export function syaratPaketRetur(kategori: KategoriRetur, id: IdSyarat): boolean {
  return ATURAN_SHOPEE[kategori].syarat.find((s) => s.id === id)?.buktiPaketRetur ?? false;
}

/** Contoh isian kolom klaim seller per kategori (hanya contoh tampilan, bukan aturan). Ditulis dari sisi seller. */
export const CONTOH_KLAIM_SELLER: Record<KategoriRetur, string> = {
  "tidak-lengkap": "Tutup botol terpasang saat dikemas, tetapi tidak ada di paket retur",
  "berbeda-dipakai": "Sepatu retur bukan pasangan yang saya kirim",
  "jumlah-dana-salah": "Saya mengirim 3 mug, pembeli menulis 2",
};

/** Contoh isian kolom alasan retur dari pembeli (hanya contoh tampilan). Ditulis dari sisi pembeli. */
export const CONTOH_ALASAN_PEMBELI: Record<KategoriRetur, string> = {
  "tidak-lengkap": "Botol datang tanpa tutup",
  "berbeda-dipakai": "Ukuran sepatu tidak sesuai pesanan",
  "jumlah-dana-salah": "Saya hanya menerima 2 mug, padahal memesan 3",
};

/** Nama syarat dari kode. Kode yang tidak dikenal ditampilkan apa adanya. */
export function namaSyaratDariKode(kategori: KategoriRetur, kode: string): string {
  return ATURAN_SHOPEE[kategori].syarat.find((s) => s.id === kode)?.nama ?? kode;
}

export function namaSyarat(kategori: KategoriRetur, id: IdSyarat): string {
  return (
    ATURAN_SHOPEE[kategori].syarat.find((s) => s.id === id)?.nama ?? id
  );
}
