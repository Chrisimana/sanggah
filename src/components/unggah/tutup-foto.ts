/**
 * Alat penutup foto (tahap 7A), bagian murni: geometri kotak dan penggambaran hasil ke kanvas.
 * Semua terjadi di browser SEBELUM unggah. Penutup dilukis sebagai warna solid langsung ke piksel kanvas,
 * lalu kanvas diekspor ulang; tidak ada lapisan yang bisa dibuka dan foto asli tidak pernah dikirim.
 *
 * Dua mode:
 * - "buka" (label resi): seluruh foto hitam dari awal; setiap kotak adalah bagian yang DIBUKA seller (nomor resi).
 * - "tutup" (jenis lain): foto tampil biasa; setiap kotak adalah PENUTUP (nama, alamat, telepon, barcode, wajah).
 */

export type ModeTutup = "buka" | "tutup";

/** Kotak dalam koordinat relatif 0..1 terhadap lebar dan tinggi foto. */
export interface Kotak {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const WARNA_TUTUP = "#000000";
/** Ukuran kotak terkecil (relatif), agar kotak tetap bisa dipegang dengan jari. */
export const UKURAN_MIN = 0.03;

export const modeUntukJenis = (jenis: string): ModeTutup => (jenis === "label_resi" ? "buka" : "tutup");

const jepit = (v: number, min: number, maks: number) => Math.min(maks, Math.max(min, v));

/** Pastikan kotak di dalam foto dan tidak lebih kecil dari batas. */
export function batasiKotak(k: Kotak): Kotak {
  const w = jepit(k.w, UKURAN_MIN, 1);
  const h = jepit(k.h, UKURAN_MIN, 1);
  return { ...k, w, h, x: jepit(k.x, 0, 1 - w), y: jepit(k.y, 0, 1 - h) };
}

export const geserKotak = (k: Kotak, dx: number, dy: number) => batasiKotak({ ...k, x: k.x + dx, y: k.y + dy });

/** Ubah ukuran dari sudut kanan bawah; sudut kiri atas tetap. */
export function ubahUkuranKotak(k: Kotak, dw: number, dh: number): Kotak {
  const w = jepit(k.w + dw, UKURAN_MIN, 1 - k.x);
  const h = jepit(k.h + dh, UKURAN_MIN, 1 - k.y);
  return { ...k, w, h };
}

/** Kotak dari dua titik seret (relatif). */
export function kotakDariSeret(id: string, ax: number, ay: number, bx: number, by: number): Kotak {
  const x0 = jepit(Math.min(ax, bx), 0, 1);
  const y0 = jepit(Math.min(ay, by), 0, 1);
  const x1 = jepit(Math.max(ax, bx), 0, 1);
  const y1 = jepit(Math.max(ay, by), 0, 1);
  return batasiKotak({ id, x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
}

/** Kotak baru di tengah foto (tombol "Tambah penutup" atau "Tambah bukaan"). */
export const kotakTengah = (id: string, mode: ModeTutup): Kotak =>
  mode === "buka" ? { id, x: 0.3, y: 0.4, w: 0.4, h: 0.15 } : { id, x: 0.35, y: 0.4, w: 0.3, h: 0.12 };

export interface RectPiksel {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Kotak relatif ke piksel. Penutup dibulatkan KE LUAR (menutup piksel tepi seluruhnya), bukaan dibulatkan
 * KE DALAM (tidak pernah membuka piksel di luar kotak). Dengan begitu pembulatan tidak pernah membocorkan piksel.
 */
export function keRectPiksel(k: Kotak, lebar: number, tinggi: number, arah: "luar" | "dalam"): RectPiksel {
  const bulat0 = arah === "luar" ? Math.floor : Math.ceil;
  const bulat1 = arah === "luar" ? Math.ceil : Math.floor;
  const x0 = jepit(bulat0(k.x * lebar), 0, lebar);
  const y0 = jepit(bulat0(k.y * tinggi), 0, tinggi);
  const x1 = jepit(bulat1((k.x + k.w) * lebar), 0, lebar);
  const y1 = jepit(bulat1((k.y + k.h) * tinggi), 0, tinggi);
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
}

/** Bagian kecil dari CanvasRenderingContext2D yang dipakai, agar bisa diuji dengan tiruan. */
export interface KonteksGambar {
  fillStyle: string | CanvasGradient | CanvasPattern;
  fillRect(x: number, y: number, w: number, h: number): void;
  drawImage(sumber: CanvasImageSource, ...posisi: number[]): void;
}

/**
 * Lukis hasil akhir ke kanvas berukuran lebar x tinggi dari kanvas sumber dengan ukuran yang sama.
 * Hasil inilah yang diekspor dan diunggah.
 */
export function gambarHasil(
  ctx: KonteksGambar,
  sumber: CanvasImageSource,
  mode: ModeTutup,
  kotak: readonly Kotak[],
  lebar: number,
  tinggi: number,
) {
  ctx.fillStyle = WARNA_TUTUP;
  if (mode === "tutup") {
    ctx.drawImage(sumber, 0, 0, lebar, tinggi);
    for (const k of kotak) {
      const r = keRectPiksel(k, lebar, tinggi, "luar");
      if (r.w > 0 && r.h > 0) ctx.fillRect(r.x, r.y, r.w, r.h);
    }
    return;
  }
  ctx.fillRect(0, 0, lebar, tinggi);
  for (const k of kotak) {
    const r = keRectPiksel(k, lebar, tinggi, "dalam");
    if (r.w > 0 && r.h > 0) ctx.drawImage(sumber, r.x, r.y, r.w, r.h, r.x, r.y, r.w, r.h);
  }
}

/** Boleh lanjut ke pratinjau dan unggah? Label resi harus punya minimal satu bagian yang dibuka. */
export function bolehLanjut(mode: ModeTutup, kotak: readonly Kotak[]): { ok: true } | { ok: false; alasan: string } {
  if (mode === "buka" && kotak.length === 0) {
    return {
      ok: false,
      alasan:
        "Buka dulu bagian nomor resi. Foto resi yang tertutup seluruhnya tidak bisa dibaca sebagai bukti, jadi belum bisa diunggah.",
    };
  }
  return { ok: true };
}

export const PENGINGAT_SEBELUM_UNGGAH: Record<ModeTutup, string> = {
  buka: "Pastikan nama, alamat, nomor telepon, dan barcode tetap tertutup. Hanya nomor resi yang perlu terlihat.",
  tutup: "Pastikan nama, alamat, nomor telepon, barcode, dan wajah yang terlihat sudah tertutup.",
};

export const CATATAN_RESI_KE_SHOPEE =
  "Foto resi yang lengkap tanpa penutup Anda unggah langsung ke Shopee saat mengajukan banding, bukan ke Sanggah.";

/** Satu kalimat petunjuk di atas foto. Petunjuk keyboard dan ubah ukuran ada di bagian "Bantuan". */
export const PETUNJUK_SINGKAT: Record<ModeTutup, string> = {
  buka: "Tarik kotak di atas nomor resi untuk membukanya. Bagian lain akan hitam di hasil akhir.",
  tutup:
    "Tarik kotak di atas nama, alamat, nomor telepon, barcode, atau wajah untuk menutupnya. Kalau tidak ada, langsung lihat hasil.",
};

export const LABEL_TAMBAH: Record<ModeTutup, string> = { buka: "Buka bagian lain", tutup: "Tambah penutup" };

/** Status di bawah foto: jumlah kotak dan langkah berikutnya. */
export function kalimatJumlah(mode: ModeTutup, n: number): string {
  if (mode === "buka") {
    return n === 0
      ? "Seluruh foto tertutup. Tarik kotak di atas nomor resi."
      : `${n} bagian terbuka. Tarik lagi untuk membuka bagian lain.`;
  }
  return n === 0 ? "Belum ada bagian yang ditutup." : `${n} bagian tertutup. Tarik lagi untuk menutup bagian lain.`;
}
