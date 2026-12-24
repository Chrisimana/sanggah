-- Tahap 7B (disetujui pemilik):
-- 1) log_pembersihan: satu baris per putaran pembersihan, hanya angka dan kode (tanpa data kasus, sesi, atau nomor
--    pesanan). Hanya bisa ditambah: UPDATE, DELETE, dan TRUNCATE ditolak trigger dengan fungsi BARU
--    (tolak_ubah_baris dan trigger lama tidak diubah).
-- 2) pemeriksaan.lanjutan_dari: baris lanjutan pemeriksaan menunjuk pemeriksaan gagal asalnya. Indeks unik = paling
--    banyak satu lanjutan pemeriksaan per pemeriksaan. CHECK lanjutan (0..1, lanjutan uji argumen per baris) tidak
--    dilonggarkan dan tidak diubah. Kolom boleh NULL tanpa default, jadi versi lama yang tidak mengenalnya tetap bisa
--    menambah dan mengubah baris pemeriksaan.
CREATE TABLE "log_pembersihan" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "log_pembersihan_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"dijalankan_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"sumber" text NOT NULL,
	"jadwal" text,
	"kasus" integer,
	"objek_foto" integer,
	"kode_galat" text,
	CONSTRAINT "log_pembersihan_sumber_cek" CHECK ("log_pembersihan"."sumber" IN ('cron', 'manual', 'kasus_baru')),
	CONSTRAINT "log_pembersihan_jadwal_cek" CHECK ("log_pembersihan"."jadwal" IS NULL OR "log_pembersihan"."jadwal" ~ '^[0-9*/,\- ]{1,40}$'),
	CONSTRAINT "log_pembersihan_kode_cek" CHECK ("log_pembersihan"."kode_galat" IS NULL OR "log_pembersihan"."kode_galat" ~ '^[a-z0-9_]{1,60}$'),
	CONSTRAINT "log_pembersihan_angka_cek" CHECK (("log_pembersihan"."kasus" IS NULL OR "log_pembersihan"."kasus" >= 0) AND ("log_pembersihan"."objek_foto" IS NULL OR "log_pembersihan"."objek_foto" >= 0)),
	CONSTRAINT "log_pembersihan_isi_cek" CHECK ("log_pembersihan"."kode_galat" IS NOT NULL OR ("log_pembersihan"."kasus" IS NOT NULL AND "log_pembersihan"."objek_foto" IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD COLUMN "lanjutan_dari" uuid;--> statement-breakpoint
CREATE INDEX "log_pembersihan_waktu_idx" ON "log_pembersihan" USING btree ("dijalankan_pada" DESC NULLS LAST);--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD CONSTRAINT "pemeriksaan_lanjutan_dari_pemeriksaan_id_fk" FOREIGN KEY ("lanjutan_dari") REFERENCES "public"."pemeriksaan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pemeriksaan_lanjutan_dari_uq" ON "pemeriksaan" USING btree ("lanjutan_dari") WHERE "pemeriksaan"."lanjutan_dari" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD CONSTRAINT "pemeriksaan_lanjutan_dari_cek" CHECK ("pemeriksaan"."lanjutan_dari" IS NULL OR "pemeriksaan"."lanjutan_dari" <> "pemeriksaan"."id");--> statement-breakpoint
CREATE FUNCTION tolak_ubah_hapus_log_pembersihan() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Tabel % hanya bisa ditambah, tidak bisa diubah atau dihapus', TG_TABLE_NAME
    USING ERRCODE = 'insufficient_privilege';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER log_pembersihan_tolak_ubah_hapus
  BEFORE UPDATE OR DELETE ON "log_pembersihan"
  FOR EACH ROW EXECUTE FUNCTION tolak_ubah_hapus_log_pembersihan();
--> statement-breakpoint
CREATE TRIGGER log_pembersihan_tolak_truncate
  BEFORE TRUNCATE ON "log_pembersihan"
  FOR EACH STATEMENT EXECUTE FUNCTION tolak_ubah_hapus_log_pembersihan();
