/**
 * Uji migrasi 0007 di dalam SATU transaksi yang selalu di-ROLLBACK. Tidak ada yang tersimpan.
 *
 * Yang diperiksa:
 * 1. Semua pernyataan 0007 berjalan; CHECK baru divalidasi Postgres terhadap SEMUA baris lama (gagal = galat).
 * 2. Katalog sebelum dan sesudah: hanya bertambah 4 kolom (dengan NOT NULL kolom hasil_contoh_asli, yang di Postgres 18
 *    tercatat sebagai constraint), 1 enum, 1 FK, dan 3 CHECK; hanya bukti_sah_cek dan
 *    pemeriksaan_ai_sesi_cek yang berubah; tidak ada constraint, indeks, pemicu, atau fungsi yang hilang atau berubah;
 *    catatan migrasi drizzle tidak berubah.
 * 3. Pola kode yang sedang online (skema Drizzle versi online, dipilih lewat --skema): membuat sesi dan kasus pengunjung,
 *    mengesahkan foto, memeriksa (pemeriksaan AI selesai, langkah, panggilan, keputusan), membaca daftar kasus, lalu
 *    membersihkan dengan fungsi pembersihan dan hapus kasus yang sama dengan aplikasi (bucket tiruan).
 * 4. Pemicu "hanya tambah" tetap menolak UPDATE pada keputusan dan log.
 *
 * Pakai (hanya baca, aman):
 *   node --env-file=.env.local --conditions=react-server --import tsx scripts/db-uji-migrasi-0007.mts [--sql berkas.sql] [--keluar laporan.md]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { and, eq, gt, or, sql } from "drizzle-orm";
import { buatDb, schema } from "../src/db/klien";
import { bersihkanKasusKedaluwarsa, hapusKasusPengguna } from "../src/db/pembersihan";

const { values } = parseArgs({
  options: {
    sql: { type: "string", default: "drizzle/0007_contoh_hasil_asli.sql" },
    keluar: { type: "string" },
  },
});
const url = process.env.DATABASE_URL_UNPOOLED;
if (!url) throw new Error("DATABASE_URL_UNPOOLED belum diisi.");
if (values.keluar && existsSync(values.keluar)) throw new Error(`${values.keluar} sudah ada; tidak ditimpa.`);
const isiSql = readFileSync(values.sql!, "utf8");
const pernyataan = isiSql.split("--> statement-breakpoint").map((s) => s.trim()).filter(Boolean);

const { db, pool } = buatDb(url);
const laporan: string[] = [];
const catat = (t: string) => {
  laporan.push(t);
  console.log(t);
};
let gagal = 0;
const cek = (ok: boolean, teks: string) => {
  if (!ok) gagal++;
  catat(`${ok ? "LULUS" : "GAGAL"}  ${teks}`);
};

class Batalkan extends Error {}
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const TABEL = ["sesi", "kasus", "pesan_chat", "bukti", "pemeriksaan", "langkah_agen", "hasil_syarat", "hasil_syarat_bukti", "argumen", "argumen_bukti", "temuan_foto", "perbandingan_foto", "panggilan_model", "keputusan", "keputusan_argumen", "log_aktivitas", "log_pembersihan"];

async function katalog(tx: Tx) {
  const baris = async (q: ReturnType<typeof sql>) => (await tx.execute(q)).rows as Record<string, string>[];
  const kolom = await baris(sql`SELECT table_name || '.' || column_name || ' ' || data_type || ' ' || is_nullable || ' ' || coalesce(column_default, '') AS x
    FROM information_schema.columns WHERE table_schema = 'public' ORDER BY 1`);
  const batasan = await baris(sql`SELECT conrelid::regclass::text || '.' || conname AS nama, pg_get_constraintdef(oid) AS def
    FROM pg_constraint WHERE connamespace = 'public'::regnamespace ORDER BY 1`);
  const indeks = await baris(sql`SELECT indexname || ' ' || indexdef AS x FROM pg_indexes WHERE schemaname = 'public' ORDER BY 1`);
  const pemicu = await baris(sql`SELECT tgrelid::regclass::text || '.' || tgname || ' ' || pg_get_triggerdef(oid) AS x
    FROM pg_trigger WHERE NOT tgisinternal ORDER BY 1`);
  const fungsi = await baris(sql`SELECT p.proname || ' ' || md5(pg_get_functiondef(p.oid)) AS x FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace ORDER BY 1`);
  const enumx = await baris(sql`SELECT t.typname || ' ' || string_agg(e.enumlabel, ',' ORDER BY e.enumsortorder) AS x
    FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid WHERE t.typnamespace = 'public'::regnamespace GROUP BY t.typname ORDER BY 1`);
  const migrasi = await baris(sql`SELECT count(*)::text AS n, coalesce(max(created_at)::text, '-') AS akhir FROM drizzle.__drizzle_migrations`);
  const jumlah: Record<string, string> = {};
  for (const t of TABEL) jumlah[t] = String((await baris(sql`SELECT count(*)::text AS n FROM ${sql.identifier(t)}`))[0].n);
  return {
    kolom: kolom.map((r) => r.x),
    batasan: new Map(batasan.map((r) => [r.nama, r.def])),
    indeks: indeks.map((r) => r.x),
    pemicu: pemicu.map((r) => r.x),
    fungsi: fungsi.map((r) => r.x),
    enumx: enumx.map((r) => r.x),
    migrasi: migrasi[0],
    jumlah,
  };
}

const selisih = (a: string[], b: string[]) => ({ tambah: b.filter((x) => !a.includes(x)), hilang: a.filter((x) => !b.includes(x)) });

async function polaOnline(tx: Tx) {
  // Sesi dan kasus pengunjung, seperti buatKasus (aksi-kasus.ts).
  const token = `uji-0007-${crypto.randomUUID()}`;
  const [s] = await tx.insert(schema.sesi).values({ tokenHash: token }).returning();
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${742_001})`);
  const [aktif] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.kasus)
    .where(and(eq(schema.kasus.contoh, false), gt(schema.kasus.kedaluwarsaPada, sql`now()`)));
  const [k] = await tx
    .insert(schema.kasus)
    .values({
      sesiId: s.id,
      contoh: false,
      aturanId: "tidak-lengkap",
      aturanVersi: "2026-08-10",
      nomorPesanan: "UJI-0007",
      judul: "Uji migrasi",
      produk: "Uji migrasi",
      jumlah: 1,
      alasanPembeli: "x",
      tuntutan: "x",
      batasBanding: sql`now() + interval '2 days'`,
      pernyataanDataPada: sql`now()`,
      kedaluwarsaPada: sql`now() + make_interval(hours => 24)`,
    })
    .returning();
  cek(!!k && aktif.n >= 0, "pola online: kasus pengunjung dibuat (jenis_contoh dan disalin_dari tidak diisi, CHECK lolos)");
  // Foto disahkan seperti konfirmasi unggah: kunci objek final dan nomor B.
  const [b] = await tx
    .insert(schema.bukti)
    .values({ kasusId: k.id, nomor: 1, jenis: "packing", status: "sah", kunciObjek: `uji-0007/${k.id}/b1.webp`, tipeKonten: "image/webp", ukuranByte: 10, judul: "Foto packing", disahkanPada: sql`now()` })
    .returning();
  // Foto menunggu unggah (tanpa kunci objek) tetap boleh.
  await tx.insert(schema.bukti).values({ kasusId: k.id, jenis: "barang_retur", status: "menunggu_unggah", kunciSementara: `tmp/uji-0007/${k.id}`, judul: "Foto barang retur" });
  cek(!!b, "pola online: foto sah dengan kunci objek dan foto menunggu unggah (bukti_sah_cek baru lolos)");
  // Pemeriksaan AI milik sesi: mulai, langkah, panggilan model, selesai.
  const [p] = await tx
    .insert(schema.pemeriksaan)
    .values({ kasusId: k.id, sesiId: s.id, sumber: "ai", status: "berjalan", persetujuanAiPada: sql`now()`, dimulaiPada: sql`now()` })
    .returning();
  await tx.insert(schema.langkahAgen).values({ pemeriksaanId: p.id, urutan: 1, judul: "Membaca foto", status: "selesai", hasil: "x", alat: "periksa_foto", dimulaiPada: sql`now()`, waktu: sql`now()` });
  await tx.insert(schema.panggilanModel).values({ pemeriksaanId: p.id, urutan: 1, peran: "foto", model: "m", galat: "400_skema", lamaMs: 1, tokenMasuk: 0, tokenKeluar: 0, tokenPikir: 0 });
  await tx
    .update(schema.pemeriksaan)
    .set({ status: "selesai", kekuatan: "perlu_bukti", kekuatanKoordinator: "perlu_bukti", alasan: "x", arahTemuan: "belum_pasti", modelFoto: "m", model: "m", selesaiPada: sql`now()`, statusArgumen: "selesai", catatanPembela: "x", risikoPenguji: "x" })
    .where(eq(schema.pemeriksaan.id, p.id));
  cek(true, "pola online: pemeriksaan AI milik sesi dimulai, dicatat, dan selesai (pemeriksaan_ai_sesi_cek baru lolos)");
  const [kp] = await tx.insert(schema.keputusan).values({ pemeriksaanId: p.id, sesiId: s.id, aksi: "tolak" }).returning();
  cek(!!kp, "pola online: keputusan seller ditambahkan");
  // Pemeriksaan AI tanpa sesi tetap DITOLAK (hasil_contoh_asli bawaan false).
  await tx.execute(sql`SAVEPOINT tanpa_sesi`);
  let ditolak = false;
  try {
    await tx.execute(sql`INSERT INTO pemeriksaan (kasus_id, sumber, status, persetujuan_ai_pada) VALUES (${k.id}, 'ai', 'berjalan', now())`);
  } catch {
    ditolak = true;
  }
  await tx.execute(sql`ROLLBACK TO SAVEPOINT tanpa_sesi`);
  cek(ditolak, "pemeriksaan AI tanpa sesi dan tanpa tanda contoh asli tetap ditolak");
  // Pembacaan seperti daftarKasusUntuk dan ambilKasusUntuk (select semua kolom skema online).
  const daftar = await tx
    .select()
    .from(schema.kasus)
    .where(or(eq(schema.kasus.contoh, true), and(eq(schema.kasus.sesiId, s.id), gt(schema.kasus.kedaluwarsaPada, sql`now()`))));
  const [kb] = await tx.select().from(schema.bukti).where(eq(schema.bukti.id, b.id));
  const [pb] = await tx.select().from(schema.pemeriksaan).where(eq(schema.pemeriksaan.id, p.id));
  cek(daftar.some((x) => x.id === k.id) && daftar.some((x) => x.contoh) && kb.kunciObjek !== null && pb.status === "selesai", `pola online: daftar kasus (${daftar.length} baris, contoh ikut), foto, dan pemeriksaan terbaca`);
  // Pemicu hanya tambah tetap ada.
  for (const [tabel, kolom] of [["keputusan", "catatan"], ["log_aktivitas", "aksi"]] as const) {
    await tx.execute(sql`SAVEPOINT pemicu`);
    let tolak = false;
    try {
      await tx.execute(sql`UPDATE ${sql.identifier(tabel)} SET ${sql.identifier(kolom)} = ${kolom === "aksi" ? "x" : null} WHERE true`);
    } catch {
      tolak = true;
    }
    await tx.execute(sql`ROLLBACK TO SAVEPOINT pemicu`);
    cek(tolak, `pemicu hanya tambah pada ${tabel} tetap menolak UPDATE`);
  }
  // Hapus kasus oleh pemiliknya (fungsi aplikasi, bucket tiruan), lalu pembersihan kedaluwarsa (fungsi cron).
  const dihapus: string[] = [];
  const s3 = { send: async (c: { input?: { Delete?: { Objects?: { Key?: string }[] } } }) => (dihapus.push(...(c.input?.Delete?.Objects ?? []).map((o) => o.Key ?? "")), { Errors: [] }) };
  const dbTx = { execute: tx.execute.bind(tx), transaction: <T,>(f: (t: Tx) => Promise<T>) => tx.transaction(f) };
  const h = await hapusKasusPengguna({ db: dbTx as never, s3: s3 as never, bucket: "uji", kasusId: k.id, sesiId: s.id });
  cek(h === "dihapus" && dihapus.includes(`uji-0007/${k.id}/b1.webp`), "pola online: hapus kasus oleh pemiliknya (foto dulu lalu baris, turunan ikut terhapus)");
  // Kasus kedaluwarsa baru, lalu fungsi pembersihan cron.
  const [k2] = await tx
    .insert(schema.kasus)
    .values({ sesiId: s.id, contoh: false, aturanId: "tidak-lengkap", aturanVersi: "2026-08-10", nomorPesanan: "UJI-0007-2", judul: "x", produk: "x", alasanPembeli: "x", tuntutan: "x", batasBanding: sql`now()`, pernyataanDataPada: sql`now()`, kedaluwarsaPada: sql`now() - interval '1 minute'` })
    .returning();
  const sebelumContoh = await tx.select({ n: sql<number>`count(*)::int` }).from(schema.kasus).where(eq(schema.kasus.contoh, true));
  const hb = await bersihkanKasusKedaluwarsa({ db: dbTx as never, s3: s3 as never, bucket: "uji", batas: { batch: 200, putaran: 1 } });
  const [sisa] = await tx.select({ n: sql<number>`count(*)::int` }).from(schema.kasus).where(eq(schema.kasus.id, k2.id));
  const sesudahContoh = await tx.select({ n: sql<number>`count(*)::int` }).from(schema.kasus).where(eq(schema.kasus.contoh, true));
  cek(hb.kasus >= 1 && sisa.n === 0 && sebelumContoh[0].n === sesudahContoh[0].n, `pola online: pembersihan kedaluwarsa menghapus ${hb.kasus} kasus (termasuk kasus uji), kasus contoh tetap ${sesudahContoh[0].n}`);
}

try {
  await db.transaction(async (tx) => {
    const awal = await katalog(tx);
    catat(`Sebelum: ${awal.kolom.length} kolom, ${awal.batasan.size} constraint, ${awal.indeks.length} indeks, ${awal.pemicu.length} pemicu, ${awal.fungsi.length} fungsi, migrasi drizzle ${awal.migrasi.n}.`);
    catat(`Jumlah baris: ${JSON.stringify(awal.jumlah)}`);
    for (const [i, q] of pernyataan.entries()) {
      await tx.execute(sql.raw(q));
      catat(`  pernyataan ${i + 1}/${pernyataan.length} berjalan`);
    }
    cek(true, `semua ${pernyataan.length} pernyataan 0007 berjalan; CHECK baru lolos untuk semua baris lama`);
    const akhir = await katalog(tx);
    const k = selisih(awal.kolom, akhir.kolom);
    cek(
      k.hilang.length === 0 && k.tambah.length === 4 && ["kasus.jenis_contoh", "kasus.disalin_dari", "bukti.berkas_statis", "pemeriksaan.hasil_contoh_asli"].every((n) => k.tambah.some((x) => x.startsWith(`${n} `))),
      `kolom: tambah ${k.tambah.join("; ")}; hilang ${k.hilang.length}`,
    );
    const tambahB = [...akhir.batasan.keys()].filter((n) => !awal.batasan.has(n));
    const hilangB = [...awal.batasan.keys()].filter((n) => !akhir.batasan.has(n));
    const berubahB = [...awal.batasan.keys()].filter((n) => akhir.batasan.has(n) && akhir.batasan.get(n) !== awal.batasan.get(n));
    cek(
      hilangB.length === 0 &&
        JSON.stringify(tambahB.sort()) === JSON.stringify(["bukti.bukti_berkas_statis_cek", "kasus.kasus_disalin_dari_cek", "kasus.kasus_disalin_dari_kasus_id_fk", "kasus.kasus_jenis_contoh_cek", "pemeriksaan.pemeriksaan_contoh_asli_cek", "pemeriksaan.pemeriksaan_hasil_contoh_asli_not_null"]) &&
        JSON.stringify(berubahB.sort()) === JSON.stringify(["bukti.bukti_sah_cek", "pemeriksaan.pemeriksaan_ai_sesi_cek"]),
      `constraint: tambah ${tambahB.join(", ")}; berubah ${berubahB.join(", ")}; hilang ${hilangB.length}`,
    );
    for (const n of berubahB) catat(`  ${n}\n    lama: ${awal.batasan.get(n)}\n    baru: ${akhir.batasan.get(n)}`);
    const ix = selisih(awal.indeks, akhir.indeks);
    cek(ix.tambah.length === 0 && ix.hilang.length === 0, "indeks tidak berubah");
    const tg = selisih(awal.pemicu, akhir.pemicu);
    cek(tg.tambah.length === 0 && tg.hilang.length === 0 && awal.pemicu.length > 0, `pemicu tidak berubah (${akhir.pemicu.length})`);
    const fn = selisih(awal.fungsi, akhir.fungsi);
    cek(fn.tambah.length === 0 && fn.hilang.length === 0, `fungsi tidak berubah (${akhir.fungsi.length})`);
    const en = selisih(awal.enumx, akhir.enumx);
    cek(en.hilang.length === 0 && JSON.stringify(en.tambah) === JSON.stringify(["jenis_contoh simulasi,asli"]), `enum: tambah ${en.tambah.join(", ")}`);
    cek(JSON.stringify(awal.migrasi) === JSON.stringify(akhir.migrasi), `catatan migrasi drizzle tidak berubah (${akhir.migrasi.n} baris)`);
    cek(JSON.stringify(awal.jumlah) === JSON.stringify(akhir.jumlah), "jumlah baris semua tabel tidak berubah");
    const [c] = (await tx.execute(sql`SELECT count(*) FILTER (WHERE contoh)::int AS contoh, count(*) FILTER (WHERE jenis_contoh = 'simulasi')::int AS simulasi,
      count(*) FILTER (WHERE NOT contoh AND jenis_contoh IS NOT NULL)::int AS salah FROM kasus`)).rows as { contoh: number; simulasi: number; salah: number }[];
    cek(c.contoh === c.simulasi && c.salah === 0, `kasus contoh lama ditandai simulasi (${c.simulasi} dari ${c.contoh}); kasus pengunjung tanpa tanda`);
    await polaOnline(tx);
    throw new Batalkan();
  });
} catch (e) {
  if (!(e instanceof Batalkan)) {
    gagal++;
    catat(`GAGAL  galat: ${e instanceof Error ? e.message.slice(0, 500) : String(e)}`);
  }
}
// Bukti ROLLBACK: kolom baru tidak ada di database.
const [sesudah] = (await db.execute(sql`SELECT count(*)::int AS n FROM information_schema.columns
  WHERE table_schema = 'public' AND column_name IN ('jenis_contoh', 'disalin_dari', 'berkas_statis', 'hasil_contoh_asli')`)).rows as { n: number }[];
const [enumAda] = (await db.execute(sql`SELECT count(*)::int AS n FROM pg_type WHERE typname = 'jenis_contoh'`)).rows as { n: number }[];
const [ujiTersisa] = (await db.execute(sql`SELECT count(*)::int AS n FROM kasus WHERE nomor_pesanan LIKE 'UJI-0007%'`)).rows as { n: number }[];
cek(sesudah.n === 0 && enumAda.n === 0 && ujiTersisa.n === 0, `ROLLBACK: kolom baru ${sesudah.n}, enum ${enumAda.n}, kasus uji tersisa ${ujiTersisa.n} di database`);
catat(gagal ? `${gagal} pemeriksaan GAGAL.` : "Semua pemeriksaan lulus.");
if (values.keluar) writeFileSync(values.keluar, `# Uji migrasi 0007 dalam transaksi ROLLBACK\n\nTanggal: ${new Date().toISOString()}. SQL: ${values.sql}\n\n\`\`\`\n${laporan.join("\n")}\n\`\`\`\n`);
await pool.end();
process.exit(gagal ? 1 : 0);
