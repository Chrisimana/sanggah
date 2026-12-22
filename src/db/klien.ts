import { Pool } from "@neondatabase/serverless";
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
  return { pool, db: drizzle({ client: pool, schema }) };
}

export function ambilDb(): Db {
  if (!global_.__sanggahDb) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL belum diisi");
    const { db, pool } = buatDb(url);
    global_.__sanggahPool = pool;
    global_.__sanggahDb = db;
  }
  return global_.__sanggahDb;
}

export { schema };
