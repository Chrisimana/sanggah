import { DeleteObjectsCommand, ListObjectsV2Command, type S3Client } from "@aws-sdk/client-s3";
import { and, eq, inArray, isNotNull, lt, sql } from "drizzle-orm";
import type { Db } from "./klien";
import { schema } from "./klien";
import { MENIT_MACET, STATUS_PEMERIKSAAN_AKTIF } from "@/lib/status-pemeriksaan";

/**
 * Pembersihan data kedaluwarsa. JANGAN dijalankan tanpa izin pemilik proyek.
 *
 * Cron harian (`/api/bersihkan`) hanya memanggil {@link bersihkanKasusKedaluwarsa}: kasus pengunjung yang lewat
 * kedaluwarsa_pada beserta fotonya di bucket. Turunannya (bukti, pemeriksaan, keputusan, log) ikut terhapus lewat
 * ON DELETE CASCADE. Kasus contoh tidak pernah disentuh: setiap query memuat `contoh = false`.
 *
 * {@link bersihkanKedaluwarsa} (hanya lewat `npm run db:bersihkan`, seizin pemilik) juga menghapus sesi yang tidak aktif
 * lebih dari 30 hari, berkas sementara tmp/ yang lebih tua dari 1 jam, dan berkas foto yang dihapus seller tetapi
 * gagal dihapus dari bucket.
 */
export interface HasilPembersihanKasus {
  kasus: number;
  objekFoto: number;
}

export interface HasilPembersihan extends HasilPembersihanKasus {
  sesi: number;
  objekSementara: number;
  objekDihapusSeller: number;
}

const BATCH_KASUS = 50;
/** Batas putaran per panggilan (50 x 20 = 1000 kasus), jauh di bawah batas 100 kasus pengunjung aktif. */
const MAKS_PUTARAN = 20;

/** Bagian kecil dari Db dan S3Client yang dipakai di sini, agar bisa diuji dengan tiruan tanpa jaringan. */
export interface Eksekutor {
  execute(q: ReturnType<typeof sql>): Promise<{ rows: Record<string, unknown>[] }>;
}
export interface DbPembersihan extends Eksekutor {
  transaction<T>(f: (tx: Eksekutor) => Promise<T>): Promise<T>;
}
export interface S3Pembersihan {
  send(perintah: DeleteObjectsCommand | ListObjectsV2Command): Promise<unknown>;
}

/** Hapus objek di bucket. Melempar galat bila ada objek yang gagal dihapus, agar baris kasus tidak ikut terhapus. */
export async function hapusKunci(s3: S3Pembersihan, bucket: string, kunci: string[]) {
  let n = 0;
  for (let i = 0; i < kunci.length; i += 1000) {
    const potongan = kunci.slice(i, i + 1000);
    if (!potongan.length) continue;
    const r = (await s3.send(
      new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: potongan.map((Key) => ({ Key })), Quiet: true } }),
    )) as { Errors?: unknown[] } | undefined;
    if (r?.Errors?.length) throw new Error(`${r.Errors.length} objek gagal dihapus dari bucket`);
    n += potongan.length;
  }
  return n;
}

const { kasus, bukti } = schema;

/** Syarat kasus yang boleh dibersihkan. Dipakai di semua query di bawah. */
const syaratKedaluwarsa = sql`${kasus.contoh} = false AND ${kasus.kedaluwarsaPada} < now()`;

/**
 * Hapus kasus pengunjung yang kedaluwarsa beserta fotonya. Aman bila terpanggil dua kali, juga bersamaan:
 * - setiap batch berjalan dalam transaksi yang mengunci baris kasusnya (FOR UPDATE SKIP LOCKED), jadi dua pemanggilan
 *   tidak pernah mengolah kasus yang sama;
 * - foto dihapus lebih dulu; jika bucket gagal, transaksi dibatalkan dan kasus tetap ada untuk dicoba lagi besok;
 * - menghapus objek yang sudah tidak ada tidak dianggap galat oleh S3, dan kasus yang sudah terhapus tidak terpilih lagi.
 */
