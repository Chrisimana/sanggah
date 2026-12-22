/**
 * Waktu simulasi tetap, agar "sisa waktu" sama di server dan browser
 * dan tidak bergantung pada jam perangkat. Bukan tenggat resmi Shopee.
 */
export const WAKTU_SIMULASI = "2026-12-22T09:00:00+07:00";

const ZONA = "Asia/Jakarta";

export function sisaWaktu(batas: string, dari: string = WAKTU_SIMULASI): {
  teks: string;
  mendesak: boolean;
  lewat: boolean;
} {
  const selisih = new Date(batas).getTime() - new Date(dari).getTime();
  if (selisih <= 0) return { teks: "Sudah lewat", mendesak: true, lewat: true };
  // Di bawah 1 jam ditampilkan dalam menit.
  if (selisih < 3_600_000) {
    const menit = Math.floor(selisih / 60_000);
    return { teks: menit < 1 ? "Kurang dari 1 menit" : `${menit} menit`, mendesak: true, lewat: false };
  }
  const jamTotal = Math.floor(selisih / 3_600_000);
  const hari = Math.floor(jamTotal / 24);
  const jam = jamTotal % 24;
  const teks = hari > 0 ? `${hari} hari ${jam} jam` : `${jam} jam`;
  return { teks, mendesak: jamTotal < 36, lewat: false };
}

export function formatTanggal(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: ZONA,
  }).format(new Date(iso));
}

export function formatWaktu(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: ZONA,
  }).format(new Date(iso));
}

export function formatRupiah(n: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(n);
}
