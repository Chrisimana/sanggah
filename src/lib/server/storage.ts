import "server-only";
import {
  CopyObjectCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  type S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { bacaKonfigStorage, buatKlienStorage, type KonfigStorage } from "@/storage/klien";

const global_ = globalThis as unknown as { __sanggahS3?: { s3: S3Client; k: KonfigStorage } };

export function ambilStorage() {
  if (!global_.__sanggahS3) {
    const k = bacaKonfigStorage();
    global_.__sanggahS3 = { s3: buatKlienStorage(k), k };
  }
  return { s3: global_.__sanggahS3.s3, bucket: global_.__sanggahS3.k.bucket };
}

export const UMUR_URL_UNGGAH_DETIK = 300;
export const UMUR_URL_BACA_DETIK = 600;

/** URL PUT sementara. Tipe konten dan ukuran ikut ditandatangani. Hanya untuk kunci sementara. */
export async function urlUnggah(kunci: string, tipeKonten: string, ukuran: number) {
  const { s3, bucket } = ambilStorage();
  return getSignedUrl(
    s3,
    new PutObjectCommand({ Bucket: bucket, Key: kunci, ContentType: tipeKonten, ContentLength: ukuran }),
    { expiresIn: UMUR_URL_UNGGAH_DETIK, signableHeaders: new Set(["content-type", "content-length"]) },
  );
}

/** URL GET sementara untuk menampilkan foto. */
export async function urlBaca(kunci: string) {
  const { s3, bucket } = ambilStorage();
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: kunci }), {
    expiresIn: UMUR_URL_BACA_DETIK,
  });
}

export async function infoObjek(kunci: string): Promise<{ ukuran: number; tipe: string | undefined } | null> {
  const { s3, bucket } = ambilStorage();
  try {
    const r = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: kunci }));
    return { ukuran: r.ContentLength ?? 0, tipe: r.ContentType };
  } catch (e) {
    const nama = (e as { name?: string }).name;
    const status = (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
    if (nama === "NotFound" || nama === "NoSuchKey" || status === 404) return null;
    throw e;
  }
}

/** Baca seluruh isi objek, dengan batas ukuran agar tidak membaca berkas raksasa. */
export async function bacaObjek(kunci: string, maksByte: number): Promise<Uint8Array> {
  const { s3, bucket } = ambilStorage();
  const r = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: kunci }));
  if ((r.ContentLength ?? 0) > maksByte) throw new Error("Objek melebihi batas baca");
  const isi = await r.Body!.transformToByteArray();
  if (isi.byteLength > maksByte) throw new Error("Objek melebihi batas baca");
  return isi;
}

export async function salinObjek(dari: string, ke: string, tipeKonten: string) {
  const { s3, bucket } = ambilStorage();
  await s3.send(
    new CopyObjectCommand({
      Bucket: bucket,
      CopySource: `${bucket}/${dari}`,
      Key: ke,
      ContentType: tipeKonten,
      MetadataDirective: "REPLACE",
    }),
  );
}

export async function hapusObjek(kunci: string) {
  const { s3, bucket } = ambilStorage();
  await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: kunci }));
}

/** Tulis objek langsung dari server (salinan foto kasus contoh asli). Tidak pernah ada URL PUT untuk kunci ini. */
export async function simpanObjek(kunci: string, isi: Uint8Array, tipeKonten: string) {
  const { s3, bucket } = ambilStorage();
  await s3.send(
    new PutObjectCommand({ Bucket: bucket, Key: kunci, Body: isi, ContentType: tipeKonten, ContentLength: isi.byteLength }),
  );
}