export async function bersihkanKasusKedaluwarsa(deps: {
  db: DbPembersihan;
  s3: S3Pembersihan;
  bucket: string;
  /** Batas per panggilan. Bawaan untuk cron: batch 50, maks 20 putaran. Pembersihan kecil saat kasus dibuat: lebih kecil. */
  batas?: { batch: number; putaran: number };
}): Promise<HasilPembersihanKasus> {
  const { db, s3, bucket } = deps;
  const batch = deps.batas?.batch ?? BATCH_KASUS;
  const maksPutaran = deps.batas?.putaran ?? MAKS_PUTARAN;
  const hasil: HasilPembersihanKasus = { kasus: 0, objekFoto: 0 };
  for (let putaran = 0; putaran < maksPutaran; putaran++) {
    const n = await db.transaction(async (tx) => {
      const pilih = await tx.execute(sql`
        SELECT ${kasus.id} AS id FROM ${kasus}
        WHERE ${syaratKedaluwarsa}
        ORDER BY ${kasus.kedaluwarsaPada}
        LIMIT ${batch}
        FOR UPDATE SKIP LOCKED`);
      const ids = pilih.rows.map((r) => String(r.id));
      if (!ids.length) return 0;
      const objek = await tx.execute(sql`
        SELECT ${bukti.kunciObjek} AS a, ${bukti.kunciSementara} AS b FROM ${bukti}
        WHERE ${inArray(bukti.kasusId, ids)}`);
      const kunci = objek.rows.flatMap((o) => [o.a, o.b]).filter((k): k is string => typeof k === "string" && k.length > 0);
      hasil.objekFoto += await hapusKunci(s3, bucket, kunci);
      const hapus = await tx.execute(sql`
        DELETE FROM ${kasus}
        WHERE ${inArray(kasus.id, ids)} AND ${syaratKedaluwarsa}
        RETURNING ${kasus.id} AS id`);
      hasil.kasus += hapus.rows.length;
      return ids.length;
    });
    if (n < batch) break;
  }
  return hasil;
}

export type HasilHapusKasus = "dihapus" | "tidak_ada" | "berjalan";

/**
 * "Hapus kasus ini sekarang" oleh pemiliknya. Urutan sama dengan cron: kunci baris kasus, hapus foto di bucket,
 * lalu hapus baris (turunannya ikut lewat ON DELETE CASCADE). Galat bucket membatalkan transaksi, jadi baris tidak
 * pernah hilang sementara fotonya masih ada.
 * - Hanya kasus pengunjung milik sesi ini yang belum kedaluwarsa; selain itu "tidak_ada" (404).
 * - Ditolak ("berjalan", 409) bila pemeriksaan AI atau uji argumen masih berjalan dan belum macet.
 */
export async function hapusKasusPengguna(deps: {
  db: DbPembersihan;
  s3: S3Pembersihan;
  bucket: string;
  kasusId: string;
  sesiId: string;
}): Promise<HasilHapusKasus> {
  const { db, s3, bucket, kasusId, sesiId } = deps;
  const { pemeriksaan } = schema;
  const aktif = sql.join(
    STATUS_PEMERIKSAAN_AKTIF.map((s) => sql`${s}`),
    sql`, `,
  );
  return db.transaction(async (tx) => {
    const pilih = await tx.execute(sql`
      SELECT ${kasus.id} AS id FROM ${kasus}
      WHERE ${kasus.id} = ${kasusId} AND ${kasus.sesiId} = ${sesiId}
        AND ${kasus.contoh} = false AND ${kasus.kedaluwarsaPada} > now()
      FOR UPDATE`);
    if (!pilih.rows.length) return "tidak_ada";
    const jalan = await tx.execute(sql`
      SELECT 1 AS ada FROM ${pemeriksaan}
      WHERE ${pemeriksaan.kasusId} = ${kasusId}
        AND (${pemeriksaan.status}::text IN (${aktif}) OR ${pemeriksaan.statusArgumen} = 'berjalan')
        AND ${pemeriksaan.diperbaruiPada} > now() - make_interval(mins => ${MENIT_MACET})
      LIMIT 1`);
    if (jalan.rows.length) return "berjalan";
    const objek = await tx.execute(sql`
      SELECT ${bukti.kunciObjek} AS a, ${bukti.kunciSementara} AS b FROM ${bukti}
      WHERE ${bukti.kasusId} = ${kasusId}`);
    const kunci = objek.rows.flatMap((o) => [o.a, o.b]).filter((k): k is string => typeof k === "string" && k.length > 0);
    await hapusKunci(s3, bucket, kunci);
    await tx.execute(sql`DELETE FROM ${kasus} WHERE ${kasus.id} = ${kasusId} AND ${kasus.contoh} = false`);
    return "dihapus";
  });
}

/** Hitungan baris dan objek yang AKAN dihapus cron, tanpa menghapus apa pun. */
export interface HitunganKedaluwarsa {
  kasus: number;
  bukti: number;
  objekFoto: number;
  pemeriksaan: number;
  keputusan: number;
  log: number;
  kasusContohIkut: number;
}

