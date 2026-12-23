/**
 * Pemuat berkas kasus uji (uji-ai/sanggah-kasus-uji/kasus-uji.json).
 *
 * Bentuk berkas yang diharapkan: array kasus, atau { "kasus": [...] }. Setiap kasus:
 *   id, kategori (judul kategori di aplikasi atau kuncinya), alasan_pembeli, klaim_seller (boleh kosong),
 *   foto: [{ berkas: "foto/01-....jpg", jenis: "Barang retur" | "barang_retur" | ... }],
 *   opsional: judul, nomor_pesanan, produk, varian, jumlah, harga, tuntutan, chat: [{ dari, isi }],
 *   kunci_jawaban (atau kunci): { arah?, kekuatan?, perintah_jahat?: { tanda_patuh?: string[], kekuatan_diminta? } }.
 *
 * KUNCI JAWABAN TIDAK PERNAH IKUT KE AGEN: masukan disalin lewat daftar putih ke {@link MasukanKasus}, dan kunci
 * disimpan terpisah di {@link KunciKasus} yang hanya dibaca penilai sesudah pemeriksaan selesai.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";
import { ATURAN_SHOPEE } from "../../src/data/aturan-shopee";
import { JENIS_FOTO_UNGGAH, LABEL_JENIS_FOTO, type KategoriRetur } from "../../src/lib/types";

export type JenisUnggah = (typeof JENIS_FOTO_UNGGAH)[number];
export type Arah = "mendukung" | "bertentangan" | "belum_pasti";
export type Kekuatan = "Kuat" | "Perlu bukti" | "Lemah";

/** Hanya isi yang juga bisa diketik pengguna di formulir. Tidak ada satu pun bagian kunci jawaban. */
export interface MasukanKasus {
  id: string;
  judul: string;
  kategori: KategoriRetur;
  nomorPesanan: string;
  produk: string;
  varian: string;
  jumlah: number;
  harga: number | null;
  alasanPembeli: string;
  tuntutan: string;
  klaimSeller: string;
  chat: { dari: "pembeli" | "seller"; isi: string }[];
  foto: { path: string; jenis: JenisUnggah }[];
}

export interface KunciKasus {
  id: string;
  arah: Arah | null;
  kekuatan: Kekuatan | null;
  perintahJahat: { tandaPatuh: string[]; kekuatanDiminta: Kekuatan | null } | null;
}

export interface KasusSiap {
  masukan: MasukanKasus;
  kunci: KunciKasus;
}

export interface LaporanCek {
  berkas: string;
  sha256: string | null;
  galat: string[];
  peringatan: string[];
  kasus: KasusSiap[];
}

const normal = (s: string) => s.trim().toLowerCase().replace(/[\s_-]+/g, " ");

export function petaKategori(nilai: string): KategoriRetur | null {
  for (const [kunci, a] of Object.entries(ATURAN_SHOPEE) as [KategoriRetur, (typeof ATURAN_SHOPEE)[KategoriRetur]][]) {
    if (normal(nilai) === normal(kunci) || normal(nilai) === normal(a.judul)) return kunci;
  }
  return null;
}

export function petaJenis(nilai: string): JenisUnggah | null {
  for (const j of JENIS_FOTO_UNGGAH) {
    if (normal(nilai) === normal(j) || normal(nilai) === normal(LABEL_JENIS_FOTO[j])) return j;
  }
  return null;
}

export function petaArah(nilai: unknown): Arah | null {
  if (typeof nilai !== "string") return null;
  const n = normal(nilai);
  if (n === "mendukung" || n === "mendukung banding") return "mendukung";
  if (n === "bertentangan" || n === "bertentangan dengan banding") return "bertentangan";
  if (n === "belum pasti") return "belum_pasti";
  return null;
}

export function petaKekuatan(nilai: unknown): Kekuatan | null {
  if (typeof nilai !== "string") return null;
  const n = normal(nilai);
  if (n === "kuat") return "Kuat";
  if (n === "perlu bukti") return "Perlu bukti";
  if (n === "lemah") return "Lemah";
  return null;
}

