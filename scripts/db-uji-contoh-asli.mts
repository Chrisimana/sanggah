/**
 * Uji SQL data kasus contoh asli (tahap 8B) dan "Coba periksa sendiri dengan foto ini" DI DALAM SATU TRANSAKSI yang
 * selalu di-ROLLBACK. Data tidak pernah di-commit, jadi tidak pernah terlihat oleh pengunjung situs.
 *
 *   node --env-file=.env.local --conditions=react-server --import tsx scripts/db-uji-contoh-asli.mts --keluar <laporan.md>
 *
 * Yang diuji:
 * 1. SQL data berjalan; isi database sama persis dengan sumber (setiap kolom setiap baris, jumlah baris per tabel).
 *    Guard menolak bila dijalankan dua kali. Kasus contoh simulasi tidak berubah.
 * 2. Penyalinan (fungsi aplikasi salinKasusContohDengan) dengan bucket ASLI: kasus pengunjung baru, foto tertulis
 *    dengan isi yang sama, batas banding = sekarang + selisih yang sama, klik kedua membuka salinan yang sama.
 * 3. Gagal di tengah (foto ke-2): tidak ada kasus, foto pertama yang sempat tertulis dihapus dari bucket.
 * 4. Batas 5 kasus per sesi berlaku. Kasus contoh asli tidak bisa dihapus pengunjung dan tidak disentuh pembersihan.
 * 5. Salinan dihapus pemiliknya (fungsi aplikasi, bucket asli): foto dan baris hilang.
 * 6. SQL mundur menghapus hanya ketiga kasus asli beserta turunannya; kasus contoh simulasi tetap.
 * Setelah ROLLBACK: tidak ada kasus asli di database, dan semua objek yang ditulis uji sudah tidak ada di bucket.
 */
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { eq, sql } from "drizzle-orm";
import { buatDb, schema, type Db } from "../src/db/klien";
import { bersihkanKasusKedaluwarsa, hapusKasusPengguna } from "../src/db/pembersihan";
import { KASUS_ASLI } from "../src/data/kasus-asli";
import { bacaBerkasStatis, salinKasusContohDengan, type PortSalin } from "../src/lib/server/salin-contoh";
import { ambilStorage, bacaObjek, hapusObjek, infoObjek, simpanObjek } from "../src/lib/server/storage";
import { BERKAS_SQL_ISI, BERKAS_SQL_MUNDUR, bandingkanDenganSumber, susunSemua, type PelaksanaMentah } from "./db-contoh-asli.mjs";

const { values } = parseArgs({ options: { keluar: { type: "string" } } });
if (values.keluar && existsSync(values.keluar)) throw new Error(`${values.keluar} sudah ada; tidak ditimpa.`);
const url = process.env.DATABASE_URL_UNPOOLED;
if (!url) throw new Error("DATABASE_URL_UNPOOLED belum diisi.");

const baris: string[] = [];
let gagal = 0;
const catat = (t: string) => (baris.push(t), console.log(t));
const cek = (ok: boolean, t: string) => {
  if (!ok) gagal++;
  catat(`${ok ? "LULUS" : "GAGAL"}  ${t}`);
};
class Batalkan extends Error {}

const SLUG = KASUS_ASLI.map((k) => k.slug);
const isiTanpaTransaksi = (berkas: string) =>
  readFileSync(berkas, "utf8")
    .split("\n")
    .filter((l) => l !== "BEGIN;" && l !== "COMMIT;")
    .join("\n");
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

const { db, pool } = buatDb(url);
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
const ditulisUji: string[] = [];

/** Port penyalinan dengan bucket asli; setiap kunci yang ditulis dicatat agar bisa dipastikan terhapus di akhir. */
function portAsli(tx: Tx, gagalPadaFotoKe?: number): PortSalin {
  let dibaca = 0;
  return {
    db: tx as unknown as Db,
    async bacaBerkas(b) {
      dibaca++;
      if (gagalPadaFotoKe && dibaca === gagalPadaFotoKe) throw new Error("gagal buatan: baca foto");
      return bacaBerkasStatis(b);
    },
    async simpanObjek(k, isi, tipe) {
      ditulisUji.push(k);
      await simpanObjek(k, isi, tipe);
    },
    hapusObjek,
  };
}

const n = async (tx: Tx, q: ReturnType<typeof sql>) => Number((await tx.execute(q)).rows[0].n);

