import { Pool, type PoolClient } from "@neondatabase/serverless";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

/**
 * Klien database (Neon serverless Pool lewat WebSocket, mendukung transaksi).
 * Node 22+ sudah punya WebSocket bawaan, jadi tidak perlu paket ws.
 * Dibuat sekali per proses dan hanya saat pertama dipakai.
 */
export type Db = NeonDatabase<typeof schema>;

const global_ = globalThis as unknown as { __sanggahPool?: Pool; __sanggahDb?: Db };

export function buatDb(url: string): { db: Db; pool: Pool } {
  const pool = new Pool({ connectionString: url, max: 5 });
  // Koneksi menganggur yang terputus memicu event "error" pada pool. Tanpa penangan, Node menjadikannya
  // uncaughtException. Pool akan membuka koneksi baru saat dibutuhkan.
  pool.on("error", (e: Error) => console.warn(`[sanggah] koneksi database menganggur terputus: ${e.name}`));
  return { pool, db: drizzle({ client: pool, schema }) };
}

/**
 * Hanya di komputer pengembang (bukan produksi): uji tampilan kasus contoh asli memakai skema Postgres sementara
 * (`uji_...`) agar data uji tidak pernah terlihat pengunjung situs. Nama skema dicek ketat; di produksi diabaikan.
 */
export function skemaUjiDariEnv(env: Record<string, string | undefined> = process.env): string | null {
  const nama = env.SANGGAH_DB_SKEMA_UJI;
  if (!nama || env.NODE_ENV === "production") return null;
  if (!/^uji_[a-z0-9_]{1,40}$/.test(nama)) throw new Error("SANGGAH_DB_SKEMA_UJI tidak sah");
  return nama;
}

export function ambilDb(): Db {
  if (!global_.__sanggahDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL belum diisi");
    const { db, pool } = buatDb(url);
    const skemaUji = skemaUjiDariEnv();
    if (skemaUji) {
      console.warn(`[sanggah] memakai skema database uji ${skemaUji} (hanya pengembangan)`);
      pool.on("connect", (c: PoolClient) => void c.query(`SET search_path TO "${skemaUji}", public`));
    }
    global_.__sanggahPool = pool;
    global_.__sanggahDb = db;
  }
  return global_.__sanggahDb;
}

export { schema };
