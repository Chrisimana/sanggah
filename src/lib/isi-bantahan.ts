/**
 * Format isi bantahan Penguji di kolom argumen.isi, tanpa kolom baru:
 *   Celah: ...
 *   Penilaian: ...
 *   Keterangan sistem: ...   (hanya jika kode mengubah status)
 * Baris lama tanpa label dibaca sebagai penilaian saja. Aman untuk klien dan server.
 */

export interface IsiBantahan {
  celah: string | null;
  penilaian: string;
  keteranganSistem: string | null;
}

const LABEL = { celah: "Celah: ", penilaian: "Penilaian: ", keterangan: "Keterangan sistem: " } as const;

/** Teks model diratakan menjadi satu baris supaya label tidak bisa dipalsukan lewat baris baru. */
const rata = (t: string) => t.replace(/\s+/g, " ").trim();

export function susunIsiBantahan(b: IsiBantahan): string {
  const baris = [`${LABEL.penilaian}${rata(b.penilaian)}`];
  if (b.celah) baris.unshift(`${LABEL.celah}${rata(b.celah)}`);
  if (b.keteranganSistem) baris.push(`${LABEL.keterangan}${rata(b.keteranganSistem)}`);
  return baris.join("\n");
}

export function pisahIsiBantahan(isi: string): IsiBantahan {
  const baris = isi.split("\n");
  const ambil = (label: string) => {
    const b = baris.find((x) => x.startsWith(label));
    return b ? b.slice(label.length).trim() : null;
  };
  const penilaian = ambil(LABEL.penilaian);
  if (penilaian === null) return { celah: null, penilaian: isi, keteranganSistem: null };
  return { celah: ambil(LABEL.celah), penilaian, keteranganSistem: ambil(LABEL.keterangan) };
}
