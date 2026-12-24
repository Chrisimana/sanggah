-- Tahap 8B, mundur: menghapus tiga kasus contoh asli beserta turunannya (ON DELETE CASCADE), termasuk keputusan
-- pengunjung atas kasus itu. Salinan milik pengunjung tetap ada (disalin_dari menjadi NULL). Foto statis tidak tersentuh.

BEGIN;
DELETE FROM kasus WHERE contoh AND jenis_contoh = 'asli' AND slug IN ('tutup-botol-hilang', 'tutup-botol-terlepas', 'botol-berbeda');
COMMIT;
