ALTER TABLE "kasus" DROP CONSTRAINT "kasus_pemilik_cek";--> statement-breakpoint
ALTER TABLE "kasus" ADD COLUMN "pernyataan_data_pada" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "kasus" ADD CONSTRAINT "kasus_pemilik_cek" CHECK (("kasus"."contoh" AND "kasus"."sesi_id" IS NULL AND "kasus"."kedaluwarsa_pada" IS NULL AND "kasus"."slug" IS NOT NULL)
        OR (NOT "kasus"."contoh" AND "kasus"."sesi_id" IS NOT NULL AND "kasus"."kedaluwarsa_pada" IS NOT NULL
            AND ("kasus"."konfirmasi_simulasi_pada" IS NOT NULL OR "kasus"."pernyataan_data_pada" IS NOT NULL)));