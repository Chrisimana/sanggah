-- Tahap 3: agen Koordinator, pembacaan foto, dan kuota model.
-- Hanya menambah tipe, tabel, kolom, indeks, dan batasan. Tidak menghapus atau mengubah data.
-- pemeriksaan_ai_persetujuan_cek dipasang NOT VALID: 2 baris pemeriksaan AI uji tahap 2 tanpa persetujuan tidak diperiksa ulang.
CREATE TYPE "public"."arah_temuan" AS ENUM('mendukung', 'bertentangan', 'belum_pasti');--> statement-breakpoint
CREATE TYPE "public"."hasil_banding" AS ENUM('sama', 'berbeda', 'tidak_pasti');--> statement-breakpoint
CREATE TYPE "public"."jenis_banding" AS ENUM('kelengkapan', 'jumlah', 'kondisi');--> statement-breakpoint
CREATE TYPE "public"."kualitas_foto" AS ENUM('jelas', 'kurang_jelas', 'tidak_terbaca');--> statement-breakpoint
CREATE TYPE "public"."peran_panggilan" AS ENUM('agen', 'foto');--> statement-breakpoint
CREATE TABLE "kuota_pemeriksaan_global" (
	"tanggal" date PRIMARY KEY NOT NULL,
	"jumlah" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "kuota_pemeriksaan_global_cek" CHECK ("kuota_pemeriksaan_global"."jumlah" >= 0)
);
--> statement-breakpoint
CREATE TABLE "kuota_pemeriksaan_sesi" (
	"sesi_id" uuid NOT NULL,
	"tanggal" date NOT NULL,
	"jumlah" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "kuota_pemeriksaan_sesi_pk" PRIMARY KEY("sesi_id","tanggal"),
	CONSTRAINT "kuota_pemeriksaan_sesi_cek" CHECK ("kuota_pemeriksaan_sesi"."jumlah" >= 0)
);
--> statement-breakpoint
CREATE TABLE "panggilan_model" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "panggilan_model_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"pemeriksaan_id" uuid NOT NULL,
	"urutan" integer NOT NULL,
	"peran" "peran_panggilan" NOT NULL,
	"model" text NOT NULL,
	"model_dipakai" text,
	"galat" text,
	"lama_ms" integer NOT NULL,
	"token_masuk" integer DEFAULT 0 NOT NULL,
	"token_keluar" integer DEFAULT 0 NOT NULL,
	"token_pikir" integer DEFAULT 0 NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "panggilan_model_pemeriksaan_urutan_uq" UNIQUE("pemeriksaan_id","urutan"),
	CONSTRAINT "panggilan_model_urutan_cek" CHECK ("panggilan_model"."urutan" BETWEEN 1 AND 12),
	CONSTRAINT "panggilan_model_angka_cek" CHECK ("panggilan_model"."lama_ms" >= 0 AND "panggilan_model"."token_masuk" >= 0 AND "panggilan_model"."token_keluar" >= 0 AND "panggilan_model"."token_pikir" >= 0)
);
--> statement-breakpoint
CREATE TABLE "pemakaian_model_harian" (
	"model" text NOT NULL,
	"tanggal" date NOT NULL,
	"jumlah_permintaan" integer DEFAULT 0 NOT NULL,
	"diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pemakaian_model_harian_pk" PRIMARY KEY("model","tanggal"),
	CONSTRAINT "pemakaian_model_harian_cek" CHECK ("pemakaian_model_harian"."jumlah_permintaan" >= 0)
);
--> statement-breakpoint
CREATE TABLE "pembatas_model_menit" (
	"model" text PRIMARY KEY NOT NULL,
	"jendela_mulai" timestamp with time zone NOT NULL,
	"jumlah" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "pembatas_model_menit_cek" CHECK ("pembatas_model_menit"."jumlah" >= 0)
);
--> statement-breakpoint
CREATE TABLE "perbandingan_foto" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pemeriksaan_id" uuid NOT NULL,
	"urutan" integer NOT NULL,
	"jenis" "jenis_banding" NOT NULL,
	"hal" text NOT NULL,
	"hasil" "hasil_banding" NOT NULL,
	"bukti_awal_id" uuid,
	"bukti_retur_id" uuid,
	"keterangan" text NOT NULL,
	CONSTRAINT "perbandingan_foto_pemeriksaan_urutan_uq" UNIQUE("pemeriksaan_id","urutan"),
	CONSTRAINT "perbandingan_foto_bukti_cek" CHECK ("perbandingan_foto"."bukti_awal_id" IS NOT NULL OR "perbandingan_foto"."bukti_retur_id" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "temuan_foto" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pemeriksaan_id" uuid NOT NULL,
	"bukti_id" uuid NOT NULL,
	"kualitas" "kualitas_foto" NOT NULL,
	"terlihat" text NOT NULL,
	"tidak_pasti" text NOT NULL,
	CONSTRAINT "temuan_foto_pemeriksaan_bukti_uq" UNIQUE("pemeriksaan_id","bukti_id")
);
--> statement-breakpoint
ALTER TABLE "langkah_agen" ADD COLUMN "alat" text;--> statement-breakpoint
ALTER TABLE "langkah_agen" ADD COLUMN "dimulai_pada" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD COLUMN "model_foto" text;--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD COLUMN "arah_temuan" "arah_temuan";--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD COLUMN "pengamatan_foto" jsonb;--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD COLUMN "persetujuan_ai_pada" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD COLUMN "jumlah_panggilan" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD COLUMN "revisi_rencana" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD COLUMN "dimulai_pada" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD COLUMN "diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "kuota_pemeriksaan_sesi" ADD CONSTRAINT "kuota_pemeriksaan_sesi_sesi_id_sesi_id_fk" FOREIGN KEY ("sesi_id") REFERENCES "public"."sesi"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "panggilan_model" ADD CONSTRAINT "panggilan_model_pemeriksaan_id_pemeriksaan_id_fk" FOREIGN KEY ("pemeriksaan_id") REFERENCES "public"."pemeriksaan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "perbandingan_foto" ADD CONSTRAINT "perbandingan_foto_pemeriksaan_id_pemeriksaan_id_fk" FOREIGN KEY ("pemeriksaan_id") REFERENCES "public"."pemeriksaan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "perbandingan_foto" ADD CONSTRAINT "perbandingan_foto_bukti_awal_id_bukti_id_fk" FOREIGN KEY ("bukti_awal_id") REFERENCES "public"."bukti"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "perbandingan_foto" ADD CONSTRAINT "perbandingan_foto_bukti_retur_id_bukti_id_fk" FOREIGN KEY ("bukti_retur_id") REFERENCES "public"."bukti"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "temuan_foto" ADD CONSTRAINT "temuan_foto_pemeriksaan_id_pemeriksaan_id_fk" FOREIGN KEY ("pemeriksaan_id") REFERENCES "public"."pemeriksaan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "temuan_foto" ADD CONSTRAINT "temuan_foto_bukti_id_bukti_id_fk" FOREIGN KEY ("bukti_id") REFERENCES "public"."bukti"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "perbandingan_foto_bukti_awal_idx" ON "perbandingan_foto" USING btree ("bukti_awal_id");--> statement-breakpoint
CREATE INDEX "perbandingan_foto_bukti_retur_idx" ON "perbandingan_foto" USING btree ("bukti_retur_id");--> statement-breakpoint
CREATE INDEX "temuan_foto_bukti_idx" ON "temuan_foto" USING btree ("bukti_id");--> statement-breakpoint
CREATE INDEX "pemeriksaan_aktif_detak_idx" ON "pemeriksaan" USING btree ("diperbarui_pada") WHERE "pemeriksaan"."status" IN ('menunggu', 'berjalan');--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD CONSTRAINT "pemeriksaan_panggilan_cek" CHECK ("pemeriksaan"."jumlah_panggilan" BETWEEN 0 AND 12);--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD CONSTRAINT "pemeriksaan_revisi_cek" CHECK ("pemeriksaan"."revisi_rencana" BETWEEN 0 AND 1);--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD CONSTRAINT "pemeriksaan_ai_sesi_cek" CHECK ("pemeriksaan"."sumber" <> 'ai' OR "pemeriksaan"."sesi_id" IS NOT NULL);--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD CONSTRAINT "pemeriksaan_ai_persetujuan_cek" CHECK ("pemeriksaan"."sumber" <> 'ai' OR "pemeriksaan"."status" = 'gagal' OR "pemeriksaan"."persetujuan_ai_pada" IS NOT NULL) NOT VALID;--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD CONSTRAINT "pemeriksaan_ai_selesai_cek" CHECK ("pemeriksaan"."sumber" <> 'ai' OR "pemeriksaan"."status" <> 'selesai' OR ("pemeriksaan"."arah_temuan" IS NOT NULL AND "pemeriksaan"."model_foto" IS NOT NULL));