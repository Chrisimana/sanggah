import { PEDOMAN_ARAH, PEDOMAN_BELUM_PASTI } from "@/data/aturan-shopee";
import { SARAN_CEK_KATEGORI } from "@/lib/pesan-ai";
import type { ArahTemuan, KategoriRetur, Kekuatan, StatusSyarat } from "@/lib/types";
import type { IdentitasBarang, PerbandinganFoto } from "./periksa-foto";

/**
 * Arah temuan dan kekuatan kasus DIHITUNG KODE. Model tidak memilih keduanya.
 * Arah dinilai terhadap alasan banding seller, dari perbandingan foto yang juga dihitung kode.
 */

export type { ArahTemuan };

export const LABEL_ARAH: Record<ArahTemuan, string> = {
  mendukung: "Mendukung banding",
  bertentangan: "Bertentangan dengan banding",
  belum_pasti: "Belum pasti",
};

/**
 * Aturan per kategori:
 * - tidak-lengkap, berurutan:
 *   1. ada kelengkapan atau jumlah (foto awal dibanding foto retur) yang jelas berbeda: mendukung (bila bagian itu
 *      bukan yang disebut klaim, seller diberi tahu lewat kalimatKlaim);
 *   2. klaim menyebut bagian tertentu (perbandingan bertanda diklaim) dan semuanya jelas ada: bertentangan, walaupun
 *      bagian lain belum pasti (bagian itu tetap disebutkan lewat kalimatKlaim);
 *   3. klaim menyebut bagian tertentu dan ada yang belum pasti: belum_pasti;
 *   4. klaim kosong atau tidak menyebut bagian tertentu (aturan lama): bertentangan jika semuanya sama; selain itu
 *      belum_pasti.
 *   Bila barangnya jelas berbeda (identitas "berbeda"), arahnya belum_pasti: bagian yang tidak terlihat pada barang lain
 *   tidak bisa dibandingkan, dan seller disarankan memeriksa kategori (lihat kalimatIdentitas).
 * - berbeda-dipakai dengan penilaian identitas: barang berbeda = mendukung; barang sama = aturan kondisi (ada kondisi
 *   berbeda = mendukung, semua kondisi sama = bertentangan, selain itu belum_pasti); identitas belum pasti = belum_pasti.
 * - berbeda-dipakai tanpa penilaian identitas (hasil lama dan kasus contoh): mendukung jika ada kondisi yang berbeda;
 *   bertentangan jika semua kondisi sama; selain itu belum_pasti.
 * - jumlah-dana-salah: jumlah di foto awal dibanding pesanan. Mendukung jika sesuai, bertentangan jika kurang,
 *   belum_pasti jika tidak dapat dihitung (atau lebih dari pesanan).
 * - Tidak ada perbandingan yang relevan: belum_pasti.
 */
export function hitungArah(
  kategori: KategoriRetur,
  perbandingan: PerbandinganFoto[],
  identitas: Pick<IdentitasBarang, "hasil"> | null = null,
): ArahTemuan {
  if (kategori === "jumlah-dana-salah") {
    const baris = perbandingan.filter((p) => p.jenis === "jumlah" && p.bukti_retur === null);
    if (baris.length === 0) return "belum_pasti";
    const b = baris[0];
    if (b.hasil === "tidak_pasti" || b.selisih_pesanan === undefined) return "belum_pasti";
    if (b.selisih_pesanan === 0) return "mendukung";
    if (b.selisih_pesanan < 0) return "bertentangan";
    return "belum_pasti";
  }
  if (kategori === "tidak-lengkap" && identitas?.hasil === "berbeda") return "belum_pasti";
  if (kategori === "berbeda-dipakai" && identitas) {
    if (identitas.hasil === "berbeda") return "mendukung";
    if (identitas.hasil === "tidak_pasti") return "belum_pasti";
  }
  const relevan =
    kategori === "tidak-lengkap"
      ? perbandingan.filter((p) => p.jenis === "kelengkapan" || (p.jenis === "jumlah" && p.bukti_retur !== null))
      : perbandingan.filter((p) => p.jenis === "kondisi");
  if (relevan.length === 0) return "belum_pasti";
  if (relevan.some((p) => p.hasil === "berbeda")) return "mendukung";
  if (kategori === "tidak-lengkap") {
    const klaim = relevan.filter((p) => p.jenis === "kelengkapan" && p.diklaim);
    if (klaim.length) return klaim.every((p) => p.hasil === "sama") ? "bertentangan" : "belum_pasti";
  }
  if (relevan.every((p) => p.hasil === "sama")) return "bertentangan";
  return "belum_pasti";
}

const daftar = (xs: string[]) => [...new Set(xs)].join(", ");

/**
 * Kalimat untuk seller tentang klaim dan foto (kategori tidak lengkap):
 * - klaim tidak menyebut bagian tertentu (atau kosong) dan ada bagian yang jelas tidak terlihat: bagian itu disebutkan;
 * - mendukung tetapi tidak ada bagian yang diklaim yang jelas berbeda: klaim tidak cocok dengan foto;
 * - mendukung, bagian yang diklaim jelas tidak terlihat, dan ada bagian LAIN yang juga jelas tidak terlihat: bagian lain
 *   itu disebutkan (tetap terdeteksi walau tidak disebut klaim);
 * - bertentangan: bagian yang diklaim terlihat, dan bagian lain yang belum pasti disebutkan;
 * - belum_pasti karena bagian yang diklaim belum pasti: bagian itu disebutkan.
 * NULL bila tidak perlu (kategori lain, barang berbeda, atau tidak ada yang perlu disampaikan).
 */
