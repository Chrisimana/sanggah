import { z } from "zod";

/**
 * Alat bantu bersama untuk jawaban model:
 * - potongTeksPanjang: teks yang melebihi batas panjang skema dipotong kode, bukan membuat seluruh jawaban ditolak.
 * - KumpulanGalat: galat validasi berkode. Pesan lengkap hanya dikirim balik ke model untuk perbaikan; yang disimpan
 *   di langkah agen hanya kode galat dan nama bagian (dipendekkan), tanpa teks panjang dari model.
 */

type SkemaJson = {
  type?: string | string[];
  maxLength?: number;
  properties?: Record<string, SkemaJson>;
  items?: SkemaJson;
  anyOf?: SkemaJson[];
};

const TANDA_POTONG = "…";

/** Potong satu teks agar panjangnya <= maks, di batas kata bila memungkinkan, dengan tanda "…". */
export function potongTeks(teks: string, maks: number): string {
  const bersih = teks.trim();
  if (bersih.length <= maks) return bersih;
  const ruang = Math.max(1, maks - TANDA_POTONG.length);
  const kasar = bersih.slice(0, ruang);
  const spasi = kasar.lastIndexOf(" ");
  const potongan = spasi >= ruang * 0.6 ? kasar.slice(0, spasi) : kasar;
  return `${potongan.trimEnd()}${TANDA_POTONG}`;
}

function telusuri(nilai: unknown, skema: SkemaJson | undefined, jalur: string, dipotong: string[]): unknown {
  if (!skema) return nilai;
  if (typeof nilai === "string" && typeof skema.maxLength === "number" && nilai.trim().length > skema.maxLength) {
    dipotong.push(jalur || "jawaban");
    return potongTeks(nilai, skema.maxLength);
  }
  if (Array.isArray(nilai)) return nilai.map((v, i) => telusuri(v, skema.items, `${jalur}.${i}`, dipotong));
  if (nilai && typeof nilai === "object" && skema.properties) {
    const keluar: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(nilai)) keluar[k] = telusuri(v, skema.properties[k], jalur ? `${jalur}.${k}` : k, dipotong);
    return keluar;
  }
  if (skema.anyOf) {
    for (const s of skema.anyOf) {
      const sebelum = dipotong.length;
      const hasil = telusuri(nilai, s, jalur, dipotong);
      if (dipotong.length > sebelum || hasil !== nilai) return hasil;
    }
  }
  return nilai;
}

const cacheSkema = new WeakMap<z.ZodType, SkemaJson>();

/**
 * Potong semua teks yang melebihi maxLength pada skema Zod. Bentuk lain (enum, jumlah isi, wajib) tetap diperiksa
 * Zod sesudahnya. Mengembalikan nilai baru dan daftar jalur yang dipotong.
 */
export function potongTeksPanjang(mentah: unknown, skema: z.ZodType): { nilai: unknown; dipotong: string[] } {
  let json = cacheSkema.get(skema);
  if (!json) {
    json = z.toJSONSchema(skema, { unrepresentable: "any" }) as SkemaJson;
    cacheSkema.set(skema, json);
  }
  const dipotong: string[] = [];
  return { nilai: telusuri(mentah, json, "", dipotong), dipotong };
}

// ---------- Galat berkode ----------

export interface GalatBerkode {
  kode: string;
  /** Nama bagian, nomor bukti, atau kode argumen. Dipendekkan sebelum disimpan. */
  bagian?: string;
}

export class KumpulanGalat {
  private readonly daftar: { kode: string; bagian?: string; pesan: string }[] = [];

  tambah(kode: string, pesan: string, bagian?: string) {
    this.daftar.push({ kode, pesan, ...(bagian ? { bagian } : {}) });
  }

  get ada() {
    return this.daftar.length > 0;
  }

  /** Pesan lengkap untuk dikirim balik ke model (unik, urutan tetap). */
  pesan(): string[] {
    return [...new Set(this.daftar.map((g) => g.pesan))];
  }

  kode(): GalatBerkode[] {
    const lihat = new Set<string>();
    const hasil: GalatBerkode[] = [];
    for (const g of this.daftar) {
      const k = `${g.kode}|${g.bagian ?? ""}`;
      if (lihat.has(k)) continue;
      lihat.add(k);
      hasil.push(g.bagian ? { kode: g.kode, bagian: g.bagian } : { kode: g.kode });
    }
    return hasil;
  }
}

/** Galat Zod menjadi galat berkode: kode "format", bagian = jalur skema (bukan teks model). */
export function galatZod(issues: readonly { path: PropertyKey[]; message: string }[], k: KumpulanGalat, batas = 8) {
  for (const i of issues.slice(0, batas)) {
    const jalur = i.path.map(String).join(".") || "jawaban";
    k.tambah("format", `${jalur}: ${i.message}`, jalur);
  }
}

const PANJANG_BAGIAN = 40;
const PANJANG_RINGKASAN = 300;

/**
 * Ringkasan untuk langkah agen: "kode(bagian); kode". Nama bagian dipendekkan sampai 40 karakter dan seluruh
 * ringkasan sampai 300 karakter, jadi tidak ada teks panjang dari model yang tersimpan.
 */
export function ringkasGalat(galat: readonly GalatBerkode[]): string {
  const bagian = galat.map((g) => (g.bagian ? `${g.kode}(${potongTeks(g.bagian.replace(/[\r\n]+/g, " "), PANJANG_BAGIAN)})` : g.kode));
  return potongTeks(bagian.join("; "), PANJANG_RINGKASAN);
}
