/**
 * Memeriksa apakah database masih kosong sebelum migrasi pertama.
 * Hanya membaca katalog. Tidak mengubah apa pun. Tidak menampilkan kredensial.
 */
import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";

config({ path: [".env.local", ".env"], quiet: true });

const url = process.env.DATABASE_URL_UNPOOLED;
if (!url) {
  console.error("DATABASE_URL_UNPOOLED belum diisi.");
  process.exit(2);
}
const sql = neon(url);

const tabel = await sql`
  SELECT table_schema, table_name FROM information_schema.tables
  WHERE table_schema NOT IN ('pg_catalog', 'information_schema')
    AND table_schema NOT LIKE 'pg_toast%'
  ORDER BY 1, 2`;
const tipe = await sql`
  SELECT n.nspname, t.typname FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace
  WHERE t.typtype = 'e' AND n.nspname NOT IN ('pg_catalog', 'information_schema')`;
const skema = await sql`
  SELECT nspname FROM pg_namespace
  WHERE nspname NOT IN ('pg_catalog', 'information_schema', 'public') AND nspname NOT LIKE 'pg_%'`;
const versi = await sql`SELECT current_setting('server_version') AS v, current_setting('TimeZone') AS tz`;

console.log("Postgres", versi[0].v, "| TimeZone server:", versi[0].tz);
console.log("Jumlah tabel:", tabel.length, tabel.map((t) => `${t.table_schema}.${t.table_name}`).join(", "));
console.log("Jumlah enum:", tipe.length, tipe.map((t) => `${t.nspname}.${t.typname}`).join(", "));
console.log("Skema tambahan:", skema.map((s) => s.nspname).join(", ") || "-");
console.log(tabel.length === 0 && tipe.length === 0 ? "KOSONG" : "TIDAK KOSONG");
