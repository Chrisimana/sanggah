/** Jalankan pembersihan kedaluwarsa dari terminal. Minta izin pemilik proyek sebelum menjalankan. */
import { config } from "dotenv";
import { buatDb } from "../src/db/klien";
import { bersihkanKedaluwarsa } from "../src/db/pembersihan";
import { bacaKonfigStorage, buatKlienStorage } from "../src/storage/klien";

config({ path: [".env.local", ".env"], quiet: true });
const { db, pool } = buatDb(process.env.DATABASE_URL_UNPOOLED!);
const k = bacaKonfigStorage();
const hasil = await bersihkanKedaluwarsa({ db, s3: buatKlienStorage(k), bucket: k.bucket });
console.log("Hasil pembersihan:", JSON.stringify(hasil));
await pool.end();