async function jalankan(tx: Tx) {
  const sumber = susunSemua();
  const [awalPublik] = (await tx.execute(sql`SELECT count(*)::int AS n FROM kasus WHERE slug IN ${sql.raw(`(${SLUG.map((s) => `'${s}'`).join(", ")})`)}`)).rows;
  cek(Number(awalPublik.n) === 0, `sebelum uji: tidak ada kasus asli di database (${awalPublik.n})`);
  const simulasiAwal = (await tx.execute(sql`SELECT id::text, jenis_contoh::text AS j FROM kasus WHERE contoh ORDER BY id`)).rows;

  // 1. SQL data.
  await tx.execute(sql.raw(isiTanpaTransaksi(BERKAS_SQL_ISI)));
  const beda = await bandingkanDenganSumber(tx as unknown as PelaksanaMentah, sumber);
  cek(beda.length === 0, `SQL data berjalan; isi sama dengan sumber (${sumber.reduce((a, k) => a + k.baris.length, 0)} baris)${beda.length ? `: ${beda.slice(0, 5).join("; ")}` : ""}`);
  await tx.execute(sql`SAVEPOINT ulang`);
  let ditolak = false;
  try {
    await tx.execute(sql.raw(isiTanpaTransaksi(BERKAS_SQL_ISI)));
  } catch (e) {
    ditolak = String((e as Error).message).includes("sudah ada") || String((e as { cause?: Error }).cause?.message).includes("sudah ada");
  }
  await tx.execute(sql`ROLLBACK TO SAVEPOINT ulang`);
  cek(ditolak, "SQL data menolak dijalankan kedua kali (guard slug)");
  const asli = (await tx.execute(sql`SELECT k.id::text, k.slug, k.jenis_contoh::text AS j, p.sesi_id, p.hasil_contoh_asli AS h, p.status::text AS s, p.status_argumen::text AS sa
    FROM kasus k JOIN pemeriksaan p ON p.kasus_id = k.id WHERE k.jenis_contoh = 'asli' ORDER BY k.slug`)).rows;
  cek(asli.length === 3 && asli.every((r) => r.sesi_id === null && r.h === true && r.s === "selesai" && r.sa === "selesai"), "tiga kasus asli: satu pemeriksaan AI selesai tanpa sesi, bertanda hasil contoh asli");
  const simulasiSesudah = (await tx.execute(sql`SELECT id::text, jenis_contoh::text AS j FROM kasus WHERE contoh AND jenis_contoh = 'simulasi' ORDER BY id`)).rows;
  cek(JSON.stringify(simulasiAwal) === JSON.stringify(simulasiSesudah), `kasus contoh simulasi tidak berubah (${simulasiSesudah.length})`);
  const fotoStatis = (await tx.execute(sql`SELECT count(*)::int AS n FROM bukti b JOIN kasus k ON k.id = b.kasus_id WHERE k.jenis_contoh = 'asli' AND b.berkas_statis IS NOT NULL AND b.kunci_objek IS NULL`)).rows[0].n;
  cek(Number(fotoStatis) === 11, `11 foto kasus asli berupa berkas statis tanpa kunci bucket (${fotoStatis})`);

  // 2. Penyalinan berhasil, dengan bucket asli.
  const [s] = await tx.insert(schema.sesi).values({ tokenHash: `uji-8a-${randomUUID()}` }).returning();
  const contoh = KASUS_ASLI[0];
  const [c] = await tx.select().from(schema.kasus).where(eq(schema.kasus.slug, contoh.slug));
  const h1 = await salinKasusContohDengan(portAsli(tx), { sesiId: s.id, alamatContoh: contoh.slug });
  const [k] = await tx.select().from(schema.kasus).where(eq(schema.kasus.id, h1.id));
  const fotoSalin = await tx.select().from(schema.bukti).where(eq(schema.bukti.kasusId, h1.id)).orderBy(schema.bukti.nomor);
  cek(h1.baru && !k.contoh && k.jenisContoh === null && k.disalinDari === c.id && k.sesiId === s.id && k.pernyataanDataPada !== null, "salinan: kasus pengunjung milik sesi, disalin_dari kasus contoh, pernyataan data tercatat");
  cek(k.judul === c.judul && k.produk === c.produk && k.klaimSeller === c.klaimSeller && k.alasanPembeli === c.alasanPembeli && k.nomorPesanan === c.nomorPesanan, "salinan: data pesanan sama dengan kasus contoh");
  const [w] = (await tx.execute(sql`SELECT extract(epoch FROM (batas_banding - now()))::float AS sisa, extract(epoch FROM (kedaluwarsa_pada - now()))::float AS umur FROM kasus WHERE id = ${h1.id}`)).rows;
  const selisih = (Date.parse(contoh.batasBanding) - Date.parse(contoh.acuan)) / 1000;
  cek(Math.abs(Number(w.sisa) - selisih) < 5 && Math.abs(Number(w.umur) - 24 * 3600) < 5, `salinan: batas banding = sekarang + ${Math.round(selisih)} detik (selisih contoh), kedaluwarsa 24 jam`);
  let fotoSama = fotoSalin.length === contoh.foto.length;
  for (const [i, b] of fotoSalin.entries()) {
    const f = contoh.foto[i];
    const isi = b.kunciObjek ? await bacaObjek(b.kunciObjek, 3_000_000) : new Uint8Array();
    fotoSama &&= b.status === "sah" && b.nomor === f.nomor && b.jenis === f.jenis && b.berkasStatis === null && !!b.kunciObjek?.startsWith(`bukti/${h1.id}/${b.id}/`) && sha(isi) === f.sha256 && b.disahkanPada !== null;
  }
  cek(fotoSama, `salinan: ${fotoSalin.length} foto sah B1..B${fotoSalin.length} di bucket, isi sama persis dengan berkas statis (sha256)`);
  const log = await tx.select().from(schema.logAktivitas).where(eq(schema.logAktivitas.kasusId, h1.id));
  const pem = await n(tx, sql`SELECT count(*)::int AS n FROM pemeriksaan WHERE kasus_id = ${h1.id}`);
  const [s1] = await tx.select().from(schema.sesi).where(eq(schema.sesi.id, s.id));
  cek(log.length === 2 && pem === 0 && s1.jumlahKasusDibuat === 1, "salinan: belum ada pemeriksaan, 2 baris log, hitungan kasus sesi 1");

  // Klik kedua (atau tab kedua): salinan yang sama, tanpa foto baru.
  const ditulisSebelum = ditulisUji.length;
  const h2 = await salinKasusContohDengan(portAsli(tx), { sesiId: s.id, alamatContoh: contoh.slug });
  const [s2] = await tx.select().from(schema.sesi).where(eq(schema.sesi.id, s.id));
  const jumlahSalinan = await n(tx, sql`SELECT count(*)::int AS n FROM kasus WHERE sesi_id = ${s.id} AND disalin_dari = ${c.id}`);
  cek(h2.id === h1.id && !h2.baru && ditulisUji.length === ditulisSebelum && s2.jumlahKasusDibuat === 1 && jumlahSalinan === 1, "klik kedua: membuka salinan yang sama, tidak ada kasus atau foto baru");

  // 3. Gagal di foto ke-2.
  const contoh2 = KASUS_ASLI[1];
  const sebelumGagal = ditulisUji.length;
  let galat = "";
  try {
    await salinKasusContohDengan(portAsli(tx, 2), { sesiId: s.id, alamatContoh: contoh2.slug });
  } catch (e) {
    galat = (e as Error).message;
  }
  const kunciGagal = ditulisUji.slice(sebelumGagal);
  const sisaGagal = await n(tx, sql`SELECT count(*)::int AS n FROM kasus WHERE sesi_id = ${s.id} AND disalin_dari = (SELECT id FROM kasus WHERE slug = ${contoh2.slug})`);
  const objekSisa = await Promise.all(kunciGagal.map((x) => infoObjek(x)));
  const [s3] = await tx.select().from(schema.sesi).where(eq(schema.sesi.id, s.id));
  const buktiYatim = await n(tx, sql`SELECT count(*)::int AS n FROM bukti WHERE kunci_objek IN (${sql.join((kunciGagal.length ? kunciGagal : ["-"]).map((x) => sql`${x}`), sql`, `)})`);
  cek(galat.includes("gagal buatan") && kunciGagal.length === 1 && objekSisa.every((o) => o === null) && sisaGagal === 0 && buktiYatim === 0 && s3.jumlahKasusDibuat === 1, `gagal di foto ke-2: tidak ada kasus, foto pertama yang sempat tertulis sudah dihapus dari bucket (${kunciGagal.length} objek), hitungan sesi tetap`);

  // 4. Batas 5 kasus per sesi.
  await tx.update(schema.sesi).set({ jumlahKasusDibuat: 5 }).where(eq(schema.sesi.id, s.id));
  let batas = "";
  const sebelumBatas = ditulisUji.length;
  try {
    await salinKasusContohDengan(portAsli(tx), { sesiId: s.id, alamatContoh: KASUS_ASLI[2].slug });
  } catch (e) {
    batas = (e as Error).message;
  }
  cek(batas.includes("Batas 5 kasus") && ditulisUji.length === sebelumBatas, "batas 5 kasus per sesi berlaku untuk penyalinan, tanpa menulis foto");
  await tx.update(schema.sesi).set({ jumlahKasusDibuat: 1 }).where(eq(schema.sesi.id, s.id));

  // Kasus contoh asli tidak bisa dihapus pengunjung; pembersihan kedaluwarsa tidak menyentuhnya.
  const { s3: s3Asli, bucket } = ambilStorage();
  const dbTx = { execute: tx.execute.bind(tx), transaction: <T,>(f: (t: Tx) => Promise<T>) => tx.transaction(f) };
  const hContoh = await hapusKasusPengguna({ db: dbTx as never, s3: s3Asli, bucket, kasusId: c.id, sesiId: s.id });
  const dihapusTiruan: string[] = [];
  const s3Tiruan = { send: async (x: { input?: { Delete?: { Objects?: { Key?: string }[] } } }) => (dihapusTiruan.push(...(x.input?.Delete?.Objects ?? []).map((o) => o.Key ?? "")), { Errors: [] }) };
  await bersihkanKasusKedaluwarsa({ db: dbTx as never, s3: s3Tiruan as never, bucket: "uji", batas: { batch: 200, putaran: 1 } });
  const asliSesudah = await n(tx, sql`SELECT count(*)::int AS n FROM kasus WHERE jenis_contoh = 'asli'`);
  cek(hContoh === "tidak_ada" && asliSesudah === 3, `kasus contoh asli: hapus oleh pengunjung memberi "tidak_ada", pembersihan kedaluwarsa tidak menyentuh (${asliSesudah})`);
  const bedaSetelah = await bandingkanDenganSumber(tx as unknown as PelaksanaMentah, sumber);
  cek(bedaSetelah.length === 0, "isi kasus asli tetap sama dengan sumber setelah penyalinan dan pembersihan");

  // 5. Salinan dihapus pemiliknya, dengan bucket asli.
  const kunciSalinan = fotoSalin.map((b) => b.kunciObjek!);
  const hSalin = await hapusKasusPengguna({ db: dbTx as never, s3: s3Asli, bucket, kasusId: h1.id, sesiId: s.id });
  const objekSalin = await Promise.all(kunciSalinan.map((x) => infoObjek(x)));
  const sisaSalin = await n(tx, sql`SELECT count(*)::int AS n FROM kasus WHERE id = ${h1.id}`);
  cek(hSalin === "dihapus" && objekSalin.every((o) => o === null) && sisaSalin === 0, "salinan dihapus pemiliknya: foto di bucket dan baris hilang; kasus contoh tetap");

  // 6. SQL mundur.
  await tx.execute(sql.raw(isiTanpaTransaksi(BERKAS_SQL_MUNDUR)));
  const tersisa = await n(tx, sql`SELECT count(*)::int AS n FROM kasus WHERE jenis_contoh = 'asli'`);
  const turunan = await n(
    tx,
    sql.raw(`SELECT (SELECT count(*) FROM bukti WHERE berkas_statis IS NOT NULL) + (SELECT count(*) FROM pemeriksaan WHERE hasil_contoh_asli) AS n`),
  );
  const simulasiAkhir = (await tx.execute(sql`SELECT id::text, jenis_contoh::text AS j FROM kasus WHERE contoh ORDER BY id`)).rows;
  cek(tersisa === 0 && turunan === 0 && JSON.stringify(simulasiAkhir) === JSON.stringify(simulasiAwal), "SQL mundur: ketiga kasus asli dan turunannya terhapus, kasus contoh simulasi tetap");
  throw new Batalkan();
}

