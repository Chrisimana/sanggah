/**
 * Jadwal pembersihan dan umur terlama kasus pengunjung.
 *
 * Fakta Vercel (dokumentasi Cron Jobs, Hobby): setiap cron paling sering sekali sehari, dijalankan "kapan saja di
 * dalam jam yang dijadwalkan" (bisa sampai 59 menit lewat), best effort, dan tidak diulang bila gagal.
 * Kasus bisa dibuka 24 jam, lalu harus terhapus paling lambat 48 jam setelah dibuat.
 *
 * Kasus paling sial kedaluwarsa tepat setelah satu putaran berjalan di awal jamnya; putaran berikutnya bisa baru
 * berjalan di akhir jamnya (+1 jam). Bila satu putaran terlewat, kasus menunggu sampai putaran sesudahnya.
 */

import { modeAiTiruan } from "./agen/klien-tiruan";

export const UMUR_BUKA_JAM = 24;
export const UMUR_HAPUS_MAKS_JAM = 48;

/** Umur terlama (jam) sebuah kasus sebelum terhapus, untuk jadwal harian pada jam UTC tertentu. */
export function umurTerlamaJam(jamUtc: number[], terlewat = 0): number {
  const jam = [...new Set(jamUtc)].sort((a, b) => a - b);
  if (jam.length === 0) return Infinity;
  if (terlewat >= jam.length) return Infinity;
  let jarakTerjauh = 0;
  for (let i = 0; i < jam.length; i++) {
    // Jarak dari putaran i ke putaran ke-(1 + terlewat) sesudahnya, melewati tengah malam bila perlu.
    const j = i + 1 + terlewat;
    const jarak = jam[j % jam.length] + 24 * Math.floor(j / jam.length) - jam[i];
    jarakTerjauh = Math.max(jarakTerjauh, jarak);
  }
  return UMUR_BUKA_JAM + jarakTerjauh + 1;
}

/** Jam UTC dari ekspresi cron harian "m h * * *". NULL bila bukan jadwal harian sederhana. */
export function jamDariCron(ekspresi: string): number | null {
  const m = /^(\d{1,2}) (\d{1,2}) \* \* \*$/.exec(ekspresi.trim());
  if (!m) return null;
  const menit = Number(m[1]);
  const jam = Number(m[2]);
  return menit <= 59 && jam <= 23 ? jam : null;
}

export type SumberPembersihan = "cron" | "manual" | "kasus_baru";

/**
 * Satu baris catatan hasil pembersihan untuk log server: waktu, sumber, jadwal cron (bila ada), jumlah kasus dan
 * objek foto yang terhapus, atau kode galat. Tanpa data kasus (tanpa ID, nomor pesanan, atau isi).
 */
export function barisCatatanPembersihan(o: {
  waktu: Date;
  sumber: SumberPembersihan;
  jadwal?: string | null;
  kasus?: number;
  objekFoto?: number;
  galat?: string | null;
}): string {
  const isi = {
    waktu: o.waktu.toISOString(),
    sumber: o.sumber,
    ...(o.jadwal ? { jadwal: o.jadwal.slice(0, 20) } : {}),
    ...(o.galat ? { galat: o.galat.slice(0, 40) } : { kasus: o.kasus ?? 0, objekFoto: o.objekFoto ?? 0 }),
  };
  return `[sanggah] pembersihan ${JSON.stringify(isi)}`;
}

export interface CatatanPembersihan {
  sumber: SumberPembersihan;
  jadwal?: string | null;
  kasus?: number;
  objekFoto?: number;
  galat?: string | null;
}

/**
 * Nilai satu baris tabel log_pembersihan (migrasi 0006), disesuaikan dengan CHECK-nya: kode galat hanya huruf kecil,
 * angka, dan garis bawah (maks 60); jadwal hanya karakter ekspresi cron (maks 40), selain itu NULL. Tanpa data kasus.
 */
export function nilaiLogPembersihan(o: CatatanPembersihan) {
  const kode = o.galat ? o.galat.toLowerCase().replace(/[^a-z0-9_]+/g, "_").slice(0, 60) || "galat" : null;
  const jadwal = o.jadwal && /^[0-9*/,\- ]{1,40}$/.test(o.jadwal) ? o.jadwal : null;
  const angka = (n: number | undefined) => (Number.isInteger(n) && (n as number) >= 0 ? (n as number) : 0);
  return {
    sumber: o.sumber,
    jadwal,
    kasus: kode ? null : angka(o.kasus),
    objekFoto: kode ? null : angka(o.objekFoto),
    kodeGalat: kode,
  };
}

/** Penolakan kunci bisa dipicu siapa saja: di database dicatat paling banyak sekali per jam per alasan. */
export const JEDA_LOG_TOLAK_MENIT = 60;

/** Penulis satu baris log_pembersihan. batasiTolak: penolakan kunci, dicatat paling banyak sekali per jam per alasan. */
/**
 * Pembersihan kecil saat kasus dibuat (after di buatKasus) dilewati ketika mode AI tiruan aktif: uji tampilan lokal
 * memakai database yang sama dengan produksi dan tidak boleh menghapus kasus pengunjung lain. modeAiTiruan selalu
 * false di produksi (NODE_ENV=production), jadi di produksi dan mode biasa pembersihan kecil tetap berjalan.
 * SANGGAH_UJI_LOKAL=1 (hanya di luar produksi) juga melewatinya: uji kasus asli di server dev lokal memakai Google
 * sungguhan tetapi tidak boleh menghapus kasus pengunjung lain. Di produksi variabel ini diabaikan.
 */
export function pembersihanKecilAktif(env: Record<string, string | undefined> = process.env): boolean {
  if (env.NODE_ENV === "production") return true;
  return !modeAiTiruan(env) && env.SANGGAH_UJI_LOKAL !== "1";
}

export type TulisLogPembersihan = (nilai: ReturnType<typeof nilaiLogPembersihan>, batasiTolak: boolean) => Promise<void>;

/**
 * Catat satu putaran pembersihan: satu baris di log server dan satu baris lewat `tulis` (tabel log_pembersihan).
 * TIDAK PERNAH melempar galat: gagal mencatat tidak boleh menggagalkan pembersihan. Hasil false bila baris tidak tertulis.
 */
export async function catatPembersihanDengan(o: CatatanPembersihan, tulis: TulisLogPembersihan, waktu: Date = new Date()): Promise<boolean> {
  const baris = barisCatatanPembersihan({ waktu, ...o });
  if (o.galat) console.warn(baris);
  else console.log(baris);
  try {
    await tulis(nilaiLogPembersihan(o), !!o.galat?.startsWith("ditolak_"));
    return true;
  } catch (e) {
    console.warn(`[sanggah] log pembersihan tidak tersimpan: ${e instanceof Error ? e.name : "galat"}`);
    return false;
  }
}
