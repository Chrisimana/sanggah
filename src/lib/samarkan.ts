/**
 * Deteksi dan penyamaran nomor telepon dan alamat email di teks bebas. Fungsi murni, dipakai di browser
 * (peringatan saat mengetik) dan di server (penyamaran sebelum disimpan dan sebelum dikirim ke AI).
 * Nomor pesanan TIDAK lewat sini: nomor itu dibutuhkan seller di berkas banding dan tidak dikirim ke AI.
 * Angka yang menempel ke huruf (mis. nomor resi "SPXID0123456789") tidak dianggap telepon.
 */
import type { Kasus } from "@/lib/types";

export const TEKS_DISAMARKAN = "[disamarkan]";

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
/** Ponsel Indonesia: +62, 62, atau 0, lalu 8, total 9 sampai 13 digit setelah awalan; boleh dipisah spasi, titik, atau tanda hubung. */
const PONSEL = /(?<![A-Za-z\d+])(?:\+62|62|0)[\s.-]?8\d(?:[\s.-]?\d){6,10}(?![A-Za-z\d])/g;
/** Telepon rumah atau kantor: +62 atau 0, kode area 2 sampai 4 digit (tidak diawali 8), lalu 5 sampai 8 digit. Kurung kode area boleh. */
const TELEPON = /(?<![A-Za-z\d+])(?:\+62[\s.-]?|\(?0)[1-79]\d{1,2}\)?[\s.-]?\d{3,4}[\s.-]?\d{2,4}(?![A-Za-z\d])/g;

const POLA = [EMAIL, PONSEL, TELEPON] as const;

export interface HasilSamarkan {
  teks: string;
  /** Jumlah bagian yang disamarkan. */
  jumlah: number;
}

/** Ganti nomor telepon dan email dengan "[disamarkan]". */
export function samarkanKontak(teks: string): HasilSamarkan {
  let jumlah = 0;
  let hasil = teks;
  for (const pola of POLA) {
    hasil = hasil.replace(pola, () => {
      jumlah++;
      return TEKS_DISAMARKAN;
    });
  }
  return { teks: hasil, jumlah };
}

/** Untuk peringatan di browser: jenis kontak yang terlihat di teks. */
export function deteksiKontak(teks: string): { telepon: boolean; email: boolean } {
  const ada = (p: RegExp) => new RegExp(p.source, p.flags.replace("g", "")).test(teks);
  return { email: ada(EMAIL), telepon: ada(PONSEL) || ada(TELEPON) };
}

/** Kalimat peringatan untuk satu kolom, atau null bila tidak ada yang terdeteksi. */
export function peringatanKontak(teks: string): string | null {
  const { telepon, email } = deteksiKontak(teks);
  if (!telepon && !email) return null;
  const apa = telepon && email ? "nomor telepon dan alamat email" : telepon ? "nomor telepon" : "alamat email";
  return `Teks ini terlihat memuat ${apa}. Bagian itu akan disamarkan menjadi ${TEKS_DISAMARKAN} saat disimpan.`;
}

/** true bila teks sudah memuat hasil penyamaran (dipakai untuk memberi tahu seller di Ruang sidang). */
export const adaYangDisamarkan = (teks: string | null | undefined) => !!teks && teks.includes(TEKS_DISAMARKAN);

/** Nama isian yang memuat teks disamarkan, untuk memberi tahu seller bagian mana yang diubah server. */
export function isianDisamarkan(isian: readonly (readonly [string, string | null | undefined])[]): string[] {
  const hasil: string[] = [];
  for (const [nama, teks] of isian) if (adaYangDisamarkan(teks) && !hasil.includes(nama)) hasil.push(nama);
  return hasil;
}

/** Isian kasus pengguna yang disamarkan server. Kasus contoh selalu kosong. Judul kasus sama dengan nama produk. */
export function isianKasusDisamarkan(kasus: Pick<Kasus, "contoh" | "pesanan" | "alasanPembeli" | "klaimSeller" | "chat">) {
  if (kasus.contoh) return [];
  return isianDisamarkan([
    ["nama produk", kasus.pesanan.produk],
    ["varian", kasus.pesanan.varian],
    ["alasan pembeli", kasus.alasanPembeli],
    ["tuntutan pembeli", kasus.pesanan.tuntutan],
    ["klaim Anda", kasus.klaimSeller],
    ...kasus.chat.map((c) => ["chat", c.isi] as const),
  ]);
}

export const kalimatDisamarkan = (isian: readonly string[]) =>
  `Nomor telepon atau email di ${isian.join(", ")} sudah diganti menjadi ${TEKS_DISAMARKAN} sebelum disimpan. ` +
  "Teks aslinya tidak disimpan dan tidak dikirim ke layanan AI.";
