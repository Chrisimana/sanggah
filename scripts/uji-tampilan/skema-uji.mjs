// Skema Postgres sementara untuk uji tampilan kasus contoh asli. Data uji TIDAK PERNAH masuk skema public:
// situs online hanya membaca public, jadi data di skema uji tidak pernah terlihat pengunjung. Server dev uji
// diarahkan ke skema ini lewat SANGGAH_DB_SKEMA_UJI (src/db/klien.ts, diabaikan di produksi).
//
// buatSkemaUji: salin struktur semua tabel public (LIKE ... INCLUDING ALL: kolom, bawaan, CHECK, indeks), foreign key,
// dan pemicu (fungsi pemicu tetap di public); salin kasus contoh simulasi beserta hasil bersamanya; lalu jalankan SQL
// data kasus contoh asli (scripts/sql/tahap8b-kasus-contoh-asli.sql) di skema uji.
// hapusSkemaUji: hapus objek bucket milik kasus di skema uji (kunci_objek dan kunci_sementara), lalu DROP SCHEMA.
// Hanya nama `uji_...` yang diterima.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

export const POLA_SKEMA = /^uji_[a-z0-9_]{1,40}$/;

function cekNama(nama) {
  if (!POLA_SKEMA.test(nama)) throw new Error(`Nama skema uji tidak sah: ${nama}`);
  return `"${nama}"`;
}

export function bukaDb(proyek) {
  const req = createRequire(`${proyek}package.json`);
  req("dotenv").config({ path: [`${proyek}.env.local`], quiet: true });
  const url = process.env.DATABASE_URL_UNPOOLED;
  if (!url) throw new Error("DATABASE_URL_UNPOOLED belum diisi.");
  const { Pool } = req("@neondatabase/serverless");
  return new Pool({ connectionString: url, max: 2 });
}

/** Urutan salin baris contoh simulasi (induk dulu). Kolom sama persis karena tabel dibuat dengan LIKE. */
const SALIN_CONTOH = [
  // Hanya kasus contoh simulasi: kasus contoh asli di public (tahap 8B) dibuat lagi oleh SQL data di skema uji.
  ["kasus", "contoh AND jenis_contoh = 'simulasi'"],
  ["pesan_chat", "kasus_id IN (SELECT id FROM {s}.kasus)"],
  ["bukti", "kasus_id IN (SELECT id FROM {s}.kasus)"],
  ["pemeriksaan", "kasus_id IN (SELECT id FROM {s}.kasus) AND sesi_id IS NULL AND lanjutan_dari IS NULL"],
  ["langkah_agen", "pemeriksaan_id IN (SELECT id FROM {s}.pemeriksaan)"],
  ["hasil_syarat", "pemeriksaan_id IN (SELECT id FROM {s}.pemeriksaan)"],
  ["hasil_syarat_bukti", "hasil_syarat_id IN (SELECT id FROM {s}.hasil_syarat)"],
  ["temuan_foto", "pemeriksaan_id IN (SELECT id FROM {s}.pemeriksaan)"],
  ["perbandingan_foto", "pemeriksaan_id IN (SELECT id FROM {s}.pemeriksaan)"],
  ["argumen", "pemeriksaan_id IN (SELECT id FROM {s}.pemeriksaan)"],
  ["argumen_bukti", "argumen_id IN (SELECT id FROM {s}.argumen)"],
  ["panggilan_model", "pemeriksaan_id IN (SELECT id FROM {s}.pemeriksaan)"],
  ["log_aktivitas", "kasus_id IN (SELECT id FROM {s}.kasus) AND sesi_id IS NULL AND (pemeriksaan_id IS NULL OR pemeriksaan_id IN (SELECT id FROM {s}.pemeriksaan))"],
];

