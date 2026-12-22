/**
 * Pasang aturan CORS pada bucket sanggah-bukti. Menolak bucket lain.
 * Hanya mengizinkan PUT dari origin yang disebut (unggah lewat URL sementara).
 */
import { config } from "dotenv";
import { GetBucketCorsCommand, PutBucketCorsCommand } from "@aws-sdk/client-s3";
import { bacaKonfigStorage, buatKlienStorage } from "../src/storage/klien";

config({ path: [".env.local", ".env"], quiet: true });

const BUCKET_DIIZINKAN = "sanggah-bukti";
const ORIGIN = ["http://localhost:3000"];

const k = bacaKonfigStorage();
if (k.bucket !== BUCKET_DIIZINKAN) {
  console.error(`Dibatalkan: STORAGE_BUCKET bukan ${BUCKET_DIIZINKAN}.`);
  process.exit(2);
}
const s3 = buatKlienStorage(k);

async function tampilkan(label: string) {
  try {
    const r = await s3.send(new GetBucketCorsCommand({ Bucket: BUCKET_DIIZINKAN }));
    console.log(label, JSON.stringify(r.CORSRules));
  } catch (e) {
    console.log(label, "tidak ada aturan atau tidak bisa dibaca:", (e as Error).name);
  }
}

await tampilkan("Sebelum:");
await s3.send(
  new PutBucketCorsCommand({
    Bucket: BUCKET_DIIZINKAN,
    CORSConfiguration: {
      CORSRules: [
        {
          AllowedOrigins: ORIGIN,
          AllowedMethods: ["PUT"],
          AllowedHeaders: ["content-type"],
          ExposeHeaders: ["ETag"],
          MaxAgeSeconds: 3000,
        },
      ],
    },
  }),
);
await tampilkan("Sesudah:");
