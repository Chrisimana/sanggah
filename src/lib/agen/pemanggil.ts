import { STATUS_COBA_ULANG, type KonfigurasiAgen } from "./konfigurasi";
import { GalatModel, type JawabanModel, type KlienModel, type PermintaanModel } from "./klien-model";

/**
 * Pemanggil model bersama untuk Koordinator, Pembela, dan Penguji.
 * Jatah per pemeriksaan: panggilan utama (maks 6) dan ulangan (maks 2). Ulangan mencakup coba ulang karena
 * 429/500/503/504, perbaikan format, dan revisi rencana. Saat uji argumen dilanjutkan, jatahnya baru (2 + 2).
 */

export const PESAN_SIBUK = "Layanan AI sedang sibuk, mencoba lagi";
export const PESAN_MENUNGGU_GILIRAN = "Menunggu giliran";

export type KodeGagal =
  | "kuota_habis"
  | "antrean_penuh"
  | "sibuk"
  | "batas_waktu"
  | "batas_panggilan"
  | "keluaran_tidak_sah"
  | "foto_tidak_tersedia"
  | "foto_tidak_lengkap"
  | "layanan_ai";

export class GalatAgen extends Error {
  constructor(
    readonly kode: KodeGagal,
    pesan?: string,
  ) {
    super(pesan ?? kode);
    this.name = "GalatAgen";
  }
}

export interface CatatanPanggilan {
  peran: "agen" | "foto";
  model: string;
  modelDipakai: string | null;
  /** NULL jika berhasil. */
  galat: string | null;
  lamaMs: number;
  token: { masuk: number; keluar: number; pikir: number };
  /** true jika permintaan ini memakai jatah ulangan. */
  ulangan: boolean;
}

export interface Anggaran {
  utama: number;
  ulangan: number;
  readonly maksUtama: number;
  readonly maksUlangan: number;
}

export function buatAnggaran(maksUtama: number, maksUlangan: number): Anggaran {
  return { utama: 0, ulangan: 0, maksUtama, maksUlangan };
}

export const sisaUlangan = (a: Anggaran) => a.maksUlangan - a.ulangan;

/** Bagian port yang dibutuhkan untuk memanggil model. */
export interface PortPanggil {
  klien: KlienModel;
  konfigurasi: KonfigurasiAgen;
  /**
   * Ambil jatah satu permintaan untuk model: tunggu giliran per menit, lalu tambah pemakaian harian.
   * Lempar GalatAgen kuota_habis atau antrean_penuh.
   */
  jatah(model: string, saatMenunggu: () => Promise<void>, sinyal: AbortSignal): Promise<void>;
  tidur(ms: number, sinyal: AbortSignal): Promise<void>;
  sekarang(): number;
}

export interface KonteksPanggil {
  port: PortPanggil;
  anggaran: Anggaran;
  sinyal: AbortSignal;
  /** Sisa waktu dalam ms untuk seluruh bagian yang sedang berjalan. */
  sisaWaktu(): number;
  catatPanggilan(c: CatatanPanggilan): Promise<void>;
  /** Tulis pesan singkat pada langkah yang sedang berjalan (misalnya "sedang sibuk"). */
  pesanLangkah(teks: string): Promise<void>;
}

/**
 * Kirim satu permintaan. opsi.ulangan = permintaan ini sendiri adalah ulangan (perbaikan format atau revisi).
 * Coba ulang karena 429/5xx selalu memakai jatah ulangan; jika jatah habis, galat "sibuk".
 */
export async function panggilModel(
  ktx: KonteksPanggil,
  peran: "agen" | "foto",
  permintaan: PermintaanModel,
  opsi: { ulangan?: boolean } = {},
): Promise<JawabanModel> {
  const { port, anggaran: a, sinyal } = ktx;
  const cfg = port.konfigurasi;
  let ulangan = !!opsi.ulangan;
  for (let coba = 0; ; coba++) {
    if (ulangan ? a.ulangan >= a.maksUlangan : a.utama >= a.maksUtama) throw new GalatAgen("batas_panggilan");
    if (sinyal.aborted || ktx.sisaWaktu() < 3_000) throw new GalatAgen("batas_waktu");
    await port.jatah(permintaan.model, () => ktx.pesanLangkah(PESAN_MENUNGGU_GILIRAN), sinyal);
    if (ulangan) a.ulangan++;
    else a.utama++;
    const t0 = port.sekarang();
    try {
      const waktuPermintaan = AbortSignal.timeout(Math.max(1_000, Math.min(cfg.batasWaktuPermintaanMs, ktx.sisaWaktu())));
      const j = await port.klien.kirim(permintaan, AbortSignal.any([sinyal, waktuPermintaan]));
      await ktx.catatPanggilan({
        peran,
        model: permintaan.model,
        modelDipakai: j.modelDipakai,
        galat: null,
        lamaMs: port.sekarang() - t0,
        token: j.pemakaian,
        ulangan,
      });
      return j;
    } catch (e) {
      const g = e instanceof GalatModel ? e : new GalatModel(null, "jaringan", "galat tidak dikenal");
      await ktx.catatPanggilan({
        peran,
        model: permintaan.model,
        modelDipakai: null,
        galat: g.status !== null ? String(g.status) : g.jenis,
        lamaMs: port.sekarang() - t0,
        token: { masuk: 0, keluar: 0, pikir: 0 },
        ulangan,
      });
      if (g.jenis === "batas_waktu" || sinyal.aborted) throw new GalatAgen("batas_waktu");
      const bisaUlang = g.status !== null && STATUS_COBA_ULANG.has(g.status);
      if (bisaUlang && a.ulangan < a.maksUlangan) {
        await ktx.pesanLangkah(PESAN_SIBUK);
        await port.tidur(cfg.jedaCobaUlangMs[Math.min(coba, cfg.jedaCobaUlangMs.length - 1)], sinyal);
        ulangan = true;
        continue;
      }
      if (bisaUlang || g.jenis === "jaringan") throw new GalatAgen("sibuk");
      throw new GalatAgen("layanan_ai", `HTTP ${g.status ?? "-"}`);
    }
  }
}

/** Kata yang ditolak di semua keluaran agen: tuduhan, kata "hilang", persentase, skor, dan janji menang. */
export const KATA_TERLARANG = /\bbohong|menipu|penipu|\bcurang|\bhilang\b|tidak dikembalikan/i;
export const ANGKA_PERSEN = /\d\s*%|\bpersen\b|\bskor\b/i;
export const JANJI_MENANG = /pasti menang|dijamin|jaminan menang|pasti diterima|pasti dikabulkan/i;
