/**
 * Alamat dasar situs untuk tautan absolut (pratinjau tautan, Open Graph).
 * Urutan: SITUS_URL (opsional, misalnya domain sendiri), alamat produksi Vercel (VERCEL_PROJECT_PRODUCTION_URL,
 * diisi otomatis oleh Vercel), lalu localhost.
 */
export function alamatSitus(env: Record<string, string | undefined> = process.env): URL {
  const sendiri = env.SITUS_URL?.trim();
  if (sendiri) {
    try {
      return new URL(sendiri);
    } catch {
      // Abaikan nilai yang tidak sah dan pakai urutan berikutnya.
    }
  }
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return new URL(`https://${vercel}`);
  return new URL("http://localhost:3000");
}

export const NAMA_SITUS = "Sanggah";
export const JUDUL_SITUS = "Sanggah: uji bukti banding retur";
export const DESKRIPSI_SITUS =
  "Untuk seller: periksa apakah bukti banding retur sudah memenuhi syarat Shopee sebelum mengajukan, lalu lihat alasan banding dibantah lebih dulu. Kasus contoh memakai data pesanan buatan.";
