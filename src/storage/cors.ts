/** Origin pengembangan yang selalu dipertahankan. */
export const ORIGIN_LOKAL = "http://localhost:3000";

export type HasilOrigin = { ok: true; origin: string[] } | { ok: false; pesan: string };

/**
 * Susun daftar origin CORS untuk bucket: localhost:3000 ditambah alamat produksi dari argumen.
 * Menolak tanda bintang, http selain localhost, alamat dengan path/query, dan argumen kosong.
 */
export function susunOriginCors(argumen: string[]): HasilOrigin {
  const alamat = argumen.filter((a) => !a.startsWith("--"));
  if (!alamat.length) return { ok: false, pesan: "Berikan minimal satu alamat produksi, misalnya https://nama-proyek.vercel.app" };
  const hasil = [ORIGIN_LOKAL];
  for (const a of alamat) {
    if (a.includes("*")) return { ok: false, pesan: `Tanda bintang tidak diizinkan: ${a}` };
    let u: URL;
    try {
      u = new URL(a);
    } catch {
      return { ok: false, pesan: `Bukan alamat yang sah: ${a}` };
    }
    if (u.protocol !== "https:") return { ok: false, pesan: `Alamat produksi harus https: ${a}` };
    if (u.username || u.password || (u.pathname !== "/" && u.pathname !== "") || u.search || u.hash) {
      return { ok: false, pesan: `Tulis origin saja, tanpa path, query, atau kredensial: ${a}` };
    }
    if (!hasil.includes(u.origin)) hasil.push(u.origin);
  }
  return { ok: true, origin: hasil };
}
