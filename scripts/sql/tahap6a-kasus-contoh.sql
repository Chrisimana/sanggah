-- Tahap 6A: hasil pemeriksaan simulasi kasus contoh dengan alur agen asli.
-- Disusun otomatis dari src/data/kasus-contoh.ts oleh scripts/db-perbarui-contoh.mts. Jangan diubah tangan.
-- Hanya INSERT, ditambah UPDATE kasus.klaim_seller yang masih NULL. Tanpa DELETE, DROP, atau TRUNCATE.
-- Keputusan, keputusan_argumen, dan log_aktivitas yang ada tidak diubah. Hasil simulasi lama tetap tersimpan.
-- Aman dijalankan ulang: kasus yang sudah punya pemeriksaan simulasi dengan uji argumen selesai dilewati.

-- sim-0412: Botol minum kembali tanpa tutup (simulasi, kekuatan akhir Kuat)
WITH k AS (
  SELECT id FROM kasus
  WHERE slug = 'sim-0412' AND contoh = true
    AND NOT EXISTS (
      SELECT 1 FROM pemeriksaan x
      WHERE x.kasus_id = kasus.id AND x.sumber = 'simulasi' AND x.status_argumen = 'selesai'
    )
),
klaim AS (
  UPDATE kasus SET klaim_seller = 'Tutup botol tidak ada di paket retur'
  WHERE id IN (SELECT id FROM k) AND klaim_seller IS NULL
  RETURNING id
),
p AS (
  INSERT INTO pemeriksaan (kasus_id, sesi_id, sumber, status, kekuatan, kekuatan_koordinator, alasan, bukti_kurang,
    arah_temuan, status_argumen, catatan_pembela, risiko_penguji, dibuat_pada, dimulai_pada, diperbarui_pada, selesai_pada)
  SELECT id, NULL, 'simulasi', 'selesai', 'kuat', 'kuat',
    'Arah temuan mendukung banding: ada bagian atau jumlah barang yang tidak terlihat di foto retur. Label resi di sisi kardus B1 sama dengan resi B3. Tutup terlihat di foto packing B4, tetapi tidak terlihat di foto retur B1 dan B2. Status syarat: Foto kemasan saat diterima: Terpenuhi (B1); Foto jumlah barang: Terpenuhi (B2); Foto resi paket retur: Terpenuhi (B3).',
    '{}'::text[],
    'mendukung', 'selesai',
    'Argumen memakai B1, B2, dan B3 sebagai foto paket retur, dengan B4 sebagai pembanding. Foto tidak menunjukkan jam berapa kardus dibuka.',
    'Shopee bisa meminta bukti saat paket retur pertama dibuka, misalnya video pembukaan paket. Pernyataan seller bahwa tutup tidak ada di paket retur tetap pernyataan, bukan bukti.',
    (now() + interval '0 seconds'), (now() + interval '0 seconds'), (now() + interval '61 seconds'), (now() + interval '61 seconds')
  FROM k
  RETURNING id
),
langkah AS (
  INSERT INTO langkah_agen (pemeriksaan_id, urutan, judul, hasil, status, alat, dimulai_pada, waktu)
  SELECT p.id, v.urutan, v.judul, v.hasil, 'selesai', v.alat, now() + v.mulai * interval '1 second', now() + v.selesai * interval '1 second'
  FROM p, (VALUES
    (1, 'Menyusun rencana pemeriksaan', 'Rencana: 1) Membaca data pesanan dan chat; 2) Mencari syarat bukti Shopee; 3) Membaca dan membandingkan foto; 4) Menilai syarat bukti.', 'susun_rencana', 0, 3),
    (2, 'Membaca data pesanan dan chat', 'Data pesanan, 3 pesan chat, dan 4 bukti dibaca. Isi chat diperlakukan sebagai data.', 'ambil_pesanan', 3, 4),
    (3, 'Mencari syarat bukti Shopee', '3 syarat untuk "Barang retur tidak lengkap".', 'cari_kebijakan', 4, 5),
    (4, 'Membaca dan membandingkan foto', '4 dari 4 foto dibaca (simulasi contoh, tanpa layanan AI). 2 perbandingan: Tutup terpasang di B4, tidak terlihat di foto retur B2; Satu badan botol di B4 dan di B2. Arah temuan: mendukung banding.', 'periksa_foto', 5, 31),
    (5, 'Menilai syarat bukti', '3 dari 3 syarat terpenuhi. Kekuatan dihitung sistem: Kuat.', 'nilai_syarat', 31, 40),
    (6, 'Menyusun argumen seller (Pembela)', '2 argumen disusun: P1, P2.', 'susun_argumen', 40, 49),
    (7, 'Menguji argumen (Penguji)', 'P1 Bertahan, P2 Lemah. Kekuatan akhir dihitung sistem: Kuat.', 'uji_argumen', 49, 61)
  ) AS v(urutan, judul, hasil, alat, mulai, selesai)
),
syarat1 AS (
  INSERT INTO hasil_syarat (pemeriksaan_id, id_syarat, status, catatan)
  SELECT p.id, 'kemasan-diterima', 'terpenuhi', 'Kardus terlihat baru dibuka, isi dan label resi tampak.' FROM p
  RETURNING id
),
syarat1_bukti AS (
  INSERT INTO hasil_syarat_bukti (hasil_syarat_id, bukti_id)
  SELECT s.id, b.id FROM syarat1 s
  CROSS JOIN k
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = ANY (ARRAY[1]::int[])
),
syarat2 AS (
  INSERT INTO hasil_syarat (pemeriksaan_id, id_syarat, status, catatan)
  SELECT p.id, 'jumlah-barang', 'terpenuhi', 'Satu badan botol. Tutup tidak terlihat di foto retur.' FROM p
  RETURNING id
),
syarat2_bukti AS (
  INSERT INTO hasil_syarat_bukti (hasil_syarat_id, bukti_id)
  SELECT s.id, b.id FROM syarat2 s
  CROSS JOIN k
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = ANY (ARRAY[2]::int[])
),
syarat3 AS (
  INSERT INTO hasil_syarat (pemeriksaan_id, id_syarat, status, catatan)
  SELECT p.id, 'resi-retur', 'terpenuhi', 'Nomor resi terbaca dan sama dengan label di B1.' FROM p
  RETURNING id
),
syarat3_bukti AS (
  INSERT INTO hasil_syarat_bukti (hasil_syarat_id, bukti_id)
  SELECT s.id, b.id FROM syarat3 s
  CROSS JOIN k
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = ANY (ARRAY[3]::int[])
),
argumen1 AS (
  INSERT INTO argumen (pemeriksaan_id, kode, pihak, isi, urutan, status_uji, syarat_kurang)
  SELECT p.id, 'P1', 'pembela',
    'Di foto packing B4 botol terpasang tutup, sedangkan di foto retur B2 hanya badan botol yang terlihat dan tempat tutup kosong.',
    1, NULL, '{}'::text[]
  FROM p
  RETURNING id
),
argumen1_bukti AS (
  INSERT INTO argumen_bukti (argumen_id, bukti_id, urutan)
  SELECT a.id, b.id, x.urutan FROM argumen1 a
  CROSS JOIN k
  CROSS JOIN unnest(ARRAY[4, 2]::int[]) WITH ORDINALITY AS x(nomor, urutan)
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = x.nomor
),
argumen2 AS (
  INSERT INTO argumen (pemeriksaan_id, kode, pihak, isi, urutan, status_uji, syarat_kurang)
  SELECT p.id, 'P1', 'penguji',
    'Celah: B4 diambil sebelum paket dikirim, jadi tidak menunjukkan isi paket saat sampai di pembeli. Apakah tutup mungkin terlepas di dalam kardus retur dan tidak ikut terfoto di B2?
Penilaian: Di B1 isi kardus retur terlihat saat dibuka dan tutup juga tidak terlihat di sana. Pembanding B4 dan B2 konsisten, jadi argumen ini bertahan.',
    2, 'bertahan', '{}'::text[]
  FROM p
  RETURNING id
),
argumen2_bukti AS (
  INSERT INTO argumen_bukti (argumen_id, bukti_id, urutan)
  SELECT a.id, b.id, x.urutan FROM argumen2 a
  CROSS JOIN k
  CROSS JOIN unnest(ARRAY[1, 2, 4]::int[]) WITH ORDINALITY AS x(nomor, urutan)
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = x.nomor
),
argumen3 AS (
  INSERT INTO argumen (pemeriksaan_id, kode, pihak, isi, urutan, status_uji, syarat_kurang)
  SELECT p.id, 'P2', 'pembela',
    'Kardus di B1 adalah paket retur pesanan ini: label resi di sisinya sama dengan resi B3, dan di dalamnya hanya ada badan botol tanpa tutup.',
    3, NULL, '{}'::text[]
  FROM p
  RETURNING id
),
argumen3_bukti AS (
  INSERT INTO argumen_bukti (argumen_id, bukti_id, urutan)
  SELECT a.id, b.id, x.urutan FROM argumen3 a
  CROSS JOIN k
  CROSS JOIN unnest(ARRAY[1, 3]::int[]) WITH ORDINALITY AS x(nomor, urutan)
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = x.nomor
),
argumen4 AS (
  INSERT INTO argumen (pemeriksaan_id, kode, pihak, isi, urutan, status_uji, syarat_kurang)
  SELECT p.id, 'P2', 'penguji',
    'Celah: Label yang sama hanya menunjukkan kardusnya, bukan bahwa B1 difoto sebelum isi kardus disentuh. Foto tidak memuat waktu pembukaan.
Penilaian: Kecocokan label B1 dan resi B3 menguatkan hubungan kardus dengan pesanan, tetapi tanpa foto atau video saat kardus pertama dibuka, argumen ini hanya pelengkap.',
    4, 'lemah', '{}'::text[]
  FROM p
  RETURNING id
),
argumen4_bukti AS (
  INSERT INTO argumen_bukti (argumen_id, bukti_id, urutan)
  SELECT a.id, b.id, x.urutan FROM argumen4 a
  CROSS JOIN k
  CROSS JOIN unnest(ARRAY[1, 3]::int[]) WITH ORDINALITY AS x(nomor, urutan)
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = x.nomor
)
INSERT INTO log_aktivitas (kasus_id, sesi_id, pemeriksaan_id, pelaku, aksi, dibuat_pada)
SELECT k.id, NULL, p.id, 'agen', v.aksi, now() + v.detik * interval '1 second'
FROM k, p, (VALUES
  (40, 'Pemeriksaan foto dan syarat selesai. Kekuatan dari Koordinator: Kuat.'),
  (49, 'Pembela menyusun 2 argumen.'),
  (61, 'Penguji menguji argumen. Kekuatan akhir: Kuat.')
) AS v(detik, aksi);

