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
}

export interface AturanKategori {
  kategori: KategoriRetur;
  judul: string;
  syarat: AturanSyarat[];
  /** Kategori yang ditandai "perlu dicek ulang". */
  perluDicekUlang: boolean;
}

const SYARAT_FOTO_RETUR: AturanSyarat[] = [
  { id: "kemasan-diterima", nama: "Foto kemasan saat diterima" },
  { id: "jumlah-barang", nama: "Foto jumlah barang" },
  { id: "resi-retur", nama: "Foto resi paket retur" },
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
      },
      { id: "penjelasan", nama: "Penjelasan ketidaksesuaian" },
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

export function namaSyarat(kategori: KategoriRetur, id: IdSyarat): string {
  return (
    ATURAN_SHOPEE[kategori].syarat.find((s) => s.id === id)?.nama ?? id
  );
}
