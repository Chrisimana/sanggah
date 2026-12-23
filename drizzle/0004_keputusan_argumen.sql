-- 0004: argumen yang dipakai saat seller menyetujui, dan kunci kiriman ganda pada keputusan.
-- Tabel baru hanya bisa ditambah: memakai fungsi tolak_ubah_baris() dari 0001 apa adanya.
-- Tanpa DROP, DELETE, atau TRUNCATE. Penghapusan tetap lewat cascade (pembersihan kasus kedaluwarsa).
CREATE TABLE "keputusan_argumen" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"keputusan_id" uuid NOT NULL,
	"argumen_id" uuid,
	"kode" text NOT NULL,
	"urutan" integer NOT NULL,
	"dipakai" boolean NOT NULL,
	"teks_ai" text NOT NULL,
	"teks_seller" text,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "keputusan_argumen_urutan_uq" UNIQUE("keputusan_id","urutan"),
	CONSTRAINT "keputusan_argumen_teks_cek" CHECK ("keputusan_argumen"."teks_seller" IS NULL OR char_length("keputusan_argumen"."teks_seller") BETWEEN 1 AND 400)
);
--> statement-breakpoint
ALTER TABLE "keputusan" ADD COLUMN "kunci_permintaan" uuid;--> statement-breakpoint
ALTER TABLE "keputusan_argumen" ADD CONSTRAINT "keputusan_argumen_keputusan_id_keputusan_id_fk" FOREIGN KEY ("keputusan_id") REFERENCES "public"."keputusan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "keputusan_argumen" ADD CONSTRAINT "keputusan_argumen_argumen_id_argumen_id_fk" FOREIGN KEY ("argumen_id") REFERENCES "public"."argumen"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "keputusan_argumen_keputusan_idx" ON "keputusan_argumen" USING btree ("keputusan_id");--> statement-breakpoint
CREATE UNIQUE INDEX "keputusan_kunci_permintaan_uq" ON "keputusan" USING btree ("sesi_id","kunci_permintaan") WHERE "keputusan"."kunci_permintaan" IS NOT NULL;
--> statement-breakpoint
CREATE TRIGGER keputusan_argumen_tolak_update
  BEFORE UPDATE ON "keputusan_argumen"
  FOR EACH ROW EXECUTE FUNCTION tolak_ubah_baris();
