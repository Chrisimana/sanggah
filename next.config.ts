import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // cacheComponents dimatikan: halaman kasus memakai cookie sesi sehingga selalu dinamis,
  // dan notFound() harus menghasilkan HTTP 404 sejak permintaan pertama.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