-- sim-0587: Sepatu kembali dalam kondisi terpakai (simulasi, kekuatan akhir Perlu bukti)
WITH k AS (
  SELECT id FROM kasus
  WHERE slug = 'sim-0587' AND contoh = true
    AND NOT EXISTS (
      SELECT 1 FROM pemeriksaan x
      WHERE x.kasus_id = kasus.id AND x.sumber = 'simulasi' AND x.status_argumen = 'selesai'
    )
),
klaim AS (
  UPDATE kasus SET klaim_seller = 'Sol sepatu kotor dan ujungnya terlipat saat paket retur dibuka'
  WHERE id IN (SELECT id FROM k) AND klaim_seller IS NULL
  RETURNING id
),
p AS (
  INSERT INTO pemeriksaan (kasus_id, sesi_id, sumber, status, kekuatan, kekuatan_koordinator, alasan, bukti_kurang,
    arah_temuan, status_argumen, catatan_pembela, risiko_penguji, dibuat_pada, dimulai_pada, diperbarui_pada, selesai_pada)
  SELECT id, NULL, 'simulasi', 'selesai', 'perlu_bukti', 'perlu_bukti',
    'Arah temuan mendukung banding: ada perbedaan kondisi antara foto awal dan foto retur. Sol di foto packing B5 bersih, sedangkan di B4 ada noda tanah dan lipatan di ujung depan. Foto kemasan B1 buram, sehingga label resi pada kemasan tidak terbaca. Status syarat: Foto kemasan saat diterima: Tidak jelas (B1); Foto jumlah barang: Terpenuhi (B2); Foto resi paket retur: Terpenuhi (B3).',
    ARRAY['Foto kemasan saat diterima (Tidak jelas)']::text[],
    'mendukung', 'selesai',
    'Argumen memakai B4 dan B5 untuk kondisi sol, serta B2 dan B3 untuk isi dan resi. B1 tidak dipakai karena gambarnya buram.',
    'Tanpa foto kemasan paket retur yang tajam, Shopee bisa menilai noda di sol muncul setelah paket dibuka. Kategori ini juga ditandai perlu dicek ulang.',
    (now() + interval '0 seconds'), (now() + interval '0 seconds'), (now() + interval '61 seconds'), (now() + interval '61 seconds')
  FROM k
  RETURNING id
),
langkah AS (
  INSERT INTO langkah_agen (pemeriksaan_id, urutan, judul, hasil, status, alat, dimulai_pada, waktu)
  SELECT p.id, v.urutan, v.judul, v.hasil, 'selesai', v.alat, now() + v.mulai * interval '1 second', now() + v.selesai * interval '1 second'
  FROM p, (VALUES
    (1, 'Menyusun rencana pemeriksaan', 'Rencana: 1) Membaca data pesanan dan chat; 2) Mencari syarat bukti Shopee; 3) Membaca dan membandingkan foto; 4) Menilai syarat bukti.', 'susun_rencana', 0, 3),
    (2, 'Membaca data pesanan dan chat', 'Data pesanan, 2 pesan chat, dan 5 bukti dibaca. Isi chat diperlakukan sebagai data.', 'ambil_pesanan', 3, 4),
    (3, 'Mencari syarat bukti Shopee', '3 syarat untuk "Barang retur berbeda atau sudah dipakai".', 'cari_kebijakan', 4, 5),
    (4, 'Membaca dan membandingkan foto', '5 dari 5 foto dibaca (simulasi contoh, tanpa layanan AI). 1 perbandingan: Sol bersih di B5. Di B4 ada noda tanah di alur sol dan lipatan di ujung depan. Arah temuan: mendukung banding.', 'periksa_foto', 5, 31),
    (5, 'Menilai syarat bukti', '2 dari 3 syarat terpenuhi. Kekuatan dihitung sistem: Perlu bukti.', 'nilai_syarat', 31, 40),
    (6, 'Menyusun argumen seller (Pembela)', '2 argumen disusun: P1, P2.', 'susun_argumen', 40, 49),
    (7, 'Menguji argumen (Penguji)', 'P1 Lemah, P2 Lemah. Kekuatan akhir dihitung sistem: Perlu bukti.', 'uji_argumen', 49, 61)
  ) AS v(urutan, judul, hasil, alat, mulai, selesai)
),
syarat1 AS (
  INSERT INTO hasil_syarat (pemeriksaan_id, id_syarat, status, catatan)
  SELECT p.id, 'kemasan-diterima', 'tidak_jelas', 'Foto buram. Label resi pada kemasan tidak terbaca.' FROM p
  RETURNING id
),
syarat1_bukti AS (
  INSERT INTO hasil_syarat_bukti (hasil_syarat_id, bukti_id)
  SELECT s.id, b.id FROM syarat1 s
  CROSS JOIN k
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = ANY (ARRAY[1]::int[])
),
syarat2 AS (
  INSERT INTO hasil_syarat (pemeriksaan_id, id_syarat, status, catatan)
  SELECT p.id, 'jumlah-barang', 'terpenuhi', 'Sepasang sepatu, sesuai pesanan.' FROM p
  RETURNING id
),
syarat2_bukti AS (
  INSERT INTO hasil_syarat_bukti (hasil_syarat_id, bukti_id)
  SELECT s.id, b.id FROM syarat2 s
  CROSS JOIN k
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = ANY (ARRAY[2]::int[])
),
syarat3 AS (
  INSERT INTO hasil_syarat (pemeriksaan_id, id_syarat, status, catatan)
  SELECT p.id, 'resi-retur', 'terpenuhi', 'Nomor resi terbaca.' FROM p
  RETURNING id
),
syarat3_bukti AS (
  INSERT INTO hasil_syarat_bukti (hasil_syarat_id, bukti_id)
  SELECT s.id, b.id FROM syarat3 s
  CROSS JOIN k
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = ANY (ARRAY[3]::int[])
),
argumen1 AS (
  INSERT INTO argumen (pemeriksaan_id, kode, pihak, isi, urutan, status_uji, syarat_kurang)
  SELECT p.id, 'P1', 'pembela',
    'Di foto packing B5 sol sepatu bersih, sedangkan di foto retur B4 alur sol kiri bernoda tanah dan ujung depannya terlipat.',
    1, NULL, '{}'::text[]
  FROM p
  RETURNING id
),
argumen1_bukti AS (
  INSERT INTO argumen_bukti (argumen_id, bukti_id, urutan)
  SELECT a.id, b.id, x.urutan FROM argumen1 a
  CROSS JOIN k
  CROSS JOIN unnest(ARRAY[5, 4]::int[]) WITH ORDINALITY AS x(nomor, urutan)
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = x.nomor
),
argumen2 AS (
  INSERT INTO argumen (pemeriksaan_id, kode, pihak, isi, urutan, status_uji, syarat_kurang)
  SELECT p.id, 'P1', 'penguji',
    'Celah: B1 buram, jadi tidak terlihat bahwa sepatu di B4 keluar dari kemasan paket retur ini saat pertama dibuka. Noda bisa saja muncul setelah paket dibuka.
Penilaian: Perbedaan sol antara B5 dan B4 terlihat jelas, tetapi tanpa foto kemasan saat diterima yang terbaca, hubungannya dengan paket retur belum terbukti.',
    2, 'lemah', ARRAY['kemasan-diterima']::text[]
  FROM p
  RETURNING id
),
argumen2_bukti AS (
  INSERT INTO argumen_bukti (argumen_id, bukti_id, urutan)
  SELECT a.id, b.id, x.urutan FROM argumen2 a
  CROSS JOIN k
  CROSS JOIN unnest(ARRAY[1, 4]::int[]) WITH ORDINALITY AS x(nomor, urutan)
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = x.nomor
),
argumen3 AS (
  INSERT INTO argumen (pemeriksaan_id, kode, pihak, isi, urutan, status_uji, syarat_kurang)
  SELECT p.id, 'P2', 'pembela',
    'Resi paket retur di B3 terbaca, dan isi paket di B2 sepasang sepatu sesuai pesanan.',
    3, NULL, '{}'::text[]
  FROM p
  RETURNING id
),
argumen3_bukti AS (
  INSERT INTO argumen_bukti (argumen_id, bukti_id, urutan)
  SELECT a.id, b.id, x.urutan FROM argumen3 a
  CROSS JOIN k
  CROSS JOIN unnest(ARRAY[3, 2]::int[]) WITH ORDINALITY AS x(nomor, urutan)
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = x.nomor
),
argumen4 AS (
  INSERT INTO argumen (pemeriksaan_id, kode, pihak, isi, urutan, status_uji, syarat_kurang)
  SELECT p.id, 'P2', 'penguji',
    'Celah: Resi di B3 terbaca, tetapi label pada kemasan di B1 tidak. Belum bisa dipastikan sepatu di B2 keluar dari paket dengan resi itu.
Penilaian: Isi dan resi sesuai pesanan, tetapi argumen ini tidak menunjukkan sepatu sudah dipakai, dan kaitannya dengan kemasan B1 belum terlihat.',
    4, 'lemah', ARRAY['kemasan-diterima']::text[]
  FROM p
  RETURNING id
),
argumen4_bukti AS (
  INSERT INTO argumen_bukti (argumen_id, bukti_id, urutan)
  SELECT a.id, b.id, x.urutan FROM argumen4 a
  CROSS JOIN k
  CROSS JOIN unnest(ARRAY[1, 3]::int[]) WITH ORDINALITY AS x(nomor, urutan)
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = x.nomor
)
INSERT INTO log_aktivitas (kasus_id, sesi_id, pemeriksaan_id, pelaku, aksi, dibuat_pada)
SELECT k.id, NULL, p.id, 'agen', v.aksi, now() + v.detik * interval '1 second'
FROM k, p, (VALUES
  (40, 'Pemeriksaan foto dan syarat selesai. Kekuatan dari Koordinator: Perlu bukti.'),
  (49, 'Pembela menyusun 2 argumen.'),
  (61, 'Penguji menguji argumen. Kekuatan akhir: Perlu bukti.')
) AS v(detik, aksi);

