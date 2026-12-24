import "server-only";
import { sql } from "drizzle-orm";
import { ambilDb } from "@/db/klien";
import { catatPembersihanDengan, JEDA_LOG_TOLAK_MENIT, type CatatanPembersihan, type TulisLogPembersihan } from "@/lib/jadwal-bersih";

/** Tulis ke tabel log_pembersihan (migrasi 0006, hanya bisa ditambah). */
const tulisDb: TulisLogPembersihan = async (v, batasiTolak) => {
  const db = ambilDb();
  if (batasiTolak) {
    // Penolakan kunci bisa dipicu siapa saja: paling banyak sekali per jam per alasan, supaya permintaan tanpa kunci
    // tidak bisa memenuhi tabel yang tidak bisa dihapus. Tipe ditulis eksplisit agar NULL di SELECT tidak dibaca sebagai text.
    await db.execute(sql`
      INSERT INTO log_pembersihan (sumber, jadwal, kasus, objek_foto, kode_galat)
      SELECT ${v.sumber}::text, ${v.jadwal}::text, ${v.kasus}::integer, ${v.objekFoto}::integer, ${v.kodeGalat}::text
      WHERE NOT EXISTS (
        SELECT 1 FROM log_pembersihan
        WHERE kode_galat = ${v.kodeGalat}::text
          AND dijalankan_pada > now() - make_interval(mins => ${JEDA_LOG_TOLAK_MENIT}::integer)
      )`);
    return;
  }
  await db.execute(sql`
    INSERT INTO log_pembersihan (sumber, jadwal, kasus, objek_foto, kode_galat)
    VALUES (${v.sumber}, ${v.jadwal}, ${v.kasus}, ${v.objekFoto}, ${v.kodeGalat})`);
};

/** Catat satu putaran pembersihan ke log server dan tabel log_pembersihan. Tidak pernah melempar galat. */
export function catatPembersihan(o: CatatanPembersihan): Promise<boolean> {
  return catatPembersihanDengan(o, tulisDb);
}
