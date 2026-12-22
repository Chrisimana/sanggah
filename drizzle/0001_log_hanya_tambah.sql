-- Log aktivitas dan keputusan hanya bisa ditambah. UPDATE selalu ditolak.
-- DELETE tetap diizinkan agar ON DELETE CASCADE dan fungsi pembersihan kedaluwarsa bekerja;
-- aplikasi tidak menyediakan jalur hapus untuk pengguna.
CREATE OR REPLACE FUNCTION tolak_ubah_baris() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Tabel % hanya bisa ditambah, tidak bisa diubah', TG_TABLE_NAME
    USING ERRCODE = 'insufficient_privilege';
END;
$$;
--> statement-breakpoint
CREATE TRIGGER log_aktivitas_tolak_update
  BEFORE UPDATE ON "log_aktivitas"
  FOR EACH ROW EXECUTE FUNCTION tolak_ubah_baris();
--> statement-breakpoint
CREATE TRIGGER keputusan_tolak_update
  BEFORE UPDATE ON "keputusan"
  FOR EACH ROW EXECUTE FUNCTION tolak_ubah_baris();