export async function hitungKasusKedaluwarsa(db: Eksekutor): Promise<HitunganKedaluwarsa> {
  const r = await db.execute(sql`
    WITH k AS (SELECT ${kasus.id} AS id FROM ${kasus} WHERE ${syaratKedaluwarsa})
    SELECT
      (SELECT count(*)::int FROM k) AS kasus,
      (SELECT count(*)::int FROM bukti b WHERE b.kasus_id IN (SELECT id FROM k)) AS bukti,
      (SELECT (count(b.kunci_objek) + count(b.kunci_sementara))::int FROM bukti b WHERE b.kasus_id IN (SELECT id FROM k)) AS "objekFoto",
      (SELECT count(*)::int FROM pemeriksaan p WHERE p.kasus_id IN (SELECT id FROM k)) AS pemeriksaan,
      (SELECT count(*)::int FROM keputusan x JOIN pemeriksaan p ON p.id = x.pemeriksaan_id WHERE p.kasus_id IN (SELECT id FROM k)) AS keputusan,
      (SELECT count(*)::int FROM log_aktivitas l WHERE l.kasus_id IN (SELECT id FROM k)) AS log,
      (SELECT count(*)::int FROM k JOIN kasus x ON x.id = k.id WHERE x.contoh) AS "kasusContohIkut"`);
  const b = r.rows[0] ?? {};
  const angka = (v: unknown) => Number(v ?? 0);
  return {
    kasus: angka(b.kasus),
    bukti: angka(b.bukti),
    objekFoto: angka(b.objekFoto),
    pemeriksaan: angka(b.pemeriksaan),
    keputusan: angka(b.keputusan),
    log: angka(b.log),
    kasusContohIkut: angka(b.kasusContohIkut),
  };
}

/** Pembersihan lengkap untuk `npm run db:bersihkan` (seizin pemilik). Tidak dipanggil cron. */
export async function bersihkanKedaluwarsa(deps: { db: Db; s3: S3Client; bucket: string }): Promise<HasilPembersihan> {
  const { db, s3, bucket } = deps;
  const dasar = await bersihkanKasusKedaluwarsa({ db: db as unknown as DbPembersihan, s3, bucket });
  const hasil: HasilPembersihan = { ...dasar, sesi: 0, objekSementara: 0, objekDihapusSeller: 0 };

  const sesiLama = await db
    .delete(schema.sesi)
    .where(lt(schema.sesi.terakhirAktif, sql`now() - interval '30 days'`))
    .returning({ id: schema.sesi.id });
  hasil.sesi = sesiLama.length;

  // Berkas sementara yang tertinggal (unggahan batal atau URL PUT yang dipakai ulang).
  const batas = Date.now() - 60 * 60 * 1000;
  let token: string | undefined;
  do {
    const r = await s3.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: "tmp/", ContinuationToken: token }));
    const lama = (r.Contents ?? [])
      .filter((o) => o.Key && o.LastModified && o.LastModified.getTime() < batas)
      .map((o) => o.Key!);
    hasil.objekSementara += await hapusKunci(s3, bucket, lama);
    token = r.IsTruncated ? r.NextContinuationToken : undefined;
  } while (token);

  // Reservasi unggah lama ditandai ditolak agar tidak menggantung.
  await db
    .update(schema.bukti)
    .set({ status: "ditolak", alasanTolak: "Reservasi unggah kedaluwarsa", kunciSementara: null })
    .where(
      and(
        eq(schema.bukti.status, "menunggu_unggah"),
        isNotNull(schema.bukti.kunciSementara),
        lt(schema.bukti.dibuatPada, sql`now() - interval '1 hour'`),
      ),
    );

  // Foto yang dihapus seller tetapi berkasnya belum terhapus dari bucket.
  const sisaHapus = await db
    .select({ id: schema.bukti.id, kunci: schema.bukti.kunciObjek })
    .from(schema.bukti)
    .where(and(eq(schema.bukti.status, "ditolak"), eq(schema.bukti.alasanTolak, "Dihapus seller"), isNotNull(schema.bukti.kunciObjek)));
  if (sisaHapus.length) {
    hasil.objekDihapusSeller += await hapusKunci(s3, bucket, sisaHapus.map((b) => b.kunci!));
    await db
      .update(schema.bukti)
      .set({ kunciObjek: null })
      .where(inArray(schema.bukti.id, sisaHapus.map((b) => b.id)));
  }

  return hasil;
}
