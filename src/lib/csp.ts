/**
 * Content-Security-Policy situs (dipakai next.config.ts), tanpa nonce: halaman statis seperti beranda tetap statis
 * (panduan Next.js "Without Nonces"). Yang dibatasi:
 * - script hanya dari situs ini (inline tetap diizinkan karena Next.js menyisipkan script inline tanpa nonce);
 *   'unsafe-eval' hanya di pengembangan (React memakainya untuk jejak galat, tidak di produksi);
 * - gambar dari situs ini, data:, blob: (pratinjau penutup foto), dan origin bucket foto (URL baca bertanda tangan);
 * - koneksi hanya ke situs ini dan origin bucket (unggah PUT lewat URL bertanda tangan); ws: hanya di pengembangan (HMR);
 * - tanpa bingkai dari situs lain, plugin, base atau form ke domain lain.
 * Bila origin bucket tidak bisa dibaca saat build, gambar dan koneksi dibolehkan ke https: apa pun agar foto dan
 * unggah tidak rusak (dicatat oleh tes).
 */
export function originPenyimpanan(endpoint: string | undefined): string | null {
  if (!endpoint) return null;
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" || u.protocol === "http:" ? u.origin : null;
  } catch {
    return null;
  }
}

export function susunCsp(opsi: { dev: boolean; storageEndpoint?: string }): string {
  const bucket = originPenyimpanan(opsi.storageEndpoint) ?? "https:";
  const arahan = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${opsi.dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${bucket}`,
    "font-src 'self'",
    `connect-src 'self' ${bucket}${opsi.dev ? " ws: wss:" : ""}`,
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ];
  if (!opsi.dev) arahan.push("upgrade-insecure-requests");
  return arahan.join("; ");
}
