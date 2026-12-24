import type { JenisFoto, KategoriRetur } from "@/lib/types";

/**
 * Status baca foto pada satu pemeriksaan AI (fungsi murni, aman untuk klien dan pengujian).
 * "belum_dibaca" = foto sah yang tidak punya hasil baca pada pemeriksaan itu. Ini BERBEDA dari
 * "tidak_terbaca" (foto sudah dibaca, tetapi isinya tidak bisa dikenali).
 */

/** Foto awal: diambil seller sebelum barang dikirim. */
export const JENIS_FOTO_AWAL: ReadonlySet<JenisFoto> = new Set(["packing", "label_resi"]);
/** Foto retur: kondisi barang saat paket retur diterima seller. */
export const JENIS_FOTO_RETUR: ReadonlySet<JenisFoto> = new Set(["barang_retur"]);

export type KualitasBaca = "jelas" | "kurang_jelas" | "tidak_terbaca";
export type StatusBaca = KualitasBaca | "belum_dibaca";

export const LABEL_STATUS_BACA: Record<StatusBaca, string> = {
  jelas: "Jelas",
  kurang_jelas: "Kurang jelas",
  tidak_terbaca: "Tidak terbaca",
  belum_dibaca: "Belum dibaca",
};

export interface FotoBaca {
  nomor: number;
  jenis: JenisFoto;
  /** null jika foto itu tidak punya hasil baca pada pemeriksaan ini. */
  kualitas: KualitasBaca | null;
}

export function statusBaca(f: Pick<FotoBaca, "kualitas">): StatusBaca {
  return f.kualitas ?? "belum_dibaca";
}

/** Gabungkan daftar foto sah dengan hasil baca. Foto tanpa hasil baca berstatus belum dibaca. */
export function gabungFotoBaca(
  bukti: { nomor: number; jenis: JenisFoto }[],
  temuan: { nomor: number; kualitas: KualitasBaca }[],
): FotoBaca[] {
  const kualitas = new Map(temuan.map((t) => [t.nomor, t.kualitas]));
  return bukti.map((b) => ({ nomor: b.nomor, jenis: b.jenis, kualitas: kualitas.get(b.nomor) ?? null }));
}

export function nomorBelumDibaca(foto: FotoBaca[]): number[] {
  return foto.filter((f) => f.kualitas === null).map((f) => f.nomor);
}

const daftarB = (n: number[]) => n.map((x) => `B${x}`).join(", ");

/**
 * Kelompok foto untuk perbandingan (tahap 7H). Perbandingan barang butuh foto packing (barang sebelum dikirim) DAN foto
 * barang retur (barang sesudah dikembalikan). Foto label resi tidak memperlihatkan barang, jadi tidak menggantikan foto
 * packing untuk perbandingan.
 * - banding: ada foto packing dan foto barang retur; pembaca foto membandingkan keduanya.
 * - tanpa_retur, tanpa_packing, tanpa_keduanya: pembaca foto hanya membaca setiap foto (permintaan dan skema kecil).
 */
export type ModeBaca = "banding" | "tanpa_retur" | "tanpa_packing" | "tanpa_keduanya";

export function modeBaca(jenis: Iterable<JenisFoto>): ModeBaca {
  const ada = new Set(jenis);
  const packing = ada.has("packing");
  const retur = [...ada].some((j) => JENIS_FOTO_RETUR.has(j));
  return packing && retur ? "banding" : packing ? "tanpa_retur" : retur ? "tanpa_packing" : "tanpa_keduanya";
}

/**
 * Kategori yang arahnya dihitung dari perbandingan foto packing dengan foto barang retur. Kategori jumlah barang atau
 * dana salah membandingkan jumlah di foto packing dengan pesanan, jadi tidak membutuhkan foto barang retur.
 */
export function perluFotoRetur(kategori: KategoriRetur): boolean {
  return kategori !== "jumlah-dana-salah";
}

