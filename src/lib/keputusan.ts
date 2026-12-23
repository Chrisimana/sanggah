/**
 * Aturan keputusan seller yang murni (tanpa database), dipakai server, tampilan, dan tes.
 *
 * - Setiap keputusan adalah baris baru. Baris "batal" mengosongkan keputusan dan penilaian seller.
 * - "Ubah penilaian" tidak menutup jalan: seller bisa langsung Setujui atau Tolak sesudahnya.
 * - Persetujuan perlu ditinjau lagi hanya jika sesudah menyetujui ada foto baru yang sah, pemeriksaan baru
 *   yang SELESAI, atau hasil agen baru pada pemeriksaan yang sama (uji argumen yang dilanjutkan).
 *   Pemeriksaan yang gagal atau masih berjalan tidak mengubah persetujuan.
 */

import type { StatusKasus } from "./types";

export type AksiDb = "setujui" | "ubah" | "tolak" | "batal";
export type KekuatanDb = "kuat" | "perlu_bukti" | "lemah";

export interface BarisKeputusanRingkas {
  id: string;
  pemeriksaanId: string;
  aksi: AksiDb;
  kekuatanSeller: KekuatanDb | null;
  dibuatPada: Date;
}

export interface HasilLipat<T extends BarisKeputusanRingkas> {
  /** Keputusan terakhir yang belum dibatalkan. */
  aktif: T | null;
  /** Penilaian seller dari "Ubah penilaian" terakhir sesudah "batal" terakhir. */
  penilaianSeller: KekuatanDb | null;
}

/** Baris harus urut dari yang paling lama. */
export function lipatKeputusan<T extends BarisKeputusanRingkas>(baris: T[]): HasilLipat<T> {
  let aktif: T | null = null;
  let penilaianSeller: KekuatanDb | null = null;
  for (const b of baris) {
    if (b.aksi === "batal") {
      aktif = null;
      penilaianSeller = null;
      continue;
    }
    aktif = b;
    if (b.aksi === "ubah") penilaianSeller = b.kekuatanSeller;
  }
  return { aktif, penilaianSeller };
}

export type SebabTinjau = "foto_baru" | "pemeriksaan_baru" | "argumen_diperbarui";

export function sebabTinjau(f: {
  fotoBaru: number[];
  pemeriksaanBaruSelesai: boolean;
  hasilAgenBaru: boolean;
}): SebabTinjau[] {
  const s: SebabTinjau[] = [];
  if (f.pemeriksaanBaruSelesai) s.push("pemeriksaan_baru");
  if (f.fotoBaru.length) s.push("foto_baru");
  if (f.hasilAgenBaru) s.push("argumen_diperbarui");
  return s;
}

export function kalimatTinjau(sebab: SebabTinjau[], fotoBaru: string[]): string {
  const bagian: string[] = [];
  if (sebab.includes("pemeriksaan_baru")) bagian.push("ada pemeriksaan AI baru yang selesai");
  if (sebab.includes("foto_baru")) {
    bagian.push(`ada foto baru ${fotoBaru.join(", ")} yang ditambahkan sesudah Anda menyetujui`);
  }
  if (sebab.includes("argumen_diperbarui")) bagian.push("hasil uji argumen diperbarui");
  if (!bagian.length) return "";
  return `Persetujuan perlu ditinjau lagi karena ${bagian.join(", dan ")}.`;
}

export function hitungStatusKasus(k: {
  terbaru: { status: string; statusArgumen: string } | null;
  acuan: { status: string; statusArgumen: string } | null;
  aktif: { aksi: AksiDb } | null;
  persetujuanUsang: boolean;
}): StatusKasus {
  const { terbaru, acuan } = k;
  if (!terbaru) return "Menunggu pemeriksaan";
  if (terbaru.status === "menunggu" || terbaru.status === "berjalan") return "Pemeriksaan berjalan";
  if (!acuan) return terbaru.status === "gagal" ? "Pemeriksaan gagal" : "Menunggu pemeriksaan";
  if (acuan.statusArgumen === "berjalan") return "Pemeriksaan berjalan";
  if (k.persetujuanUsang) return "Perlu ditinjau lagi";
  if (!k.aktif) return "Menunggu keputusan";
  return k.aktif.aksi === "setujui" ? "Disetujui seller" : k.aktif.aksi === "ubah" ? "Diubah seller" : "Ditolak seller";
}

export const MAKS_TEKS_ARGUMEN = 400;

/**
 * Teks seller yang disimpan: NULL bila sama dengan teks AI (setelah dirapikan spasi di tepi).
 * Melempar pesan bila kosong atau terlalu panjang.
 */
export function teksSellerUntukDisimpan(
  teksAi: string,
  teks: string,
): { ok: true; teks: string | null } | { ok: false; pesan: string } {
  const t = teks.trim();
  if (!t) return { ok: false, pesan: "kosong" };
  if (t.length > MAKS_TEKS_ARGUMEN) return { ok: false, pesan: "terlalu_panjang" };
  return { ok: true, teks: t === teksAi.trim() ? null : t };
}

/** Pilihan bawaan saat menyetujui: argumen yang gugur di tangan Penguji tidak dicentang. */
export function dipakaiBawaan(statusUji: "bertahan" | "lemah" | "gugur" | null | undefined): boolean {
  return statusUji !== "gugur";
}

/** Label tombol kirim saat menyetujui. Tanpa argumen ditulis kata-kata, bukan "0 argumen". */
export function teksTombolSetujui(kuat: boolean, jumlahDicentang: number): string {
  const awal = kuat ? "Setujui" : "Tetap setujui";
  return jumlahDicentang === 0 ? `${awal} tanpa argumen` : `${awal} dengan ${jumlahDicentang} argumen`;
}

/** Ringkasan celah Penguji: kalimat pertama, paling banyak 160 karakter. */
export function ringkasCelah(teks: string, maks = 160): { ringkas: string; terpotong: boolean } {
  const rata = teks.replace(/\s+/g, " ").trim();
  const kalimat = rata.match(/^.+?[.?!](?=\s|$)/)?.[0] ?? rata;
  let ringkas = kalimat;
  if (ringkas.length > maks) {
    const potong = ringkas.slice(0, maks);
    ringkas = `${potong.slice(0, Math.max(potong.lastIndexOf(" "), 1)).replace(/[,;:]$/, "")}…`;
  }
  return { ringkas, terpotong: ringkas !== rata };
}
