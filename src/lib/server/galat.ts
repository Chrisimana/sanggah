import "server-only";
import { randomBytes } from "node:crypto";
import { unstable_rethrow } from "next/navigation";

/** Galat yang pesannya aman dan perlu ditunjukkan ke pengguna apa adanya. */
export class GalatPengguna extends Error {
  constructor(
    pesan: string,
    public readonly status = 400,
    /** true: data di layar sudah usang; klien perlu memuat ulang hasil terbaru. */
    public readonly muatUlang = false,
  ) {
    super(pesan);
    this.name = "GalatPengguna";
  }
}

export const PESAN_DB_TIDAK_TERSEDIA =
  "Database sedang tidak bisa dihubungi. Data Anda tidak hilang. Coba lagi sebentar lagi.";

/** Catat galat di log server dengan kode kejadian; jangan pernah kirim isi galat mentah ke pengguna. */
export function catatGalat(konteks: string, e: unknown): string {
  const kode = randomBytes(4).toString("hex");
  const ringkas = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  console.error(`[sanggah] ${konteks} kode=${kode} ${ringkas}`);
  return kode;
}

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