/** Foto yang belum ada dan dibutuhkan kategori ini untuk menghitung arah. Dipakai pemberitahuan sebelum Periksa bukti. */
export function fotoPembandingKurang(kategori: KategoriRetur, jenis: Iterable<JenisFoto>): { packing: boolean; retur: boolean } {
  const ada = [...jenis];
  return {
    packing: !ada.includes("packing"),
    retur: perluFotoRetur(kategori) && !ada.some((j) => JENIS_FOTO_RETUR.has(j)),
  };
}

/**
 * Kalimat alasan (disusun kode) bila foto pembanding yang dibutuhkan kategori ini belum ada, sehingga arah temuan dihitung
 * "belum pasti". NULL bila foto pembanding lengkap untuk kategori ini.
 */
export function kalimatTanpaPembanding(kategori: KategoriRetur, jenis: Iterable<JenisFoto>): string | null {
  const k = fotoPembandingKurang(kategori, jenis);
  if (k.packing && k.retur) {
    return "Belum ada foto packing dan foto barang retur, jadi barang sebelum dikirim dan sesudah dikembalikan belum bisa dibandingkan. Arah temuan dihitung belum pasti. Unggah kedua foto itu lalu periksa ulang.";
  }
  if (k.retur) {
    return "Belum ada foto barang retur untuk dibandingkan dengan foto packing, jadi arah temuan dihitung belum pasti. Unggah foto barang retur saat paket retur diterima, lalu periksa ulang.";
  }
  if (k.packing) {
    return kategori === "jumlah-dana-salah"
      ? "Belum ada foto packing untuk menghitung jumlah barang saat dikemas, jadi arah temuan dihitung belum pasti. Unggah foto packing lalu periksa ulang."
      : "Belum ada foto packing sebagai pembanding foto barang retur, jadi arah temuan dihitung belum pasti. Unggah foto packing lalu periksa ulang.";
  }
  return null;
}

/**
 * Alasan perbandingan foto kosong, disusun kode dari status baca. Dipakai di langkah agen, tampilan,
 * dan masukan Pembela/Penguji.
 */
export function alasanTanpaPerbandingan(foto: FotoBaca[]): string {
  const awal = foto.filter((f) => f.jenis === "packing");
  const retur = foto.filter((f) => JENIS_FOTO_RETUR.has(f.jenis));
  if (awal.length === 0 && retur.length === 0) return "Belum ada foto packing dan foto barang retur untuk dibandingkan.";
  if (awal.length === 0) return "Belum ada foto awal (foto packing) sebagai pembanding foto barang retur.";
  if (retur.length === 0) return "Belum ada foto barang retur untuk dibandingkan dengan foto packing.";
  const alasan: string[] = [];
  const cek = (kelompok: FotoBaca[], nama: string) => {
    const bisa = kelompok.filter((f) => f.kualitas === "jelas" || f.kualitas === "kurang_jelas");
    if (bisa.length) return true;
    const belum = kelompok.filter((f) => f.kualitas === null).map((f) => f.nomor);
    const tidak = kelompok.filter((f) => f.kualitas === "tidak_terbaca").map((f) => f.nomor);
    if (belum.length) alasan.push(`${nama} ${daftarB(belum)} belum dibaca pada pemeriksaan ini.`);
    if (tidak.length) alasan.push(`${nama} ${daftarB(tidak)} tidak terbaca.`);
    return false;
  };
  const awalBisa = cek(awal, "Foto awal");
  const returBisa = cek(retur, "Foto retur");
  if (awalBisa && returBisa) {
    return `Pembaca foto tidak menemukan bagian barang yang bisa dibandingkan antara foto awal (${daftarB(awal.map((f) => f.nomor))}) dan foto retur (${daftarB(retur.map((f) => f.nomor))}).`;
  }
  return alasan.join(" ");
}

/** Ada foto packing dan foto retur yang terbaca (jelas atau kurang jelas), jadi perbandingan wajib dicoba. */
export function perbandinganWajib(foto: FotoBaca[]): boolean {
  const terbaca = (f: FotoBaca) => f.kualitas === "jelas" || f.kualitas === "kurang_jelas";
  return foto.some((f) => f.jenis === "packing" && terbaca(f)) && foto.some((f) => JENIS_FOTO_RETUR.has(f.jenis) && terbaca(f));
}
