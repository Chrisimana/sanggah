import "server-only";
import { unstable_rethrow } from "next/navigation";
import { catatGalat, GalatPengguna, PESAN_DB_TIDAK_TERSEDIA } from "./galat-dasar";

export { catatGalat, GalatPengguna, PESAN_DB_TIDAK_TERSEDIA } from "./galat-dasar";

export type HasilAksi<T> = { ok: true; data: T } | { ok: false; pesan: string; muatUlang?: boolean };

export async function jalankanAksi<T>(konteks: string, fn: () => Promise<T>): Promise<HasilAksi<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (e) {
    unstable_rethrow(e); // sinyal internal Next (redirect, notFound, dinamis) bukan galat
    if (e instanceof GalatPengguna) return { ok: false, pesan: e.message, ...(e.muatUlang ? { muatUlang: true } : {}) };
    const kode = catatGalat(konteks, e);
    return { ok: false, pesan: `${PESAN_DB_TIDAK_TERSEDIA} (kode ${kode})` };
  }
}

/** Untuk pembacaan di halaman: catat lalu lempar galat umum yang ditangkap error.tsx. */
export async function bacaAman<T>(konteks: string, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    unstable_rethrow(e);
    const kode = catatGalat(konteks, e);
    throw new Error(`DATABASE_TIDAK_TERSEDIA ${kode}`);
  }
}
