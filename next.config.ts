import type { NextConfig } from "next";
import { susunCsp } from "./src/lib/csp";

/**
 * Header keamanan untuk semua halaman dan API. CSP disusun di src/lib/csp.ts: script, gambar, dan koneksi dibatasi ke
 * situs ini dan origin bucket foto (URL baca bertanda tangan dan unggah PUT langsung ke bucket).
 */
const HEADER_KEAMANAN = [
  {
    key: "Content-Security-Policy",
    value: susunCsp({ dev: process.env.NODE_ENV === "development", storageEndpoint: process.env.STORAGE_ENDPOINT }),
  },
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