try {
  await db.transaction(async (tx) => jalankan(tx));
} catch (e) {
  if (!(e instanceof Batalkan)) {
    gagal++;
    catat(`GAGAL  uji berhenti: ${(e as Error).message}`);
  }
}
catat("ROLLBACK selesai.");
// Setelah ROLLBACK.
const [akhir] = (await pool.query(`SELECT count(*)::int AS n FROM kasus WHERE slug = ANY($1) OR jenis_contoh = 'asli'`, [SLUG])).rows;
cek(Number(akhir.n) === 0, `setelah ROLLBACK: tidak ada kasus asli di database (${akhir.n})`);
const sisaObjek: string[] = [];
for (const k of ditulisUji) {
  if (await infoObjek(k)) {
    await hapusObjek(k);
    sisaObjek.push(k);
  }
}
cek(sisaObjek.length === 0, `setelah ROLLBACK: ${ditulisUji.length} objek yang ditulis uji sudah tidak ada di bucket${sisaObjek.length ? ` (${sisaObjek.length} baru dihapus sekarang)` : ""}`);
await pool.end();
catat(gagal ? `HASIL: ${gagal} GAGAL` : "HASIL: semua LULUS");
if (values.keluar) {
  writeFileSync(
    values.keluar,
    `# Uji SQL data kasus contoh asli dan "Coba periksa sendiri" (ROLLBACK)\n\nDijalankan ${new Date().toISOString()} dengan scripts/db-uji-contoh-asli.mts. Semua perubahan database di-ROLLBACK; objek bucket yang ditulis uji dihapus dan diperiksa.\n\n\`\`\`\n${baris.join("\n")}\n\`\`\`\n`,
  );
}
process.exit(gagal ? 1 : 0);
