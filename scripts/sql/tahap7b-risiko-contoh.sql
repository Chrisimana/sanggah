-- Tahap 7B: tanda "perlu dicek ulang" dihapus (tabel sumber dicek pemilik proyek pada 24 Desember 2026).
-- Kalimat risiko Penguji pada hasil simulasi kasus contoh masih menyebut tanda itu. SQL ini hanya mengubah
-- kalimat tersebut pada pemeriksaan simulasi bersama (sesi_id NULL) milik kasus contoh. Tanpa DELETE.
-- DIJALANKAN satu kali pada 24 Desember 2026 atas izin pemilik, dalam transaksi: tepat 1 baris berubah, lalu COMMIT.
BEGIN;
UPDATE pemeriksaan p
SET risiko_penguji = 'Tanpa foto kemasan paket retur yang tajam, Shopee bisa menilai noda di sol muncul setelah paket dibuka.'
FROM kasus k
WHERE p.kasus_id = k.id
  AND k.contoh = true
  AND p.sesi_id IS NULL
  AND p.risiko_penguji = 'Tanpa foto kemasan paket retur yang tajam, Shopee bisa menilai noda di sol muncul setelah paket dibuka. Kategori ini juga ditandai perlu dicek ulang.';
COMMIT;