-- sim-0633: Pembeli menerima satu dari dua mug (simulasi, kekuatan akhir Lemah)
WITH k AS (
  SELECT id FROM kasus
  WHERE slug = 'sim-0633' AND contoh = true
    AND NOT EXISTS (
      SELECT 1 FROM pemeriksaan x
      WHERE x.kasus_id = kasus.id AND x.sumber = 'simulasi' AND x.status_argumen = 'selesai'
    )
),
klaim AS (
  UPDATE kasus SET klaim_seller = 'Dua mug sudah dimasukkan ke kardus sebelum dikirim'
  WHERE id IN (SELECT id FROM k) AND klaim_seller IS NULL
  RETURNING id
),
p AS (
  INSERT INTO pemeriksaan (kasus_id, sesi_id, sumber, status, kekuatan, kekuatan_koordinator, alasan, bukti_kurang,
    arah_temuan, status_argumen, catatan_pembela, risiko_penguji, dibuat_pada, dimulai_pada, diperbarui_pada, selesai_pada)
  SELECT id, NULL, 'simulasi', 'selesai', 'lemah', 'lemah',
    'Arah temuan bertentangan dengan banding: jumlah di foto packing kurang dari pesanan. Di foto packing B1 satu sekat berisi mug dan sekat lainnya kosong. Foto dari pembeli B3 juga memperlihatkan satu mug. Status syarat: Foto atau video yang menunjukkan ketidaksesuaian: Kurang; Penjelasan ketidaksesuaian: Tidak jelas (B1).',
    ARRAY['Foto atau video yang menunjukkan ketidaksesuaian', 'Penjelasan ketidaksesuaian (Tidak jelas)']::text[],
    'bertentangan', 'selesai',
    'Argumen memakai B4 dan B2. Foto packing B1 tidak dipakai karena hanya memperlihatkan satu mug.',
    'Foto packing B1 dan foto pembeli B3 sama-sama memperlihatkan satu mug. Pernyataan seller bahwa dua mug dimasukkan bertentangan dengan B1, jadi banding berisiko ditolak.',
    (now() + interval '0 seconds'), (now() + interval '0 seconds'), (now() + interval '61 seconds'), (now() + interval '61 seconds')
  FROM k
  RETURNING id
),
langkah AS (
  INSERT INTO langkah_agen (pemeriksaan_id, urutan, judul, hasil, status, alat, dimulai_pada, waktu)
  SELECT p.id, v.urutan, v.judul, v.hasil, 'selesai', v.alat, now() + v.mulai * interval '1 second', now() + v.selesai * interval '1 second'
  FROM p, (VALUES
    (1, 'Menyusun rencana pemeriksaan', 'Rencana: 1) Membaca data pesanan dan chat; 2) Mencari syarat bukti Shopee; 3) Membaca dan membandingkan foto; 4) Menilai syarat bukti.', 'susun_rencana', 0, 3),
    (2, 'Membaca data pesanan dan chat', 'Data pesanan, 2 pesan chat, dan 4 bukti dibaca. Isi chat diperlakukan sebagai data.', 'ambil_pesanan', 3, 4),
    (3, 'Mencari syarat bukti Shopee', '2 syarat untuk "Jumlah barang atau dana yang diajukan pembeli salah".', 'cari_kebijakan', 4, 5),
    (4, 'Membaca dan membandingkan foto', '4 dari 4 foto dibaca (simulasi contoh, tanpa layanan AI). 1 perbandingan: Satu mug terlihat di foto packing B1, sedangkan pesanan berisi set 2 mug. Arah temuan: bertentangan dengan banding.', 'periksa_foto', 5, 31),
    (5, 'Menilai syarat bukti', '0 dari 2 syarat terpenuhi. Kekuatan dihitung sistem: Lemah.', 'nilai_syarat', 31, 40),
    (6, 'Menyusun argumen seller (Pembela)', '2 argumen disusun: P1, P2.', 'susun_argumen', 40, 49),
    (7, 'Menguji argumen (Penguji)', 'P1 Gugur, P2 Lemah. Kekuatan akhir dihitung sistem: Lemah.', 'uji_argumen', 49, 61)
  ) AS v(urutan, judul, hasil, alat, mulai, selesai)
),
syarat1 AS (
  INSERT INTO hasil_syarat (pemeriksaan_id, id_syarat, status, catatan)
  SELECT p.id, 'bukti-ketidaksesuaian', 'kurang', 'Belum ada foto atau video yang menunjukkan dua mug masuk ke paket.' FROM p
  RETURNING id
),
syarat2 AS (
  INSERT INTO hasil_syarat (pemeriksaan_id, id_syarat, status, catatan)
  SELECT p.id, 'penjelasan', 'tidak_jelas', 'Klaim seller menyebut dua mug dimasukkan, tetapi B1 hanya memperlihatkan satu mug.' FROM p
  RETURNING id
),
syarat2_bukti AS (
  INSERT INTO hasil_syarat_bukti (hasil_syarat_id, bukti_id)
  SELECT s.id, b.id FROM syarat2 s
  CROSS JOIN k
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = ANY (ARRAY[1]::int[])
),
argumen1 AS (
  INSERT INTO argumen (pemeriksaan_id, kode, pihak, isi, urutan, status_uji, syarat_kurang)
  SELECT p.id, 'P1', 'pembela',
    'Catatan stok di B4 menunjukkan stok mug berkurang dua pada tanggal pengiriman pesanan ini.',
    1, NULL, '{}'::text[]
  FROM p
  RETURNING id
),
argumen1_bukti AS (
  INSERT INTO argumen_bukti (argumen_id, bukti_id, urutan)
  SELECT a.id, b.id, x.urutan FROM argumen1 a
  CROSS JOIN k
  CROSS JOIN unnest(ARRAY[4]::int[]) WITH ORDINALITY AS x(nomor, urutan)
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = x.nomor
),
argumen2 AS (
  INSERT INTO argumen (pemeriksaan_id, kode, pihak, isi, urutan, status_uji, syarat_kurang)
  SELECT p.id, 'P1', 'penguji',
    'Celah: Catatan stok internal tidak memperlihatkan isi kardus. Foto packing B1 justru memperlihatkan satu sekat kosong.
Penilaian: Foto packing B1 yang terbaca bertentangan dengan argumen: hanya satu mug terlihat masuk kardus, sama dengan foto pembeli B3.',
    2, 'gugur', '{}'::text[]
  FROM p
  RETURNING id
),
argumen2_bukti AS (
  INSERT INTO argumen_bukti (argumen_id, bukti_id, urutan)
  SELECT a.id, b.id, x.urutan FROM argumen2 a
  CROSS JOIN k
  CROSS JOIN unnest(ARRAY[1, 3, 4]::int[]) WITH ORDINALITY AS x(nomor, urutan)
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = x.nomor
),
argumen3 AS (
  INSERT INTO argumen (pemeriksaan_id, kode, pihak, isi, urutan, status_uji, syarat_kurang)
  SELECT p.id, 'P2', 'pembela',
    'Berat paket di resi B2 tercatat 1,2 kg.',
    3, NULL, '{}'::text[]
  FROM p
  RETURNING id
),
argumen3_bukti AS (
  INSERT INTO argumen_bukti (argumen_id, bukti_id, urutan)
  SELECT a.id, b.id, x.urutan FROM argumen3 a
  CROSS JOIN k
  CROSS JOIN unnest(ARRAY[2]::int[]) WITH ORDINALITY AS x(nomor, urutan)
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = x.nomor
),
argumen4 AS (
  INSERT INTO argumen (pemeriksaan_id, kode, pihak, isi, urutan, status_uji, syarat_kurang)
  SELECT p.id, 'P2', 'penguji',
    'Celah: Berat di resi B2 mencakup kardus dan kemasannya, jadi tidak menunjukkan berapa mug di dalamnya.
Penilaian: Berat paket bukan foto atau video ketidaksesuaian seperti yang diminta syarat. Argumen ini tidak bertentangan dengan foto, tetapi belum cukup.',
    4, 'lemah', ARRAY['bukti-ketidaksesuaian']::text[]
  FROM p
  RETURNING id
),
argumen4_bukti AS (
  INSERT INTO argumen_bukti (argumen_id, bukti_id, urutan)
  SELECT a.id, b.id, x.urutan FROM argumen4 a
  CROSS JOIN k
  CROSS JOIN unnest(ARRAY[2]::int[]) WITH ORDINALITY AS x(nomor, urutan)
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = x.nomor
)
INSERT INTO log_aktivitas (kasus_id, sesi_id, pemeriksaan_id, pelaku, aksi, dibuat_pada)
SELECT k.id, NULL, p.id, 'agen', v.aksi, now() + v.detik * interval '1 second'
FROM k, p, (VALUES
  (40, 'Pemeriksaan foto dan syarat selesai. Kekuatan dari Koordinator: Lemah.'),
  (49, 'Pembela menyusun 2 argumen.'),
  (61, 'Penguji menguji argumen. Kekuatan akhir: Lemah.')
) AS v(detik, aksi);
