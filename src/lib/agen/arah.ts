import { PEDOMAN_ARAH, PEDOMAN_BELUM_PASTI } from "@/data/aturan-shopee";
import type { ArahTemuan, KategoriRetur, Kekuatan, StatusSyarat } from "@/lib/types";
import type { PerbandinganFoto } from "./periksa-foto";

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
 * - tidak-lengkap: mendukung jika ada kelengkapan atau jumlah (foto awal dibanding foto retur) yang berbeda;
 *   bertentangan jika semuanya sama; selain itu belum_pasti.
 * - berbeda-dipakai: mendukung jika ada kondisi yang berbeda; bertentangan jika semua kondisi sama;
 *   selain itu belum_pasti.
 * - jumlah-dana-salah: jumlah di foto awal dibanding pesanan. Mendukung jika sesuai, bertentangan jika kurang,
 *   belum_pasti jika tidak dapat dihitung (atau lebih dari pesanan).
 * - Tidak ada perbandingan yang relevan: belum_pasti.
 */
export function hitungArah(kategori: KategoriRetur, perbandingan: PerbandinganFoto[]): ArahTemuan {
  if (kategori === "jumlah-dana-salah") {
    const baris = perbandingan.filter((p) => p.jenis === "jumlah" && p.bukti_retur === null);
    if (baris.length === 0) return "belum_pasti";
    const b = baris[0];
    if (b.hasil === "tidak_pasti" || b.selisih_pesanan === undefined) return "belum_pasti";
    if (b.selisih_pesanan === 0) return "mendukung";
    if (b.selisih_pesanan < 0) return "bertentangan";
    return "belum_pasti";
  }
  const relevan =
    kategori === "tidak-lengkap"
      ? perbandingan.filter((p) => p.jenis === "kelengkapan" || (p.jenis === "jumlah" && p.bukti_retur !== null))
      : perbandingan.filter((p) => p.jenis === "kondisi");
  if (relevan.length === 0) return "belum_pasti";
  if (relevan.some((p) => p.hasil === "berbeda")) return "mendukung";
  if (relevan.every((p) => p.hasil === "sama")) return "bertentangan";
  return "belum_pasti";
}

/** Kalimat pembuka alasan, ditulis kode agar penjelasan model tidak bisa membalik arah. */
export function kalimatArah(kategori: KategoriRetur, arah: ArahTemuan): string {
  if (arah === "belum_pasti") return `Arah temuan belum pasti: ${kecilAwal(PEDOMAN_BELUM_PASTI)}`;
  const teks = PEDOMAN_ARAH[kategori][arah];
  return arah === "mendukung"
    ? `Arah temuan mendukung banding: ${kecilAwal(teks)}`
    : `Arah temuan bertentangan dengan banding: ${kecilAwal(teks)}`;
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
