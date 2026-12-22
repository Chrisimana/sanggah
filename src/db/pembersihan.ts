import { DeleteObjectsCommand, ListObjectsV2Command, type S3Client } from "@aws-sdk/client-s3";
import { and, eq, inArray, isNotNull, lt, sql } from "drizzle-orm";
import type { Db } from "./klien";
import { schema } from "./klien";

/**
 * Pembersihan data kedaluwarsa. JANGAN dijalankan tanpa izin pemilik proyek.
 * - Kasus pengunjung yang lewat kedaluwarsa_pada: foto di bucket lalu barisnya (turunannya ikut terhapus lewat cascade).
 * - Sesi yang tidak aktif lebih dari 30 hari (beserta keputusan dan log miliknya).
 * - Berkas sementara (tmp/) yang lebih tua dari 1 jam.
 * - Berkas foto yang sudah dihapus seller tetapi gagal dihapus dari bucket (baris "Dihapus seller" yang masih punya kunci).
 * Kasus contoh tidak pernah disentuh.
 */
export interface HasilPembersihan {
  kasus: number;
  objekFoto: number;
  sesi: number;
  objekSementara: number;
  objekDihapusSeller: number;
}

const BATCH_KASUS = 50;

async function hapusKunci(s3: S3Client, bucket: string, kunci: string[]) {
  let n = 0;
  for (let i = 0; i < kunci.length; i += 1000) {
    const potongan = kunci.slice(i, i + 1000);
    if (!potongan.length) continue;
    await s3.send(
      new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: potongan.map((Key) => ({ Key })), Quiet: true } }),
    );
    n += potongan.length;
  }
  return n;
}

export async function bersihkanKedaluwarsa(deps: { db: Db; s3: S3Client; bucket: string }): Promise<HasilPembersihan> {
  const { db, s3, bucket } = deps;
  const hasil: HasilPembersihan = { kasus: 0, objekFoto: 0, sesi: 0, objekSementara: 0, objekDihapusSeller: 0 };

  for (;;) {
    const kasusLewat = await db
      .select({ id: schema.kasus.id })
      .from(schema.kasus)
      .where(and(eq(schema.kasus.contoh, false), lt(schema.kasus.kedaluwarsaPada, sql`now()`)))
      .limit(BATCH_KASUS);
    if (kasusLewat.length === 0) break;
    const ids = kasusLewat.map((k) => k.id);
    const objek = await db
      .select({ a: schema.bukti.kunciObjek, b: schema.bukti.kunciSementara })
      .from(schema.bukti)
      .where(inArray(schema.bukti.kasusId, ids));
    const kunci = objek.flatMap((o) => [o.a, o.b]).filter((k): k is string => !!k);
    // Hapus foto dulu; jika gagal, baris kasus tidak dihapus sehingga bisa dicoba lagi.
    hasil.objekFoto += await hapusKunci(s3, bucket, kunci);
    const terhapus = await db
      .delete(schema.kasus)
      .where(and(inArray(schema.kasus.id, ids), eq(schema.kasus.contoh, false)))
      .returning({ id: schema.kasus.id });
    hasil.kasus += terhapus.length;
  }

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