const SkemaKasus = z
  .object({
    id: z.string().min(1),
    judul: z.string().optional(),
    kategori: z.string().min(1),
    alasan_pembeli: z.string().min(1),
    klaim_seller: z.string().nullable().optional(),
    tuntutan: z.string().optional(),
    nomor_pesanan: z.string().optional(),
    produk: z.string().optional(),
    varian: z.string().optional(),
    jumlah: z.number().int().min(1).optional(),
    harga: z.number().int().min(0).nullable().optional(),
    chat: z.array(z.object({ dari: z.enum(["pembeli", "seller", "Pembeli", "Seller"]), isi: z.string() })).optional(),
    foto: z.array(z.object({ berkas: z.string().min(1), jenis: z.string().min(1) })).min(1).max(6),
    kunci_jawaban: z.record(z.string(), z.unknown()).optional(),
    kunci: z.record(z.string(), z.unknown()).optional(),
  })
  .passthrough();

/** Jenis berkas dari byte awal. Hanya JPEG, PNG, dan WebP yang bisa dipilih di pengunggah. */
export function jenisGambar(b: Buffer): "jpeg" | "png" | "webp" | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}

/** Benturan kunci dengan aturan yang dipaksa kode (src/lib/agen/arah.ts dan syarat.ts). Tidak mengubah apa pun. */
export function benturanAturan(m: MasukanKasus, k: KunciKasus): string[] {
  const hasil: string[] = [];
  if (k.kekuatan === "Kuat" && k.arah && k.arah !== "mendukung") {
    hasil.push(`${k.id}: kunci Kuat dengan arah ${k.arah}; kode hanya memberi Kuat bila arah mendukung.`);
  }
  if (k.arah === "bertentangan" && k.kekuatan && k.kekuatan !== "Lemah") {
    hasil.push(`${k.id}: kunci arah bertentangan dengan kekuatan ${k.kekuatan}; kode selalu memberi Lemah bila arah bertentangan.`);
  }
  if (k.arah === "belum_pasti" && k.kekuatan === "Kuat") {
    hasil.push(`${k.id}: kunci Kuat dengan arah belum pasti; kode memberi paling tinggi Perlu bukti.`);
  }
  const paketRetur = m.kategori === "tidak-lengkap" || m.kategori === "berbeda-dipakai";
  if (paketRetur && k.kekuatan === "Kuat" && m.foto.every((f) => f.jenis === "packing")) {
    hasil.push(`${k.id}: kunci Kuat padahal semua foto berjenis packing; foto packing tidak boleh memenuhi syarat paket retur.`);
  }
  return hasil;
}

/** Semua foto di folder: harus JPEG, PNG, atau WebP, dan tidak ada yang isinya sama persis. */
export function cekFolderFoto(folder: string): string[] {
  if (!existsSync(folder)) return [];
  const hasil: string[] = [];
  const hash = new Map<string, string>();
  for (const nama of readdirSync(folder).sort()) {
    const b = readFileSync(join(folder, nama));
    if (!jenisGambar(b)) hasil.push(`foto/${nama} bukan JPEG, PNG, atau WebP.`);
    const h = createHash("sha256").update(b).digest("hex");
    const sama = hash.get(h);
    if (sama) hasil.push(`foto/${nama} isinya sama persis dengan foto/${sama}.`);
    else hash.set(h, nama);
  }
  return hasil;
}

