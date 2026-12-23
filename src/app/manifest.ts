import type { MetadataRoute } from "next";

/** Ikon aplikasi memakai berkas logo apa adanya dari public/logo (tidak digambar ulang). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Sanggah: uji bukti banding retur",
    short_name: "Sanggah",
    description: "Prototipe simulasi untuk menguji bukti banding retur sebelum diajukan.",
    start_url: "/",
    display: "standalone",
    background_color: "#e4e8e3",
    theme_color: "#1d2421",
    icons: [
      { src: "/logo/ikon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/logo/ikon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
