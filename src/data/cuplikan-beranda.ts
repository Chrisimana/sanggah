/**
 * Cuplikan beranda dari kasus contoh asli "Tutup dan sedotan botol tidak kembali". DISUSUN scripts/db-contoh-asli.mts dari salinan hasil uji
 * yang sama dengan baris database; jangan diubah tangan. Teks Pembela dan Penguji (kolom argumen.isi) apa adanya;
 * Celah dan Penilaian dipisah saat tampil dengan pisahIsiBantahan. Ukuran foto dibaca dari berkasnya.
 */
export const CUPLIKAN_BERANDA = {
  "slug": "tutup-botol-hilang",
  "judul": "Tutup dan sedotan botol tidak kembali",
  "kategori": "tidak-lengkap",
  "kekuatan": "perlu_bukti",
  "diperiksa": "2026-12-24T15:00:49.923Z",
  "fotoSebelum": {
    "nomor": 1,
    "jenis": "packing",
    "berkas": "/kasus-asli/tutup-botol-hilang-b1.webp",
    "lebar": 1200,
    "tinggi": 1600
  },
  "fotoSesudah": {
    "nomor": 3,
    "jenis": "barang_retur",
    "berkas": "/kasus-asli/tutup-botol-hilang-b3.webp",
    "lebar": 1200,
    "tinggi": 1600
  },
  "pembela": {
    "kode": "P1",
    "isi": "Di foto packing B1 tutup botol terlihat lengkap, sedangkan di foto retur B2 dan B3 tutup botol tidak terlihat dan bagian mulut botol terbuka.",
    "bukti": [
      "B1",
      "B2",
      "B3"
    ]
  },
  "penguji": {
    "kode": "P1",
    "isi": "Celah: Apakah tutup botol terlepas atau tersimpan terpisah di luar sudut pandang foto retur B2 dan B3?\nPenilaian: Foto B1, B2, B3 mendukung argumen ini, tetapi Foto kemasan saat diterima belum terpenuhi, jadi argumen ini belum cukup kuat.\nKeterangan sistem: Status diturunkan sistem dari bertahan menjadi lemah: masih ada syarat yang belum terpenuhi.",
    "statusUji": "lemah",
    "bukti": [
      "B1",
      "B2",
      "B3"
    ]
  }
} as const;
