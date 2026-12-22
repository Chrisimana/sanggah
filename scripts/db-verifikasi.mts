/** Verifikasi struktur setelah migrasi. Hanya membaca katalog. */
import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";

config({ path: [".env.local", ".env"], quiet: true });
const sql = neon(process.env.DATABASE_URL_UNPOOLED!);

const tabel = await sql`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY 1`;
const trigger = await sql`SELECT tgname, tgrelid::regclass::text AS tabel FROM pg_trigger WHERE NOT tgisinternal ORDER BY 1`;
const migrasi = await sql`SELECT count(*)::int AS n FROM drizzle.__drizzle_migrations`;
const indeks = await sql`SELECT count(*)::int AS n FROM pg_indexes WHERE schemaname = 'public'`;
const cek = await sql`SELECT count(*)::int AS n FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace WHERE n.nspname = 'public' AND c.contype = 'c'`;
const fk = await sql`SELECT count(*)::int AS n FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace WHERE n.nspname = 'public' AND c.contype = 'f'`;

console.log("Tabel (" + tabel.length + "):", tabel.map((t) => t.table_name).join(", "));
console.log("Trigger:", trigger.map((t) => `${t.tgname} pada ${t.tabel}`).join("; "));
console.log("Migrasi tercatat:", migrasi[0].n, "| indeks:", indeks[0].n, "| CHECK:", cek[0].n, "| FK:", fk[0].n);

const jumlah = await sql`
  SELECT (SELECT count(*) FROM kasus)::int AS kasus, (SELECT count(*) FROM bukti)::int AS bukti,
         (SELECT count(*) FROM pemeriksaan)::int AS pemeriksaan, (SELECT count(*) FROM langkah_agen)::int AS langkah,
         (SELECT count(*) FROM hasil_syarat)::int AS syarat, (SELECT count(*) FROM argumen)::int AS argumen,
         (SELECT count(*) FROM argumen_bukti)::int AS argumen_bukti, (SELECT count(*) FROM log_aktivitas)::int AS log,
         (SELECT count(*) FROM sesi)::int AS sesi, (SELECT count(*) FROM keputusan)::int AS keputusan`;
console.log("Jumlah baris:", JSON.stringify(jumlah[0]));
