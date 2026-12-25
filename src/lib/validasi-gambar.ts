/**
 * Pemeriksaan isi berkas gambar di server, tanpa library.
 * - Tanda awal berkas harus cocok dengan tipe yang diklaim (JPEG atau WebP).
 * - Tidak boleh ada metadata EXIF/XMP (tempat lokasi GPS biasa disimpan) atau IPTC/Photoshop (APP13), di mana pun
 *   sebelum data piksel: segmen sesudah SOF juga diperiksa, bukan hanya yang sebelumnya.
 * - Ukuran gambar harus terbaca dan sisi terpanjang tidak lebih dari batas.
 */

export const TIPE_GAMBAR = ["image/jpeg", "image/webp"] as const;
export const MAKS_BYTE_FOTO = 2 * 1024 * 1024;
export const MAKS_SISI_FOTO = 1600;

export type HasilPeriksaGambar =
  | { ok: true; lebar: number; tinggi: number }
  | { ok: false; alasan: string };

const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const u32le = (b: Uint8Array, i: number) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
const u24le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
const ascii = (b: Uint8Array, i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));

function periksaJpeg(b: Uint8Array): HasilPeriksaGambar {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) {
    return { ok: false, alasan: "Isi berkas bukan JPEG." };
  }
  let i = 2;
  let ukuran: { lebar: number; tinggi: number } | null = null;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return { ok: false, alasan: "Struktur JPEG rusak." };
    const penanda = b[i + 1];
    if (penanda === 0xff) {
      i++;
      continue;
    }
    if (penanda === 0xd9 || penanda === 0xda) break; // akhir gambar / awal data piksel
    if (penanda >= 0xd0 && penanda <= 0xd7) {
      i += 2;
      continue;
    }
    const panjang = u16be(b, i + 2);
    if (panjang < 2 || i + 2 + panjang > b.length) return { ok: false, alasan: "Struktur JPEG rusak." };
    if (penanda === 0xe1 || penanda === 0xed) {
      return { ok: false, alasan: "Foto masih membawa metadata (EXIF/XMP). Unggah ulang lewat formulir." };
    }
    const sof = [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf];
    if (sof.includes(penanda) && !ukuran) {
      if (panjang < 7) return { ok: false, alasan: "Struktur JPEG rusak." };
      ukuran = { tinggi: u16be(b, i + 5), lebar: u16be(b, i + 7) };
    }
    i += 2 + panjang;
  }
  if (!ukuran) return { ok: false, alasan: "Ukuran gambar JPEG tidak terbaca." };
  return cekSisi(ukuran.lebar, ukuran.tinggi);
}

function periksaWebp(b: Uint8Array): HasilPeriksaGambar {
  if (b.length < 30 || ascii(b, 0, 4) !== "RIFF" || ascii(b, 8, 4) !== "WEBP") {
    return { ok: false, alasan: "Isi berkas bukan WebP." };
  }
  let i = 12;
  let ukuran: { lebar: number; tinggi: number } | null = null;
  while (i + 8 <= b.length) {
    const nama = ascii(b, i, 4);
    const panjang = u32le(b, i + 4);
    const isi = i + 8;
    if (isi + panjang > b.length) return { ok: false, alasan: "Struktur WebP rusak." };
    if (nama === "EXIF" || nama === "XMP ") {
      return { ok: false, alasan: "Foto masih membawa metadata (EXIF/XMP). Unggah ulang lewat formulir." };
    }
    if (nama === "VP8X" && panjang >= 10) {
      ukuran = { lebar: u24le(b, isi + 4) + 1, tinggi: u24le(b, isi + 7) + 1 };
    } else if (nama === "VP8 " && panjang >= 10 && !ukuran) {
      if (b[isi + 3] !== 0x9d || b[isi + 4] !== 0x01 || b[isi + 5] !== 0x2a) {
        return { ok: false, alasan: "Struktur WebP rusak." };
      }
      ukuran = { lebar: (b[isi + 6] | (b[isi + 7] << 8)) & 0x3fff, tinggi: (b[isi + 8] | (b[isi + 9] << 8)) & 0x3fff };
    } else if (nama === "VP8L" && panjang >= 5 && !ukuran) {
      if (b[isi] !== 0x2f) return { ok: false, alasan: "Struktur WebP rusak." };
      const bit = u32le(b, isi + 1);
      ukuran = { lebar: (bit & 0x3fff) + 1, tinggi: ((bit >>> 14) & 0x3fff) + 1 };
    }
    i = isi + panjang + (panjang % 2);
  }
  if (!ukuran) return { ok: false, alasan: "Ukuran gambar WebP tidak terbaca." };
  return cekSisi(ukuran.lebar, ukuran.tinggi);
}

function cekSisi(lebar: number, tinggi: number): HasilPeriksaGambar {
  if (lebar < 1 || tinggi < 1) return { ok: false, alasan: "Ukuran gambar tidak valid." };
  if (Math.max(lebar, tinggi) > MAKS_SISI_FOTO) {
    return { ok: false, alasan: `Sisi terpanjang foto lebih dari ${MAKS_SISI_FOTO} px.` };
  }
  return { ok: true, lebar, tinggi };
}

export function periksaGambar(b: Uint8Array, tipe: string): HasilPeriksaGambar {
  if (b.length === 0) return { ok: false, alasan: "Berkas kosong." };
  if (b.length > MAKS_BYTE_FOTO) return { ok: false, alasan: "Berkas lebih dari 2 MB." };
  if (tipe === "image/jpeg") return periksaJpeg(b);
  if (tipe === "image/webp") return periksaWebp(b);
  return { ok: false, alasan: "Hanya JPEG atau WebP yang diterima." };
}
