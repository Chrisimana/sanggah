-- Tahap 4: Pembela dan Penguji, klaim seller, nomor B yang tidak dipakai ulang.
-- Hanya menambah tipe, kolom, dan CHECK, ditambah dua UPDATE pengisian awal di akhir.
-- Tidak ada DROP, DELETE, atau TRUNCATE. Pemicu "hanya tambah" dari 0001 tidak disentuh.
CREATE TYPE "public"."status_argumen" AS ENUM('belum', 'berjalan', 'selesai', 'gagal');--> statement-breakpoint
CREATE TYPE "public"."status_uji" AS ENUM('bertahan', 'lemah', 'gugur');--> statement-breakpoint
ALTER TABLE "argumen" ADD COLUMN "status_uji" "status_uji";--> statement-breakpoint
ALTER TABLE "argumen" ADD COLUMN "syarat_kurang" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "kasus" ADD COLUMN "klaim_seller" text;--> statement-breakpoint
ALTER TABLE "kasus" ADD COLUMN "nomor_bukti_terakhir" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD COLUMN "kekuatan_koordinator" "kekuatan";--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD COLUMN "status_argumen" "status_argumen" DEFAULT 'belum' NOT NULL;--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD COLUMN "kode_galat_argumen" text;--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD COLUMN "catatan_pembela" text;--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD COLUMN "risiko_penguji" text;--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD COLUMN "jumlah_ulangan" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD COLUMN "lanjutan" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "argumen" ADD CONSTRAINT "argumen_status_uji_cek" CHECK ("argumen"."status_uji" IS NULL OR "argumen"."pihak" = 'penguji');--> statement-breakpoint
ALTER TABLE "argumen" ADD CONSTRAINT "argumen_syarat_kurang_cek" CHECK ("argumen"."pihak" = 'penguji' OR cardinality("argumen"."syarat_kurang") = 0);--> statement-breakpoint
ALTER TABLE "kasus" ADD CONSTRAINT "kasus_klaim_seller_cek" CHECK ("kasus"."klaim_seller" IS NULL OR char_length("kasus"."klaim_seller") BETWEEN 1 AND 200);--> statement-breakpoint
ALTER TABLE "kasus" ADD CONSTRAINT "kasus_nomor_bukti_terakhir_cek" CHECK ("kasus"."nomor_bukti_terakhir" >= 0);--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD CONSTRAINT "pemeriksaan_argumen_gagal_cek" CHECK ("pemeriksaan"."status_argumen" <> 'gagal' OR "pemeriksaan"."kode_galat_argumen" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD CONSTRAINT "pemeriksaan_ulangan_cek" CHECK ("pemeriksaan"."jumlah_ulangan" BETWEEN 0 AND 4);--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD CONSTRAINT "pemeriksaan_lanjutan_cek" CHECK ("pemeriksaan"."lanjutan" BETWEEN 0 AND 1);--> statement-breakpoint
-- Pengisian awal (disetujui pemilik proyek): nomor B terbesar yang sudah pernah diberikan.
UPDATE "kasus" k SET "nomor_bukti_terakhir" = COALESCE((SELECT max(b."nomor") FROM "bukti" b WHERE b."kasus_id" = k."id"), 0);--> statement-breakpoint
-- Pengisian awal (disetujui pemilik proyek): kekuatan Koordinator untuk hasil AI yang sudah selesai.
UPDATE "pemeriksaan" SET "kekuatan_koordinator" = "kekuatan" WHERE "sumber" = 'ai' AND "status" = 'selesai';
