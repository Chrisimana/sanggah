import { LABEL_JENIS_FOTO, type JenisFoto } from "./types";

/**
 * Nama bukti tanpa pengulangan. Judul "Foto packing saat dikirim" sudah memuat jenis "Foto packing",
 * jadi ditulis judulnya saja; judul yang sama dengan jenis ditulis jenisnya saja.
 */
const rata = (t: string) => t.replace(/\s+/g, " ").trim().toLowerCase();

/** true bila teks tambahan sudah termuat di teks utama (atau kosong), sehingga tidak perlu ditulis lagi. */
export function sudahTermuat(utama: string, tambahan: string | null | undefined): boolean {
  const t = rata(tambahan ?? "").replace(/[.]$/, "");
  return t === "" || rata(utama).includes(t);
}

export function namaBukti(jenis: JenisFoto, judul: string): string {
  const label = LABEL_JENIS_FOTO[jenis];
  const j = judul.replace(/\s+/g, " ").trim();
  if (sudahTermuat(j, label)) return j || label;
  if (sudahTermuat(label, j)) return label;
  return `${label}: ${j}`;
}
