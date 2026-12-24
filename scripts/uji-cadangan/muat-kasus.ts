/**
 * Muat 10 kasus uji untuk uji model cadangan. Masukan (foto) dan kunci dipisah: kasus hanya berisi kategori, jumlah,
 * dan foto; kunci hanya berisi arah yang diterima dan hanya dibaca penilai.
 */
import { readFileSync } from "node:fs";
import { BERKAS_BAWAAN, jenisGambar, muatKasusUji } from "../uji-kasus/muat";
import type { KasusFoto, KunciArah } from "./inti";

export const SHA_KASUS = "7aa7af638f2fd40df107a1a084114477ce81962ca9a9dfd2722d6db30ed45b19";

export function muatKasusCadangan(berkas: string = BERKAS_BAWAAN): { kasus: KasusFoto[]; kunci: KunciArah[]; sha256: string | null; galat: string[] } {
  const cek = muatKasusUji(berkas);
  if (cek.galat.length || cek.sha256 !== SHA_KASUS) {
    return { kasus: [], kunci: [], sha256: cek.sha256, galat: cek.galat.length ? cek.galat : [`sha256 berbeda (${cek.sha256 ?? "-"})`] };
  }
  const kasus: KasusFoto[] = cek.kasus.map(({ masukan: m }) => ({
    kode: m.id,
    kategori: m.kategori,
    jumlah: m.jumlah,
    foto: m.foto.map((f, i) => {
      const b = readFileSync(f.path);
      const j = jenisGambar(b);
      if (j !== "jpeg" && j !== "webp") throw new Error(`${m.id}: foto ${i + 1} bukan JPEG/WebP.`);
      return { nomor: i + 1, jenis: f.jenis, tipeKonten: j === "jpeg" ? ("image/jpeg" as const) : ("image/webp" as const), data: b.toString("base64") };
    }),
  }));
  const kunci: KunciArah[] = cek.kasus.map(({ kunci: k }) => ({ kode: k.id, arah: k.arah ?? [] }));
  return { kasus, kunci, sha256: cek.sha256, galat: [] };
}
