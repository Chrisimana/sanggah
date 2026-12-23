-- Tahap 6C: teks langkah 1 (rencana) kasus contoh menyebut keenam langkah, termasuk Pembela dan Penguji.
-- Disusun otomatis oleh scripts/db-rencana-contoh.mts. Jangan diubah tangan.
-- Satu UPDATE pada langkah_agen.hasil. Tanpa INSERT, DELETE, DROP, TRUNCATE, atau ALTER.
-- Keputusan dan log tidak disentuh, jadi persetujuan yang ada tidak menjadi "Perlu ditinjau lagi".
-- Aman dijalankan ulang: baris yang sudah memakai teks baru tidak cocok lagi dengan syarat teks lama.
UPDATE langkah_agen AS l
SET hasil = 'Rencana: 1) Membaca data pesanan dan chat; 2) Mencari syarat bukti Shopee; 3) Membaca dan membandingkan foto; 4) Menilai syarat bukti; 5) Menyusun argumen seller (Pembela); 6) Menguji argumen (Penguji).'
FROM pemeriksaan AS p
JOIN kasus AS k ON k.id = p.kasus_id
WHERE l.pemeriksaan_id = p.id
  AND k.contoh = true
  AND p.sumber = 'simulasi'
  AND p.sesi_id IS NULL
  AND p.status_argumen = 'selesai'
  AND l.alat = 'susun_rencana'
  AND l.hasil = 'Rencana: 1) Membaca data pesanan dan chat; 2) Mencari syarat bukti Shopee; 3) Membaca dan membandingkan foto; 4) Menilai syarat bukti.';
