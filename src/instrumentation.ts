/**
 * Dijalankan sekali saat instance server Next.js mulai. Hanya mencatat NAMA variabel yang belum diisi, tidak pernah nilainya.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { periksaVariabel } = await import("./lib/cek-env");
  for (const p of periksaVariabel(process.env)) console.error(`[sanggah] ${p}`);
}
