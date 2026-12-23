import { MAKS_BYTE_FOTO, MAKS_SISI_FOTO } from "@/lib/validasi-gambar";

/**
 * Kecilkan foto di browser: sisi terpanjang maksimal 1600 px, simpan ulang sebagai WebP
 * (JPEG jika browser tidak bisa membuat WebP). Gambar digambar ulang di canvas, sehingga
 * metadata EXIF, termasuk lokasi GPS, tidak ikut. Server tetap memeriksa ulang.
 *
 * Tahap 7A: dua langkah terpisah. muatKeKanvas() menghasilkan kanvas sumber (hanya di memori browser),
 * lalu alat penutup melukis hasil akhirnya, lalu eksporKanvas() membuat berkas yang diunggah.
 * Foto asli (File) tidak pernah dikirim.
 */
export class GalatFoto extends Error {}

const MAKS_BYTE_ASLI = 40 * 1024 * 1024;

export type HasilFoto = { blob: Blob; tipe: "image/webp" | "image/jpeg" };

export async function muatKeKanvas(file: File): Promise<HTMLCanvasElement> {
  if (!file.type.startsWith("image/")) {
    throw new GalatFoto("Berkas ini bukan gambar. Pilih foto JPG, PNG, atau WebP.");
  }
  if (file.size > MAKS_BYTE_ASLI) {
    throw new GalatFoto("Foto terlalu besar untuk diproses (lebih dari 40 MB).");
  }
  let gambar: ImageBitmap;
  try {
    gambar = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new GalatFoto("Foto tidak bisa dibaca browser ini. Pakai JPG, PNG, atau WebP.");
  }
  const skala = Math.min(1, MAKS_SISI_FOTO / Math.max(gambar.width, gambar.height));
  const lebar = Math.max(1, Math.min(MAKS_SISI_FOTO, Math.round(gambar.width * skala)));
  const tinggi = Math.max(1, Math.min(MAKS_SISI_FOTO, Math.round(gambar.height * skala)));
  const kanvas = document.createElement("canvas");
  kanvas.width = lebar;
  kanvas.height = tinggi;
  const ctx = kanvas.getContext("2d");
  if (!ctx) throw new GalatFoto("Browser ini tidak bisa mengolah foto.");
  ctx.drawImage(gambar, 0, 0, lebar, tinggi);
  gambar.close();
  return kanvas;
}

export async function eksporKanvas(kanvas: HTMLCanvasElement): Promise<HasilFoto> {
  const keBlob = (tipe: string, kualitas: number) =>
    new Promise<Blob | null>((selesai) => kanvas.toBlob(selesai, tipe, kualitas));

  for (const tipe of ["image/webp", "image/jpeg"] as const) {
    for (const kualitas of [0.85, 0.75, 0.65, 0.55, 0.45, 0.35]) {
      const blob = await keBlob(tipe, kualitas);
      if (!blob || blob.type !== tipe) break; // tipe ini tidak didukung browser
      if (blob.size <= MAKS_BYTE_FOTO) return { blob, tipe };
    }
  }
  throw new GalatFoto("Foto masih lebih dari 2 MB setelah dikecilkan.");
}