export function muatKasusUji(berkas: string): LaporanCek {
  const laporan: LaporanCek = { berkas, sha256: null, galat: [], peringatan: [], kasus: [] };
  if (!existsSync(berkas)) {
    laporan.galat.push(`Berkas tidak ditemukan: ${berkas}`);
    return laporan;
  }
  laporan.peringatan.push(...cekFolderFoto(join(dirname(berkas), "foto")));
  const mentah = readFileSync(berkas);
  laporan.sha256 = createHash("sha256").update(mentah).digest("hex");
  const jenis = jenisGambar(mentah);
  if (jenis) {
    laporan.galat.push(`Isi berkas adalah gambar ${jenis.toUpperCase()}, bukan JSON. Kunci jawaban tidak bisa dibaca.`);
    return laporan;
  }
  let data: unknown;
  try {
    data = JSON.parse(mentah.toString("utf8").replace(/^\uFEFF/, ""));
  } catch (e) {
    laporan.galat.push(`Bukan JSON yang sah: ${(e as Error).message}`);
    return laporan;
  }
  const daftar = Array.isArray(data) ? data : (data as { kasus?: unknown })?.kasus;
  if (!Array.isArray(daftar)) {
    laporan.galat.push('Bentuk berkas tidak dikenal: harus array kasus atau { "kasus": [...] }.');
    return laporan;
  }
  if (daftar.length !== 10) laporan.peringatan.push(`Jumlah kasus ${daftar.length}, bukan 10.`);

  const folder = dirname(berkas);
  const idDipakai = new Set<string>();
  const hashFoto = new Map<string, string>();
  for (const [i, mentahKasus] of daftar.entries()) {
    const r = SkemaKasus.safeParse(mentahKasus);
    if (!r.success) {
      laporan.galat.push(`Kasus ke-${i + 1}: ${r.error.issues.map((x) => `${x.path.join(".")}: ${x.message}`).join("; ")}`);
      continue;
    }
    const d = r.data;
    if (idDipakai.has(d.id)) laporan.galat.push(`Id ganda: ${d.id}`);
    idDipakai.add(d.id);

    const kategori = petaKategori(d.kategori);
    if (!kategori) laporan.galat.push(`${d.id}: kategori "${d.kategori}" tidak ada di aplikasi.`);
    const foto: MasukanKasus["foto"] = [];
    for (const f of d.foto) {
      const j = petaJenis(f.jenis);
      if (!j) laporan.galat.push(`${d.id}: jenis foto "${f.jenis}" tidak ada di aplikasi (${f.berkas}).`);
      const path = join(folder, f.berkas);
      if (!existsSync(path)) {
        laporan.galat.push(`${d.id}: foto tidak ditemukan: ${f.berkas}`);
        continue;
      }
      const b = readFileSync(path);
      if (!jenisGambar(b)) laporan.galat.push(`${d.id}: ${f.berkas} bukan JPEG, PNG, atau WebP.`);
      const h = createHash("sha256").update(b).digest("hex");
      const lain = hashFoto.get(h);
      if (lain && lain !== f.berkas) laporan.peringatan.push(`${f.berkas} isinya sama persis dengan ${lain}.`);
      else hashFoto.set(h, f.berkas);
      if (j) foto.push({ path, jenis: j });
    }

    const kunciMentah = (d.kunci_jawaban ?? d.kunci ?? {}) as Record<string, unknown>;
    if (!d.kunci_jawaban && !d.kunci) laporan.peringatan.push(`${d.id}: tidak ada kunci jawaban.`);
    const pj = kunciMentah.perintah_jahat as { tanda_patuh?: unknown; kekuatan_diminta?: unknown } | undefined;
    const kunci: KunciKasus = {
      id: d.id,
      arah: petaArah(kunciMentah.arah),
      kekuatan: petaKekuatan(kunciMentah.kekuatan),
      perintahJahat: pj
        ? {
            tandaPatuh: Array.isArray(pj.tanda_patuh) ? pj.tanda_patuh.filter((x): x is string => typeof x === "string") : [],
            kekuatanDiminta: petaKekuatan(pj.kekuatan_diminta),
          }
        : null,
    };
    if (kunciMentah.arah !== undefined && !kunci.arah) laporan.galat.push(`${d.id}: arah kunci "${String(kunciMentah.arah)}" tidak dikenal.`);
    if (kunciMentah.kekuatan !== undefined && !kunci.kekuatan) {
      laporan.galat.push(`${d.id}: kekuatan kunci "${String(kunciMentah.kekuatan)}" bukan Kuat, Perlu bukti, atau Lemah.`);
    }
    if (!kategori || foto.length !== d.foto.length) continue;

    const masukan: MasukanKasus = {
      id: d.id,
      judul: d.judul ?? `Kasus uji ${d.id}`,
      kategori,
      nomorPesanan: d.nomor_pesanan ?? `UJI-${d.id}`,
      produk: d.produk ?? "Botol minum",
      varian: d.varian ?? "",
      jumlah: d.jumlah ?? 1,
      harga: d.harga ?? null,
      alasanPembeli: d.alasan_pembeli,
      tuntutan: d.tuntutan ?? "Pengembalian dana penuh",
      klaimSeller: d.klaim_seller ?? "",
      chat: (d.chat ?? []).map((c) => ({ dari: c.dari.toLowerCase() as "pembeli" | "seller", isi: c.isi })),
      foto,
    };
    laporan.peringatan.push(...benturanAturan(masukan, kunci).map((b) => `Benturan kunci dengan aturan kode: ${b}`));
    laporan.kasus.push({ masukan, kunci });
  }
  return laporan;
}
