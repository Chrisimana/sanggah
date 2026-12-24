import type { NextConfig } from "next";

/**
 * Header keamanan dasar untuk semua halaman dan API.
 * CSP sengaja tidak membatasi script, img, dan connect: foto tampil lewat URL bertanda tangan dari Neon Object Storage,
 * pratinjau unggah memakai blob:, dan unggah memakai PUT langsung ke bucket. Yang dibatasi hanya hal yang tidak dipakai
 * aplikasi (bingkai dari situs lain, plugin, base dan form ke domain lain).
 */
const HEADER_KEAMANAN = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Hanya origin yang dikirim ke situs lain (termasuk bucket foto), bukan alamat kasus.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];

const nextConfig: NextConfig = {
  // cacheComponents dimatikan: halaman kasus memakai cookie sesi sehingga selalu dinamis,
  // dan notFound() harus menghasilkan HTTP 404 sejak permintaan pertama.
  poweredByHeader: false,
  // "Coba periksa sendiri dengan foto ini" membaca foto kasus contoh asli dari public/ di fungsi server.
  outputFileTracingIncludes: {
    "/api/kasus/*/salin": ["./public/kasus-asli/*.webp"],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{ source: "/:path*", headers: HEADER_KEAMANAN }];
  },
};

export default nextConfig;
