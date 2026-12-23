/**
 * Atur CORS bucket sanggah-bukti: http://localhost:3000 selalu dipertahankan, ditambah alamat produksi dari argumen.
 * Hanya mengizinkan PUT (unggah lewat URL sementara). Menolak bucket lain dan tanda bintang.
 *
 *   npm run storage:cors -- https://nama-proyek.vercel.app              tampilkan rencana saja (tanpa mengubah bucket)
 *   npm run storage:cors -- https://nama-proyek.vercel.app --terapkan   pasang aturan ke bucket
 *
 * Beberapa alamat boleh diberikan sekaligus (misalnya domain sendiri). Aturan lama diganti seluruhnya.
 */
import { config } from "dotenv";
import { GetBucketCorsCommand, PutBucketCorsCommand, type CORSRule } from "@aws-sdk/client-s3";
import { susunOriginCors } from "../src/storage/cors";
import { bacaKonfigStorage, buatKlienStorage } from "../src/storage/klien";

const BUCKET_DIIZINKAN = "sanggah-bukti";
const argumen = process.argv.slice(2);
const terapkan = argumen.includes("--terapkan");

const origin = susunOriginCors(argumen);
if (!origin.ok) {
  console.error(`Dibatalkan: ${origin.pesan}`);
  process.exit(2);
}

const aturan: CORSRule[] = [
  {
    AllowedOrigins: origin.origin,
    AllowedMethods: ["PUT"],
    AllowedHeaders: ["content-type"],
    ExposeHeaders: ["ETag"],
    MaxAgeSeconds: 3000,
  },
];

config({ path: [".env.local", ".env"], quiet: true });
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

await tampilkan("Sekarang:");
console.log("Rencana:", JSON.stringify(aturan));
if (!terapkan) {
  console.log("Belum diterapkan. Tambahkan --terapkan untuk memasang aturan ini ke bucket.");
  process.exit(0);
}
await s3.send(new PutBucketCorsCommand({ Bucket: BUCKET_DIIZINKAN, CORSConfiguration: { CORSRules: aturan } }));
await tampilkan("Sesudah:");