export function kalimatKlaim(
  kategori: KategoriRetur,
  perbandingan: PerbandinganFoto[],
  arah: ArahTemuan,
  identitas: Pick<IdentitasBarang, "hasil"> | null = null,
): string | null {
  if (kategori !== "tidak-lengkap" || identitas?.hasil === "berbeda") return null;
  const kelengkapan = perbandingan.filter((p) => p.jenis === "kelengkapan");
  const klaim = kelengkapan.filter((p) => p.diklaim);
  const bedaLain = kelengkapan.filter((p) => !p.diklaim && p.hasil === "berbeda").map((p) => p.hal);
  if (klaim.length === 0) {
    return bedaLain.length ? `Bagian yang tidak terlihat di foto retur: ${daftar(bedaLain)}.` : null;
  }
  const namaKlaim = daftar(klaim.map((p) => p.hal));
  if (arah === "mendukung") {
    if (klaim.some((p) => p.hasil === "berbeda")) {
      return bedaLain.length ? `Bagian lain yang juga tidak terlihat di foto retur dan tidak disebut di klaim Anda: ${daftar(bedaLain)}.` : null;
    }
    const beda = [
      ...bedaLain.map((h) => `${h} tidak terlihat di foto retur`),
      ...perbandingan.filter((p) => p.jenis === "jumlah" && p.bukti_retur !== null && p.hasil === "berbeda").map((p) => `jumlah ${p.hal} berbeda`),
    ];
    return `Klaim Anda menyebut ${namaKlaim}, tetapi yang berbeda di foto adalah: ${daftar(beda)}. Klaim Anda tidak cocok dengan foto. Periksa lagi klaim Anda sebelum banding.`;
  }
  if (arah === "bertentangan") {
    const ragu = kelengkapan.filter((p) => !p.diklaim && p.hasil === "tidak_pasti").map((p) => p.hal);
    return `Bagian yang disebut di klaim Anda (${namaKlaim}) terlihat di foto retur.${ragu.length ? ` Bagian lain yang belum pasti di foto retur: ${daftar(ragu)}.` : ""}`;
  }
  const ragu = klaim.filter((p) => p.hasil === "tidak_pasti").map((p) => p.hal);
  return ragu.length ? `Bagian yang disebut di klaim Anda belum pasti di foto retur: ${daftar(ragu)}.` : null;
}

/**
 * Kalimat alasan bila ada barang utama atau bagian dari foto packing yang tidak ada di daftar bagian pembaca foto dan
 * ditambahkan kode sebagai belum pasti. NULL bila tidak ada.
 */
export function kalimatTertinggal(perbandingan: PerbandinganFoto[]): string | null {
  const nama = perbandingan.filter((p) => p.ditambahSistem).map((p) => p.hal);
  return nama.length ? `Bagian dari foto packing yang tidak ikut dicari di foto retur, ditambahkan sistem sebagai belum pasti: ${daftar(nama)}.` : null;
}

/** Kalimat pembuka alasan, ditulis kode agar penjelasan model tidak bisa membalik arah. */
export function kalimatArah(kategori: KategoriRetur, arah: ArahTemuan): string {
  if (arah === "belum_pasti") return `Arah temuan belum pasti: ${kecilAwal(PEDOMAN_BELUM_PASTI)}`;
  const teks = PEDOMAN_ARAH[kategori][arah];
  return arah === "mendukung"
    ? `Arah temuan mendukung banding: ${kecilAwal(teks)}`
    : `Arah temuan bertentangan dengan banding: ${kecilAwal(teks)}`;
}

/**
 * Kalimat tambahan alasan bila identitas barang memengaruhi arah. Kategori tidak lengkap dengan barang berbeda:
 * seller disarankan memeriksa kategori kasus. NULL bila tidak perlu.
 */
export function kalimatIdentitas(kategori: KategoriRetur, identitas: Pick<IdentitasBarang, "hasil"> | null): string | null {
  if (kategori === "tidak-lengkap" && identitas?.hasil === "berbeda") {
    return SARAN_CEK_KATEGORI;
  }
  return null;
}

const kecilAwal = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/**
 * Kekuatan kasus:
 * - Lemah jika arah bertentangan.
 * - Perlu bukti jika ada syarat yang Kurang atau Tidak jelas, atau arah belum pasti.
 * - Kuat jika semua syarat Terpenuhi dan arah mendukung.
 * Semua syarat pada daftar aturan Shopee dianggap wajib.
 */
export function hitungKekuatan(arah: ArahTemuan, statusSyarat: StatusSyarat[]): Kekuatan {
  if (arah === "bertentangan") return "Lemah";
  if (arah === "belum_pasti") return "Perlu bukti";
  if (statusSyarat.length === 0 || statusSyarat.some((s) => s !== "Terpenuhi")) return "Perlu bukti";
  return "Kuat";
}
