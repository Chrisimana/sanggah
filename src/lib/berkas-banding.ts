/**
 * Penyusun isi berkas banding. Murni kode, tanpa panggilan AI: teks banding disusun dari data kasus
 * dan argumen yang disetujui seller. Tanda "diubah seller" dan catatan Penguji TIDAK masuk ke teks yang disalin.
 */

import type { ArgumenDisetujui, IdBukti, JenisFoto, StatusSyarat } from "./types";
import { LABEL_JENIS_FOTO } from "./types";

export interface MasukanTeksBanding {
  nomorPesanan: string;
  produk: string;
  varian: string | null;
  jumlah: number;
  kategori: string;
  alasanPembeli: string;
  tuntutan: string;
  klaimSeller: string | null;
  /** Argumen yang dipakai, urut, dengan teks akhir dan bukti yang dirujuk. */
  argumen: { kode: string; teks: string; bukti: IdBukti[] }[];
  bukti: { id: IdBukti; jenis: JenisFoto; judul: string }[];
}

const titik = (t: string) => (/[.!?]$/.test(t.trim()) ? t.trim() : `${t.trim()}.`);
/** Teks dalam kutip tanpa titik penutup, agar tidak menjadi titik ganda sesudah tanda kutip. */
const kutip = (t: string) => `"${t.trim().replace(/[.]+$/, "")}"`;

export function susunTeksBanding(m: MasukanTeksBanding): string {
  const produk = m.varian ? `${m.produk} (${m.varian})` : m.produk;
  const baris: string[] = [];
  baris.push(`Banding pengembalian untuk pesanan ${m.nomorPesanan}: ${produk}, ${m.jumlah} barang.`);
  baris.push("");
  baris.push(
    `Pembeli mengajukan pengembalian dengan alasan ${kutip(m.alasanPembeli)}. Tuntutan pembeli: ${titik(m.tuntutan)} Kategori retur: ${m.kategori}.`,
  );
  baris.push("");
  if (m.argumen.length) {
    baris.push("Alasan saya mengajukan banding:");
    m.argumen.forEach((a, i) => {
      const rujuk = a.bukti.length ? ` (bukti ${a.bukti.join(", ")})` : "";
      baris.push(`${i + 1}. ${titik(a.teks)}${rujuk}`);
    });
  } else {
    baris.push("Saya melampirkan foto bukti berikut untuk ditinjau.");
  }
  if (m.klaimSeller?.trim()) {
    baris.push("");
    baris.push(`Pernyataan saya: ${titik(m.klaimSeller)}`);
  }
  if (m.bukti.length) {
    baris.push("");
    baris.push("Foto bukti terlampir:");
    for (const b of m.bukti) {
      const label = LABEL_JENIS_FOTO[b.jenis];
      const judul = b.judul.trim().toLowerCase() === label.toLowerCase() ? "" : `, ${b.judul.trim()}`;
      baris.push(`- ${b.id}: ${label}${judul}`);
    }
  }
  return baris.join("\n");
}

/** Argumen yang dipakai dengan teks akhirnya (teks seller bila ada, selain itu teks AI). */
export function argumenDipakai(argumen: ArgumenDisetujui[]) {
  return argumen
    .filter((a) => a.dipakai)
    .sort((a, b) => a.urutan - b.urutan)
    .map((a) => ({ kode: a.kode, teks: a.teksSeller ?? a.teksAi, diubah: a.teksSeller !== null, teksAi: a.teksAi }));
}

/** Ringkasan masalah untuk berkas: siapa menuntut apa, dan berapa syarat yang terpenuhi. Tanpa istilah kekuatan. */
export function ringkasanMasalah(m: {
  kategori: string;
  alasanPembeli: string;
  tuntutan: string;
  klaimSeller: string | null;
  syarat: { status: StatusSyarat }[];
}): string {
  const terpenuhi = m.syarat.filter((s) => s.status === "Terpenuhi").length;
  const bagian = [
    `Pembeli mengajukan retur kategori ${kutip(m.kategori)} dengan alasan ${kutip(m.alasanPembeli)} dan tuntutan: ${titik(m.tuntutan)}`,
    m.klaimSeller?.trim()
      ? `Seller menyatakan: ${titik(m.klaimSeller)} Pernyataan ini bukan bukti.`
      : "Seller tidak mengisi pernyataan.",
    m.syarat.length ? `${terpenuhi} dari ${m.syarat.length} syarat bukti Shopee terpenuhi menurut pemeriksaan.` : "",
  ];
  return bagian.filter(Boolean).join(" ");
}

/** Syarat yang perlu diperingatkan sebelum mencetak. */
export function syaratBelumTerpenuhi<T extends { status: StatusSyarat }>(syarat: T[]): T[] {
  return syarat.filter((s) => s.status !== "Terpenuhi");
}
