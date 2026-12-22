import { ATURAN_SHOPEE, syaratPaketRetur } from "@/data/aturan-shopee";
import type { IdSyarat, JenisFoto, KategoriRetur, Kekuatan, StatusSyarat } from "@/lib/types";

/**
 * Aturan syarat yang DITEGAKKAN KODE (fungsi murni, aman untuk klien dan pengujian):
 * - E1: foto packing tidak boleh memenuhi atau menilai syarat yang membuktikan paket retur.
 * - E2: daftar bukti yang kurang disusun dari status syarat, memakai nama syarat.
 * - E7: kalimat status syarat di alasan disusun kode, sama dengan tabel syarat.
 * - Kekuatan akhir dan saran akhir.
 */

export interface SyaratTernilai {
  idSyarat: IdSyarat;
  status: StatusSyarat;
  catatan: string;
  bukti: number[];
}

export const CATATAN_PACKING_PEMBANDING = "Foto packing hanya pembanding, bukan bukti paket retur.";

/**
 * E1 per syarat. Rujukan ke foto packing dibuang dari syarat paket retur. Jika setelah itu syarat tidak punya
 * bukti lagi, statusnya menjadi Kurang (tidak ada foto paket retur untuk syarat itu).
 */
export function terapkanAturanPacking(
  kategori: KategoriRetur,
  syarat: SyaratTernilai[],
  jenisPerNomor: ReadonlyMap<number, JenisFoto>,
): { syarat: SyaratTernilai[]; diubah: IdSyarat[] } {
  const diubah: IdSyarat[] = [];
  const hasil = syarat.map((s) => {
    if (!syaratPaketRetur(kategori, s.idSyarat)) return s;
    const bukti = s.bukti.filter((n) => jenisPerNomor.get(n) !== "packing");
    if (bukti.length === s.bukti.length) return s;
    diubah.push(s.idSyarat);
    const status: StatusSyarat = bukti.length === 0 ? "Kurang" : s.status;
    const catatan = s.catatan.includes(CATATAN_PACKING_PEMBANDING) ? s.catatan : `${s.catatan} ${CATATAN_PACKING_PEMBANDING}`;
    return { ...s, bukti, status, catatan };
  });
  return { syarat: hasil, diubah };
}

function nama(kategori: KategoriRetur, id: IdSyarat) {
  return ATURAN_SHOPEE[kategori].syarat.find((s) => s.id === id)?.nama ?? id;
}

/** Syarat berstatus Kurang tidak menyebut nomor bukti: belum ada foto yang memenuhinya. */
export function buangBuktiSyaratKurang<T extends { status: StatusSyarat; bukti: number[] }>(syarat: T[]): T[] {
  return syarat.map((s) => (s.status === "Kurang" && s.bukti.length ? { ...s, bukti: [] } : s));
}

/** E2: "Foto resi paket retur" (Kurang) atau "Foto jumlah barang (Tidak jelas)", urut sesuai aturan. */
export function daftarBuktiKurang(kategori: KategoriRetur, syarat: SyaratTernilai[]): string[] {
  return ATURAN_SHOPEE[kategori].syarat
    .map((a) => syarat.find((s) => s.idSyarat === a.id))
    .filter((s): s is SyaratTernilai => !!s && s.status !== "Terpenuhi")
    .map((s) => (s.status === "Kurang" ? nama(kategori, s.idSyarat) : `${nama(kategori, s.idSyarat)} (${s.status})`));
}

/** Tampilan daftar bukti kurang. Baris lama "Nama (Kurang)" ditulis nama saja. */
export function teksBuktiKurang(teks: string): string {
  return teks.replace(/ \(Kurang\)$/, "");
}

/** Alasan yang tersimpan sebelum aturan ini menulis "Kurang (B2)": nomor bukti di samping Kurang dibuang saat ditampilkan. */
export function rapikanAlasanLama(alasan: string): string {
  return alasan.replace(/: Kurang \(B\d+(?:, B\d+)*\)/g, ": Kurang");
}

/** E7: "Status syarat: Foto kemasan saat diterima: Kurang; Foto jumlah barang: Tidak jelas (B2)." */
export function kalimatStatusSyarat(kategori: KategoriRetur, syarat: SyaratTernilai[]): string {
  const bagian = ATURAN_SHOPEE[kategori].syarat
    .map((a) => syarat.find((s) => s.idSyarat === a.id))
    .filter((s): s is SyaratTernilai => !!s)
    .map((s) => `${nama(kategori, s.idSyarat)}: ${s.status}${s.bukti.length && s.status !== "Kurang" ? ` (${s.bukti.map((n) => `B${n}`).join(", ")})` : ""}`);
  return bagian.length ? `Status syarat: ${bagian.join("; ")}.` : "";
}

// ---------- Kekuatan akhir dan saran ----------

export type StatusUji = "bertahan" | "lemah" | "gugur";

const URUTAN: Record<Kekuatan, number> = { Lemah: 0, "Perlu bukti": 1, Kuat: 2 };

export function kekuatanTerendah(a: Kekuatan, b: Kekuatan): Kekuatan {
  return URUTAN[a] <= URUTAN[b] ? a : b;
}

/**
 * Batas dari hasil Penguji (tidak pernah menaikkan):
 * - Pembela tanpa argumen: Perlu bukti.
 * - Minimal satu argumen bertahan: tidak membatasi (Kuat).
 * - Semua argumen gugur: Lemah.
 * - Selain itu (ada lemah, tidak ada yang bertahan): Perlu bukti.
 */
export function batasDariPenguji(jumlahArgumen: number, statusUji: StatusUji[]): Kekuatan {
  if (jumlahArgumen === 0) return "Perlu bukti";
  if (statusUji.some((s) => s === "bertahan")) return "Kuat";
  if (statusUji.length > 0 && statusUji.every((s) => s === "gugur")) return "Lemah";
  return "Perlu bukti";
}

export function kekuatanAkhir(kekuatanKoordinator: Kekuatan, jumlahArgumen: number, statusUji: StatusUji[]): Kekuatan {
  return kekuatanTerendah(kekuatanKoordinator, batasDariPenguji(jumlahArgumen, statusUji));
}

export const SARAN_AKHIR: Record<Kekuatan, string> = {
  Kuat: "Layak diajukan",
  "Perlu bukti": "Lengkapi bukti dulu",
  Lemah: "Sebaiknya jangan banding",
};

export const CATATAN_SARAN = "Keputusan banding tetap di tangan Shopee. Sanggah tidak menjamin hasil banding.";
