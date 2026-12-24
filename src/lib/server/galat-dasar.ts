import "server-only";
import { randomBytes } from "node:crypto";

/*
 * Bagian galat tanpa ketergantungan Next (bisa dipakai skrip uji). galat.ts mengekspor ulang semuanya.
 */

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
