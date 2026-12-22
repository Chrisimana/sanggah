CREATE TYPE "public"."aksi_keputusan" AS ENUM('setujui', 'ubah', 'tolak', 'batal');--> statement-breakpoint
CREATE TYPE "public"."jenis_bukti" AS ENUM('packing', 'label_resi', 'klaim_pembeli', 'barang_retur', 'lainnya');--> statement-breakpoint
CREATE TYPE "public"."kekuatan" AS ENUM('kuat', 'perlu_bukti', 'lemah');--> statement-breakpoint
CREATE TYPE "public"."kualitas_bukti" AS ENUM('jelas', 'buram');--> statement-breakpoint
CREATE TYPE "public"."pelaku" AS ENUM('agen', 'seller', 'sistem');--> statement-breakpoint
CREATE TYPE "public"."pengirim_chat" AS ENUM('pembeli', 'seller');--> statement-breakpoint
CREATE TYPE "public"."peran_bukti" AS ENUM('syarat', 'pendukung');--> statement-breakpoint
CREATE TYPE "public"."pihak_argumen" AS ENUM('pembela', 'penguji');--> statement-breakpoint
CREATE TYPE "public"."status_bukti" AS ENUM('menunggu_unggah', 'sah', 'ditolak');--> statement-breakpoint
CREATE TYPE "public"."status_langkah" AS ENUM('menunggu', 'berjalan', 'selesai', 'menunggu_seller', 'gagal');--> statement-breakpoint
CREATE TYPE "public"."status_pemeriksaan" AS ENUM('menunggu', 'berjalan', 'selesai', 'gagal');--> statement-breakpoint
CREATE TYPE "public"."status_syarat" AS ENUM('terpenuhi', 'kurang', 'tidak_jelas');--> statement-breakpoint
CREATE TYPE "public"."sumber_bukti" AS ENUM('seller', 'pembeli');--> statement-breakpoint
CREATE TYPE "public"."sumber_pemeriksaan" AS ENUM('simulasi', 'ai');--> statement-breakpoint
CREATE TABLE "argumen" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pemeriksaan_id" uuid NOT NULL,
	"kode" text NOT NULL,
	"pihak" "pihak_argumen" NOT NULL,
	"isi" text NOT NULL,
	"urutan" integer NOT NULL,
	CONSTRAINT "argumen_pemeriksaan_urutan_uq" UNIQUE("pemeriksaan_id","urutan"),
	CONSTRAINT "argumen_pemeriksaan_kode_pihak_uq" UNIQUE("pemeriksaan_id","kode","pihak")
);
--> statement-breakpoint
CREATE TABLE "argumen_bukti" (
	"argumen_id" uuid NOT NULL,
	"bukti_id" uuid NOT NULL,
	"urutan" integer NOT NULL,
	CONSTRAINT "argumen_bukti_pk" PRIMARY KEY("argumen_id","bukti_id")
);
--> statement-breakpoint
CREATE TABLE "bukti" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kasus_id" uuid NOT NULL,
	"nomor" integer,
	"jenis" "jenis_bukti" NOT NULL,
	"status" "status_bukti" DEFAULT 'menunggu_unggah' NOT NULL,
	"kunci_sementara" text,
	"kunci_objek" text,
	"ilustrasi" text,
	"teks_resi" text,
	"tipe_konten" text,
	"ukuran_byte" integer,
	"judul" text NOT NULL,
	"keterangan" text,
	"peran" "peran_bukti",
	"kualitas" "kualitas_bukti",
	"sumber" "sumber_bukti" DEFAULT 'seller' NOT NULL,
	"alasan_tolak" text,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"disahkan_pada" timestamp with time zone,
	CONSTRAINT "bukti_kunci_sementara_unique" UNIQUE("kunci_sementara"),
	CONSTRAINT "bukti_kunci_objek_unique" UNIQUE("kunci_objek"),
	CONSTRAINT "bukti_kasus_nomor_uq" UNIQUE("kasus_id","nomor"),
	CONSTRAINT "bukti_nomor_cek" CHECK ("bukti"."nomor" IS NULL OR "bukti"."nomor" >= 1),
	CONSTRAINT "bukti_sah_cek" CHECK (("bukti"."status" = 'sah') = ("bukti"."nomor" IS NOT NULL)
        AND ("bukti"."status" <> 'sah' OR "bukti"."kunci_objek" IS NOT NULL OR "bukti"."ilustrasi" IS NOT NULL)),
	CONSTRAINT "bukti_ukuran_cek" CHECK ("bukti"."ukuran_byte" IS NULL OR "bukti"."ukuran_byte" > 0)
);
--> statement-breakpoint
CREATE TABLE "hasil_syarat" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pemeriksaan_id" uuid NOT NULL,
	"id_syarat" text NOT NULL,
	"status" "status_syarat" NOT NULL,
	"catatan" text NOT NULL,
	CONSTRAINT "hasil_syarat_pemeriksaan_syarat_uq" UNIQUE("pemeriksaan_id","id_syarat")
);
--> statement-breakpoint
CREATE TABLE "hasil_syarat_bukti" (
	"hasil_syarat_id" uuid NOT NULL,
	"bukti_id" uuid NOT NULL,
	CONSTRAINT "hasil_syarat_bukti_pk" PRIMARY KEY("hasil_syarat_id","bukti_id")
);
--> statement-breakpoint
CREATE TABLE "kasus" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text,
	"sesi_id" uuid,
	"contoh" boolean DEFAULT false NOT NULL,
	"aturan_id" text NOT NULL,
	"aturan_versi" text NOT NULL,
	"nomor_pesanan" text NOT NULL,
	"judul" text NOT NULL,
	"produk" text NOT NULL,
	"varian" text,
	"jumlah" integer DEFAULT 1 NOT NULL,
	"harga" integer,
	"alasan_pembeli" text NOT NULL,
	"tuntutan" text NOT NULL,
	"dikirim_pada" timestamp with time zone,
	"retur_diajukan_pada" timestamp with time zone,
	"paket_retur_diterima_pada" timestamp with time zone,
	"batas_banding" timestamp with time zone NOT NULL,
	"konfirmasi_simulasi_pada" timestamp with time zone,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"kedaluwarsa_pada" timestamp with time zone,
	CONSTRAINT "kasus_slug_unique" UNIQUE("slug"),
	CONSTRAINT "kasus_pemilik_cek" CHECK (("kasus"."contoh" AND "kasus"."sesi_id" IS NULL AND "kasus"."kedaluwarsa_pada" IS NULL AND "kasus"."slug" IS NOT NULL)
        OR (NOT "kasus"."contoh" AND "kasus"."sesi_id" IS NOT NULL AND "kasus"."kedaluwarsa_pada" IS NOT NULL AND "kasus"."konfirmasi_simulasi_pada" IS NOT NULL)),
	CONSTRAINT "kasus_jumlah_cek" CHECK ("kasus"."jumlah" > 0),
	CONSTRAINT "kasus_harga_cek" CHECK ("kasus"."harga" IS NULL OR "kasus"."harga" >= 0)
);
--> statement-breakpoint
CREATE TABLE "keputusan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pemeriksaan_id" uuid NOT NULL,
	"sesi_id" uuid NOT NULL,
	"aksi" "aksi_keputusan" NOT NULL,
	"kekuatan_seller" "kekuatan",
	"catatan" text,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "keputusan_ubah_cek" CHECK (("keputusan"."aksi" = 'ubah') = ("keputusan"."kekuatan_seller" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "langkah_agen" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pemeriksaan_id" uuid NOT NULL,
	"urutan" integer NOT NULL,
	"judul" text NOT NULL,
	"hasil" text,
	"status" "status_langkah" DEFAULT 'menunggu' NOT NULL,
	"waktu" timestamp with time zone,
	CONSTRAINT "langkah_agen_pemeriksaan_urutan_uq" UNIQUE("pemeriksaan_id","urutan"),
	CONSTRAINT "langkah_agen_selesai_cek" CHECK ("langkah_agen"."status" <> 'selesai' OR ("langkah_agen"."hasil" IS NOT NULL AND "langkah_agen"."waktu" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "log_aktivitas" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "log_aktivitas_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"kasus_id" uuid NOT NULL,
	"sesi_id" uuid,
	"pemeriksaan_id" uuid,
	"pelaku" "pelaku" NOT NULL,
	"aksi" text NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pemeriksaan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kasus_id" uuid NOT NULL,
	"sesi_id" uuid,
	"sumber" "sumber_pemeriksaan" NOT NULL,
	"model" text,
	"status" "status_pemeriksaan" DEFAULT 'menunggu' NOT NULL,
	"kekuatan" "kekuatan",
	"alasan" text,
	"bukti_kurang" text[] DEFAULT '{}'::text[] NOT NULL,
	"kode_galat" text,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"selesai_pada" timestamp with time zone,
	CONSTRAINT "pemeriksaan_selesai_cek" CHECK ("pemeriksaan"."status" <> 'selesai' OR ("pemeriksaan"."kekuatan" IS NOT NULL AND "pemeriksaan"."alasan" IS NOT NULL AND "pemeriksaan"."selesai_pada" IS NOT NULL)),
	CONSTRAINT "pemeriksaan_gagal_cek" CHECK ("pemeriksaan"."status" <> 'gagal' OR "pemeriksaan"."kode_galat" IS NOT NULL)
);
--> statement-breakpoint
CREATE TABLE "pesan_chat" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kasus_id" uuid NOT NULL,
	"urutan" integer NOT NULL,
	"dari" "pengirim_chat" NOT NULL,
	"isi" text NOT NULL,
	"dikirim_pada" timestamp with time zone,
	CONSTRAINT "pesan_chat_kasus_urutan_uq" UNIQUE("kasus_id","urutan")
);
--> statement-breakpoint
CREATE TABLE "sesi" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token_hash" text NOT NULL,
	"jumlah_kasus_dibuat" integer DEFAULT 0 NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"terakhir_aktif" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sesi_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "sesi_jumlah_kasus_cek" CHECK ("sesi"."jumlah_kasus_dibuat" >= 0)
);
--> statement-breakpoint
ALTER TABLE "argumen" ADD CONSTRAINT "argumen_pemeriksaan_id_pemeriksaan_id_fk" FOREIGN KEY ("pemeriksaan_id") REFERENCES "public"."pemeriksaan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "argumen_bukti" ADD CONSTRAINT "argumen_bukti_argumen_id_argumen_id_fk" FOREIGN KEY ("argumen_id") REFERENCES "public"."argumen"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "argumen_bukti" ADD CONSTRAINT "argumen_bukti_bukti_id_bukti_id_fk" FOREIGN KEY ("bukti_id") REFERENCES "public"."bukti"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bukti" ADD CONSTRAINT "bukti_kasus_id_kasus_id_fk" FOREIGN KEY ("kasus_id") REFERENCES "public"."kasus"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hasil_syarat" ADD CONSTRAINT "hasil_syarat_pemeriksaan_id_pemeriksaan_id_fk" FOREIGN KEY ("pemeriksaan_id") REFERENCES "public"."pemeriksaan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hasil_syarat_bukti" ADD CONSTRAINT "hasil_syarat_bukti_hasil_syarat_id_hasil_syarat_id_fk" FOREIGN KEY ("hasil_syarat_id") REFERENCES "public"."hasil_syarat"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hasil_syarat_bukti" ADD CONSTRAINT "hasil_syarat_bukti_bukti_id_bukti_id_fk" FOREIGN KEY ("bukti_id") REFERENCES "public"."bukti"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kasus" ADD CONSTRAINT "kasus_sesi_id_sesi_id_fk" FOREIGN KEY ("sesi_id") REFERENCES "public"."sesi"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "keputusan" ADD CONSTRAINT "keputusan_pemeriksaan_id_pemeriksaan_id_fk" FOREIGN KEY ("pemeriksaan_id") REFERENCES "public"."pemeriksaan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "keputusan" ADD CONSTRAINT "keputusan_sesi_id_sesi_id_fk" FOREIGN KEY ("sesi_id") REFERENCES "public"."sesi"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "langkah_agen" ADD CONSTRAINT "langkah_agen_pemeriksaan_id_pemeriksaan_id_fk" FOREIGN KEY ("pemeriksaan_id") REFERENCES "public"."pemeriksaan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "log_aktivitas" ADD CONSTRAINT "log_aktivitas_kasus_id_kasus_id_fk" FOREIGN KEY ("kasus_id") REFERENCES "public"."kasus"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "log_aktivitas" ADD CONSTRAINT "log_aktivitas_sesi_id_sesi_id_fk" FOREIGN KEY ("sesi_id") REFERENCES "public"."sesi"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "log_aktivitas" ADD CONSTRAINT "log_aktivitas_pemeriksaan_id_pemeriksaan_id_fk" FOREIGN KEY ("pemeriksaan_id") REFERENCES "public"."pemeriksaan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD CONSTRAINT "pemeriksaan_kasus_id_kasus_id_fk" FOREIGN KEY ("kasus_id") REFERENCES "public"."kasus"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pemeriksaan" ADD CONSTRAINT "pemeriksaan_sesi_id_sesi_id_fk" FOREIGN KEY ("sesi_id") REFERENCES "public"."sesi"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pesan_chat" ADD CONSTRAINT "pesan_chat_kasus_id_kasus_id_fk" FOREIGN KEY ("kasus_id") REFERENCES "public"."kasus"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "argumen_bukti_bukti_idx" ON "argumen_bukti" USING btree ("bukti_id");--> statement-breakpoint
CREATE INDEX "bukti_kasus_status_idx" ON "bukti" USING btree ("kasus_id","status");--> statement-breakpoint
CREATE INDEX "hasil_syarat_bukti_bukti_idx" ON "hasil_syarat_bukti" USING btree ("bukti_id");--> statement-breakpoint
CREATE INDEX "kasus_sesi_dibuat_idx" ON "kasus" USING btree ("sesi_id","dibuat_pada");--> statement-breakpoint
CREATE INDEX "kasus_kedaluwarsa_idx" ON "kasus" USING btree ("kedaluwarsa_pada") WHERE NOT "kasus"."contoh";--> statement-breakpoint
CREATE INDEX "keputusan_sesi_pemeriksaan_idx" ON "keputusan" USING btree ("sesi_id","pemeriksaan_id","dibuat_pada" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "keputusan_pemeriksaan_idx" ON "keputusan" USING btree ("pemeriksaan_id");--> statement-breakpoint
CREATE INDEX "log_sesi_dibuat_idx" ON "log_aktivitas" USING btree ("sesi_id","dibuat_pada" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "log_kasus_idx" ON "log_aktivitas" USING btree ("kasus_id");--> statement-breakpoint
CREATE INDEX "log_pemeriksaan_idx" ON "log_aktivitas" USING btree ("pemeriksaan_id");--> statement-breakpoint
CREATE INDEX "pemeriksaan_kasus_sesi_idx" ON "pemeriksaan" USING btree ("kasus_id","sesi_id","dibuat_pada" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "pemeriksaan_aktif_uq" ON "pemeriksaan" USING btree ("kasus_id","sesi_id") WHERE "pemeriksaan"."status" IN ('menunggu', 'berjalan');--> statement-breakpoint
CREATE INDEX "sesi_terakhir_aktif_idx" ON "sesi" USING btree ("terakhir_aktif");