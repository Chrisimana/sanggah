import { S3Client } from "@aws-sdk/client-s3";

/**
 * Klien Neon Object Storage (API mirip S3).
 * Semua nilai diberikan eksplisit dari variabel STORAGE_*, tidak memakai AWS_* dari lingkungan.
 * Neon hanya mendukung alamat bergaya path dan SigV4.
 */
export interface KonfigStorage {
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

export function bacaKonfigStorage(env: NodeJS.ProcessEnv = process.env): KonfigStorage {
  const nilai = {
    endpoint: env.STORAGE_ENDPOINT,
    region: env.STORAGE_REGION,
    accessKeyId: env.STORAGE_ACCESS_KEY_ID,
    secretAccessKey: env.STORAGE_SECRET_ACCESS_KEY,
    bucket: env.STORAGE_BUCKET,
  };
  const kosong = Object.entries(nilai)
    .filter(([, v]) => !v)
    .map(([k]) => k);
  if (kosong.length) throw new Error(`Variabel storage belum diisi: ${kosong.join(", ")}`);
  return nilai as KonfigStorage;
}

export function buatKlienStorage(k: KonfigStorage): S3Client {
  return new S3Client({
    endpoint: k.endpoint,
    region: k.region,
    credentials: { accessKeyId: k.accessKeyId, secretAccessKey: k.secretAccessKey },
    forcePathStyle: true,
    // Jangan menambahkan checksum otomatis ke URL bertanda tangan; browser tidak bisa memenuhinya.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
}
