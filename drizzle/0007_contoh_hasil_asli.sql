CREATE TYPE "public"."jenis_contoh" AS ENUM('simulasi', 'asli');--> statement-breakpoint
ALTER TABLE "kasus" ADD COLUMN "jenis_contoh" "jenis_contoh";--> statement-breakpoint
ALTER TABLE "kasus" ADD COLUMN "disalin_dari" uuid;--> statement-breakpoint
ALTER TABLE "kasus" ADD CONSTRAINT "kasus_disalin_dari_kasus_id_fk" FOREIGN KEY ("disalin_dari") REFERENCES "public"."kasus"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
UPDATE "kasus" SET "jenis_contoh" = 'simulasi' WHERE "contoh";--> statement-breakpoint
ALTER TABLE "kasus" ADD CONSTRAINT "kasus_jenis_contoh_cek" CHECK ("kasus"."contoh" = ("kasus"."jenis_contoh" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "kasus" ADD CONSTRAINT "kasus_disalin_dari_cek" CHECK ("kasus"."disalin_dari" IS NULL OR NOT "kasus"."contoh");--> statement-breakpoint
ALTER TABLE "bukti" ADD COLUMN "berkas_statis" text;--> statement-breakpoint
ALTER TABLE "bukti" DROP CONSTRAINT "bukti_sah_cek";--> statement-breakpoint
ALTER TABLE "bukti" ADD CONSTRAINT "bukti_sah_cek" CHECK (("bukti"."status" = 'sah') = ("bukti"."nomor" IS NOT NULL)
        AND ("bukti"."status" <> 'sah' OR "bukti"."kunci_objek" IS NOT NULL OR "bukti"."ilustrasi" IS NOT NULL OR "bukti"."berkas_statis" IS NOT NULL));--> statement-breakpoint
ALTER TABLE "bukti" ADD CONSTRAINT "bukti_berkas_statis_cek" CHECK ("bukti"."berkas_statis" IS NULL
        OR ("bukti"."berkas_statis" ~ '^/kasus-asli/[a-z0-9-]{1,40}\.webp$' AND "bukti"."kunci_objek" IS NULL AND "bukti"."kunci_sementara" IS NULL));--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD COLUMN "hasil_contoh_asli" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "pemeriksaan" DROP CONSTRAINT "pemeriksaan_ai_sesi_cek";--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD CONSTRAINT "pemeriksaan_ai_sesi_cek" CHECK ("pemeriksaan"."sumber" <> 'ai' OR "pemeriksaan"."sesi_id" IS NOT NULL OR "pemeriksaan"."hasil_contoh_asli");--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD CONSTRAINT "pemeriksaan_contoh_asli_cek" CHECK (NOT "pemeriksaan"."hasil_contoh_asli"
        OR ("pemeriksaan"."sumber" = 'ai' AND "pemeriksaan"."sesi_id" IS NULL AND "pemeriksaan"."status" = 'selesai' AND "pemeriksaan"."status_argumen" = 'selesai'));
