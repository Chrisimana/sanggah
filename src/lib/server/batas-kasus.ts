import "server-only";
import { and, eq, gt, sql } from "drizzle-orm";
import { schema, type Db } from "@/db/klien";
import { GalatPengguna } from "./galat-dasar";

export const MAKS_KASUS_PER_SESI = 5;
export const MAKS_KASUS_AKTIF_GLOBAL = 100;
export const UMUR_KASUS_JAM = 24;

/** Kunci advisory global untuk batas 100 kasus pengunjung aktif. */
export const KUNCI_KUOTA_GLOBAL = 7_241_001;

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Batas kasus baru, di dalam transaksi pembuat kasus: batas global dikunci dengan advisory lock, batas per sesi dengan
 * kunci baris sesi. Dipakai "Buat kasus" dan "Coba periksa sendiri dengan foto ini".
 */
export async function kunciBatasKasusBaru(tx: Tx, sesiId: string) {
  await tx.execute(sql`SELECT pg_advisory_xact_lock(${KUNCI_KUOTA_GLOBAL})`);
  const [s] = await tx.select().from(schema.sesi).where(eq(schema.sesi.id, sesiId)).for("update");
  if (!s) throw new GalatPengguna("Sesi tidak ditemukan. Muat ulang halaman lalu coba lagi.");
  if (s.jumlahKasusDibuat >= MAKS_KASUS_PER_SESI) {
    throw new GalatPengguna(
      `Batas ${MAKS_KASUS_PER_SESI} kasus baru untuk sesi ini sudah tercapai. Anda tetap bisa memakai kasus contoh.`,
    );
  }
  const [aktif] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(schema.kasus)
    .where(and(eq(schema.kasus.contoh, false), gt(schema.kasus.kedaluwarsaPada, sql`now()`)));
  if ((aktif?.n ?? 0) >= MAKS_KASUS_AKTIF_GLOBAL) {
    throw new GalatPengguna(
      `Demo sedang penuh: sudah ada ${MAKS_KASUS_AKTIF_GLOBAL} kasus pengunjung aktif. Coba lagi beberapa jam lagi, atau pakai kasus contoh.`,
    );
  }
}

/** Tambah hitungan kasus baru milik sesi (setelah kasus disisipkan). */
export async function tambahHitunganKasus(tx: Tx, sesiId: string) {
  await tx
    .update(schema.sesi)
    .set({ jumlahKasusDibuat: sql`${schema.sesi.jumlahKasusDibuat} + 1` })
    .where(eq(schema.sesi.id, sesiId));
}