export async function buatSkemaUji(pool, nama, berkasSqlData) {
  const s = cekNama(nama);
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query("SET LOCAL search_path TO public");
    await c.query(`CREATE SCHEMA ${s}`);
    const tabel = (
      await c.query("SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1")
    ).rows.map((r) => r.t);
    for (const t of tabel) await c.query(`CREATE TABLE ${s}."${t}" (LIKE public."${t}" INCLUDING ALL)`);
    // Foreign key dan pemicu: definisi dari katalog. Dengan search_path public, nama tabel rujukan tidak diberi
    // awalan, jadi saat dipasang dengan search_path skema uji rujukannya ke tabel skema uji.
    const fk = (
      await c.query(`SELECT conrelid::regclass::text AS t, conname AS n, pg_get_constraintdef(oid) AS d
        FROM pg_constraint WHERE contype = 'f' AND connamespace = 'public'::regnamespace ORDER BY 1, 2`)
    ).rows;
    const pemicu = (
      await c.query(`SELECT c.relname AS t, pg_get_triggerdef(g.oid) AS d FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid
        WHERE NOT g.tgisinternal AND c.relnamespace = 'public'::regnamespace ORDER BY 1`)
    ).rows;
    await c.query(`SET LOCAL search_path TO ${s}, public`);
    for (const f of fk) await c.query(`ALTER TABLE ${s}."${f.t.replace(/^public\./, "").replace(/"/g, "")}" ADD CONSTRAINT "${f.n}" ${f.d}`);
    for (const g of pemicu) {
      const d = g.d.replace(` ON public.${g.t} `, ` ON ${s}."${g.t}" `);
      if (d === g.d) throw new Error(`Definisi pemicu tidak dikenali: ${g.d}`);
      await c.query(d);
    }
    for (const [t, syarat] of SALIN_CONTOH) {
      await c.query(`INSERT INTO ${s}."${t}" OVERRIDING SYSTEM VALUE SELECT * FROM public."${t}" WHERE ${syarat.replaceAll("{s}", s)}`);
    }
    // Kolom identity di skema uji punya urutan sendiri; majukan melewati baris yang disalin.
    const identitas = (
      await c.query("SELECT table_name AS t, column_name AS k FROM information_schema.columns WHERE table_schema = $1 AND is_identity = 'YES'", [nama])
    ).rows;
    for (const { t, k } of identitas) {
      await c.query(`SELECT setval(pg_get_serial_sequence('${s}."${t}"', '${k}'), coalesce((SELECT max("${k}") FROM ${s}."${t}"), 0) + 1, false)`);
    }
    // SQL data kasus contoh asli (tanpa BEGIN/COMMIT-nya sendiri), di skema uji.
    const data = readFileSync(berkasSqlData, "utf8")
      .split("\n")
      .filter((l) => l !== "BEGIN;" && l !== "COMMIT;")
      .join("\n");
    await c.query(data);
    await c.query("COMMIT");
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

/** Kunci objek bucket milik baris di skema uji (salinan "Coba periksa sendiri" dan unggahan uji). */
export async function kunciObjekSkema(pool, nama) {
  const s = cekNama(nama);
  const ada = await pool.query("SELECT 1 FROM information_schema.schemata WHERE schema_name = $1", [nama]);
  if (!ada.rows.length) return [];
  const r = await pool.query(`SELECT kunci_objek AS k FROM ${s}.bukti WHERE kunci_objek IS NOT NULL UNION SELECT kunci_sementara FROM ${s}.bukti WHERE kunci_sementara IS NOT NULL`);
  return r.rows.map((x) => x.k);
}

export async function hapusSkemaUji(pool, nama, hapusObjek) {
  const s = cekNama(nama);
  const kunci = await kunciObjekSkema(pool, nama);
  for (const k of kunci) await hapusObjek(k);
  await pool.query(`DROP SCHEMA IF EXISTS ${s} CASCADE`);
  return kunci.length;
}

export async function daftarSkemaUji(pool) {
  return (await pool.query("SELECT schema_name AS n FROM information_schema.schemata WHERE schema_name LIKE 'uji\\_%' ORDER BY 1")).rows.map((r) => r.n);
}

/** Hapus objek bucket lewat klien S3 proyek (variabel STORAGE_*), hanya kunci bukti/ dan tmp/. */
export function buatPenghapusObjek(proyek) {
  const req = createRequire(`${proyek}package.json`);
  const { S3Client, DeleteObjectCommand, HeadObjectCommand } = req("@aws-sdk/client-s3");
  const s3 = new S3Client({
    endpoint: process.env.STORAGE_ENDPOINT,
    region: process.env.STORAGE_REGION,
    forcePathStyle: true,
    credentials: { accessKeyId: process.env.STORAGE_ACCESS_KEY_ID, secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  const Bucket = process.env.STORAGE_BUCKET;
  if (!Bucket || Bucket === "uploads") throw new Error("Bucket tidak sah.");
  return {
    async hapus(k) {
      if (!/^(bukti|tmp)\//.test(k)) throw new Error(`Kunci objek tidak dikenali: ${k}`);
      await s3.send(new DeleteObjectCommand({ Bucket, Key: k }));
    },
    async ada(k) {
      try {
        await s3.send(new HeadObjectCommand({ Bucket, Key: k }));
        return true;
      } catch (e) {
        if (e?.$metadata?.httpStatusCode === 404 || e?.name === "NotFound") return false;
        throw e;
      }
    },
  };
}
