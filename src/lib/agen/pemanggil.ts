import { JATAH_LANJUTAN, MAKS_PANGGILAN_DB, MAKS_ULANGAN_DB, STATUS_COBA_ULANG, type KonfigurasiAgen } from "./konfigurasi";
import { GalatModel, bolehAlihkan400, jenisGalat400, type JawabanModel, type KlienModel, type PermintaanModel } from "./klien-model";

/**
 * Pemanggil model bersama untuk Koordinator, pembaca foto, Pembela, dan Penguji.
 * Jatah per pemeriksaan: panggilan utama (maks 6) dan ulangan yang DIPISAH per jenis model: model teks (agen) dan
 * model foto masing-masing punya jatah ulangan sendiri (bawaan 2), supaya kegagalan di satu model tidak menghabiskan
 * jatah model lain. Ulangan mencakup coba ulang karena 429/500/503/504, perbaikan format, dan revisi rencana.
 * Saat uji argumen dilanjutkan, jatahnya baru dan hanya untuk model teks.
 */

export const PESAN_SIBUK = "Layanan AI sedang sibuk, mencoba lagi";
export const PESAN_MENUNGGU_GILIRAN = "Menunggu giliran";
export const PESAN_PINDAH_CADANGAN = "Model foto utama sibuk, memakai model cadangan";
export const PESAN_PINDAH_CADANGAN_KUOTA = "Kuota model foto utama hari ini habis, memakai model cadangan";
export const PESAN_PINDAH_CADANGAN_GILIRAN = "Giliran model foto utama penuh, memakai model cadangan";
export const PESAN_PINDAH_CADANGAN_LAMBAT = "Model foto utama tidak menjawab dalam 90 detik, memakai model cadangan";
/** Model foto utama melewati batas waktu, tetapi sisa waktu pemeriksaan tidak cukup untuk model cadangan. */
export const PESAN_CADANGAN_TIDAK_CUKUP_WAKTU =
  "Model foto utama tidak menjawab dalam 90 detik. Sisa waktu tidak cukup untuk model cadangan, jadi pemeriksaan dihentikan";
/** Model cadangan (dipakai karena model utama tidak bisa dipakai) juga melewati batas waktu. Tidak diulang lagi. */
export const PESAN_CADANGAN_JUGA_LAMBAT = "Model cadangan juga tidak menjawab dalam batas waktu, jadi pemeriksaan dihentikan";

/**
 * Jawaban model foto utama perlu diperbaiki formatnya, tetapi model utama sibuk, melewati batas waktu, atau kuotanya
 * habis: foto dibaca ulang SEKALI oleh model cadangan dengan permintaan awal (bukan percakapan perbaikan).
 */
export const PESAN_PERBAIKAN_CADANGAN =
  "Jawaban pertama perlu diperbaiki, tetapi model foto utama tidak bisa dipakai. Foto dibaca ulang sekali oleh model cadangan";

/** Model foto utama menolak permintaan (galat 400) karena skema atau format permintaannya. */
export const PESAN_PINDAH_CADANGAN_FORMAT = "Model foto utama menolak format permintaan, memakai model cadangan";

/**
 * Mengapa model cadangan dipakai. Tidak pernah karena JAWABAN model utama ditolak pemeriksaan kode; "format_ditolak"
 * berarti PERMINTAAN ditolak model utama (galat 400 karena skema atau format).
 */
export type AlasanCadangan = "sibuk" | "kuota_habis" | "antrean_penuh" | "batas_waktu" | "format_ditolak";
const PESAN_CADANGAN: Record<AlasanCadangan, string> = {
  sibuk: PESAN_PINDAH_CADANGAN,
  kuota_habis: PESAN_PINDAH_CADANGAN_KUOTA,
  antrean_penuh: PESAN_PINDAH_CADANGAN_GILIRAN,
  batas_waktu: PESAN_PINDAH_CADANGAN_LAMBAT,
  format_ditolak: PESAN_PINDAH_CADANGAN_FORMAT,
};

/** Kode galat panggilan yang disimpan: status HTTP, dan untuk 400 ditambah jenisnya (misalnya "400_skema"). */
export function kodeGalatPanggilan(g: GalatModel): string {
  if (g.status === 400) return `400_${jenisGalat400(g.message)}`;
  return g.status !== null ? String(g.status) : g.jenis;
}
/** Keterangan untuk hasil, misalnya "model cadangan, karena model foto utama sedang sibuk". */
export const KETERANGAN_CADANGAN: Record<AlasanCadangan, string> = {
  sibuk: "model cadangan, karena model foto utama sedang sibuk",
  kuota_habis: "model cadangan, karena kuota model foto utama hari ini habis",
  antrean_penuh: "model cadangan, karena giliran model foto utama penuh",
  batas_waktu: "model cadangan, karena model foto utama tidak menjawab dalam 90 detik",
  format_ditolak: "model cadangan, karena model foto utama menolak format permintaan",
};

export type KodeGagal =
  | "kuota_habis"
  | "antrean_penuh"
  | "sibuk"
  | "batas_waktu"
  /** Model foto cadangan, yang dipakai karena model utama tidak bisa dipakai, juga melewati batas waktu permintaan. */
  | "batas_waktu_cadangan"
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
  /** Ulangan model teks (Koordinator, Pembela, Penguji). */
  ulangan: number;
  /** Ulangan model foto. */
  ulanganFoto: number;
  readonly maksUtama: number;
  readonly maksUlangan: number;
  readonly maksUlanganFoto: number;
}

/** maksUlanganFoto bawaan sama dengan maksUlangan; 0 untuk jatah tanpa pembacaan foto. */
export function buatAnggaran(maksUtama: number, maksUlangan: number, maksUlanganFoto: number = maksUlangan): Anggaran {
  return { utama: 0, ulangan: 0, ulanganFoto: 0, maksUtama, maksUlangan, maksUlanganFoto };
}

/**
 * Jatah uji argumen yang dilanjutkan: 2 utama + 2 ulangan model teks, dipangkas agar total pada baris pemeriksaan
 * tetap di dalam batas database (jumlah_panggilan maks 12, jumlah_ulangan maks 4). Tanpa ulangan model foto.
 */
export function jatahLanjutanArgumen(sudah: { jumlahPanggilan: number; jumlahUlangan: number }): Anggaran {
  const sisaPanggilan = Math.max(0, MAKS_PANGGILAN_DB - sudah.jumlahPanggilan);
  const utama = Math.min(JATAH_LANJUTAN.utama, sisaPanggilan);
  const ulangan = Math.max(0, Math.min(JATAH_LANJUTAN.ulangan, MAKS_ULANGAN_DB - sudah.jumlahUlangan, sisaPanggilan - utama));
  return buatAnggaran(utama, ulangan, 0);
}

/** Sisa ulangan model teks. */
export const sisaUlangan = (a: Anggaran) => a.maksUlangan - a.ulangan;
export const sisaUlanganFoto = (a: Anggaran) => a.maksUlanganFoto - a.ulanganFoto;
export const totalPanggilan = (a: Anggaran) => a.utama + a.ulangan + a.ulanganFoto;
const sisaUlanganPeran = (a: Anggaran, peran: "agen" | "foto") => (peran === "foto" ? sisaUlanganFoto(a) : sisaUlangan(a));
function pakaiUlangan(a: Anggaran, peran: "agen" | "foto") {
  if (peran === "foto") a.ulanganFoto++;
  else a.ulangan++;
}

/** Waktu paling sedikit yang disisakan untuk permintaan sesudah jeda coba ulang. */
export const SISA_MIN_SETELAH_JEDA_MS = 15_000;

/**
 * Jeda sebelum coba ulang ke-(coba+1): makin lama (dasar x 2^coba, paling lama jedaMaksMs) dan acak (separuh tetap,
 * separuh acak), serta tidak melewati sisa waktu dikurangi waktu untuk permintaan berikutnya.
 * NULL bila waktunya tidak cukup lagi untuk coba ulang.
 */
export function hitungJeda(
  coba: number,
  acak: number,
  cfg: Pick<KonfigurasiAgen, "jedaDasarMs" | "jedaMaksMs">,
  sisaWaktuMs: number,
): number | null {
  const puncak = Math.min(cfg.jedaMaksMs, cfg.jedaDasarMs * 2 ** coba);
  const jeda = Math.round(puncak / 2 + Math.min(1, Math.max(0, acak)) * (puncak / 2));
  const boleh = sisaWaktuMs - SISA_MIN_SETELAH_JEDA_MS;
  if (boleh < 1_000) return null;
  return Math.min(jeda, boleh);
}

/**
 * Batas waktu satu permintaan: paling lama cfg.batasWaktuPermintaanMs (90 detik), tidak melewati sisa waktu, dan untuk
 * model cadangan setelah batas waktu tidak melewati waktu yang boleh dipakainya. Paling sedikit 1 detik.
 */
export function batasPermintaanMs(
  cfg: Pick<KonfigurasiAgen, "batasWaktuPermintaanMs">,
  sisaWaktuMs: number,
  batasCadanganMs: number = Number.POSITIVE_INFINITY,
): number {
  return Math.max(1_000, Math.min(cfg.batasWaktuPermintaanMs, sisaWaktuMs, batasCadanganMs));
}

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
  /** Angka acak 0..1 untuk jeda coba ulang. Bawaan Math.random; uji memberi nilai tetap. */
  acak?(): number;
  /**
   * Sisa kuota harian model menurut catatan kita (hanya baca). Bila model utama sudah habis dan cadangan aktif,
   * cadangan langsung dipakai tanpa mencoba model utama.
   */
  sisaHarian?(model: string): Promise<number>;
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

export type JawabanPanggil = JawabanModel & {
  /** Model yang diminta pada permintaan yang berhasil (model utama atau cadangan). */
  modelDiminta: string;
  /** Alasan model cadangan dipakai; NULL bila yang menjawab model utama. */
  alasanCadangan: AlasanCadangan | null;
};

/**
 * Kirim satu permintaan. opsi.ulangan = permintaan ini sendiri adalah ulangan (perbaikan format atau revisi).
 * Coba ulang karena 429/5xx selalu memakai jatah ulangan model yang bersangkutan; jika jatah habis, galat "sibuk".
 * opsi.modelCadangan (hanya model foto, hanya bila aktif): dipakai SEKALI bila model utama sibuk (429/5xx),
 * kuota/gilirannya habis, atau melewati batas waktu permintaan (90 detik). Untuk batas waktu, cadangan hanya dipakai
 * bila opsi.sisaUntukCadangan() (waktu yang boleh dipakai cadangan setelah menyisakan waktu untuk penilaian syarat,
 * Pembela, dan Penguji) minimal cfg.cadanganMinMs; permintaan cadangan itu lalu dibatasi ke waktu tersebut. Bila
 * cadangan juga melewati batas waktu: galat "batas_waktu_cadangan", tanpa ulangan lagi. Bila kuota harian model
 * utama sudah habis menurut catatan (port.sisaHarian), cadangan langsung dipakai tanpa mencoba model utama. Tidak
 * pernah dipakai untuk mengulang jawaban yang tidak lolos pemeriksaan: jawaban yang ditolak diperbaiki pemanggil dengan
 * model yang menjawab (lihat koordinator). Pengecualian satu-satunya: bila perbaikan format itu tidak bisa dikirim
 * karena model utama sibuk, melewati batas waktu, atau kuotanya habis, foto dibaca ulang SEKALI oleh cadangan dengan
 * permintaan awal (opsi.permintaanCadangan), bila waktunya cukup.
 * Galat 400 karena skema atau format permintaan (jenisGalat400) juga dialihkan SEKALI ke cadangan (alasan
 * "format_ditolak", memakai jatah ulangan); model utama tidak diminta lagi. Galat 400 karena kunci API atau foto tidak
 * dialihkan. Kode galat 400 disimpan dengan jenisnya, misalnya "400_skema".
 */
export async function panggilModel(
  ktx: KonteksPanggil,
  peran: "agen" | "foto",
  permintaan: PermintaanModel,
  opsi: {
    ulangan?: boolean;
    modelCadangan?: string | null;
    sisaUntukCadangan?: () => number;
    /**
     * Hanya untuk perbaikan format jawaban model foto utama: permintaan awal (tanpa percakapan perbaikan) yang dikirim
     * ke model cadangan bila model utama sibuk, melewati batas waktu, atau kuotanya habis. Pada mode ini cadangan hanya
     * dipakai bila opsi.sisaUntukCadangan() minimal cfg.cadanganMinMs, dan permintaannya dibatasi ke waktu itu.
     */
    permintaanCadangan?: PermintaanModel;
  } = {},
): Promise<JawabanPanggil> {
  const { port, anggaran: a, sinyal } = ktx;
  const cfg = port.konfigurasi;
  let ulangan = !!opsi.ulangan;
  let model = permintaan.model;
  let kirimIni = permintaan;
  let cadangan = opsi.modelCadangan && opsi.modelCadangan !== model ? opsi.modelCadangan : null;
  let alasanCadangan: AlasanCadangan | null = null;
  const perbaikan = !!opsi.permintaanCadangan;
  // Perbaikan format: cadangan hanya bila sisa waktu cukup untuk cadangan dan langkah sesudahnya.
  const waktuCukup = () => !perbaikan || (!!opsi.sisaUntukCadangan && opsi.sisaUntukCadangan() >= cfg.cadanganMinMs);
  const pindahKeCadangan = async (alasan: AlasanCadangan, kode?: string) => {
    model = cadangan!;
    cadangan = null;
    alasanCadangan = alasan;
    if (opsi.permintaanCadangan) kirimIni = opsi.permintaanCadangan;
    const teks = perbaikan ? PESAN_PERBAIKAN_CADANGAN : PESAN_CADANGAN[alasan];
    await ktx.pesanLangkah(kode ? `${teks} (kode: ${kode})` : teks);
  };
  // Kuota harian model utama sudah habis menurut catatan: langsung cadangan, model utama tidak dicoba.
  if (cadangan && port.sisaHarian && waktuCukup() && (await port.sisaHarian(model)) < 1) await pindahKeCadangan("kuota_habis");
  for (let coba = 0; ; coba++) {
    if (ulangan ? sisaUlanganPeran(a, peran) <= 0 : a.utama >= a.maksUtama) throw new GalatAgen("batas_panggilan");
    if (sinyal.aborted || ktx.sisaWaktu() < 3_000) throw new GalatAgen("batas_waktu");
    try {
      await port.jatah(model, () => ktx.pesanLangkah(PESAN_MENUNGGU_GILIRAN), sinyal);
    } catch (e) {
      // Kuota harian atau giliran per menit model utama habis: pindah ke cadangan tanpa memakai jatah.
      if (cadangan && e instanceof GalatAgen && (e.kode === "kuota_habis" || e.kode === "antrean_penuh") && waktuCukup()) {
        await pindahKeCadangan(e.kode);
        continue;
      }
      throw e;
    }
    if (ulangan) pakaiUlangan(a, peran);
    else a.utama++;
    const t0 = port.sekarang();
    try {
      // Cadangan setelah batas waktu: dibatasi ke waktu yang boleh dipakai, agar langkah berikutnya tetap punya waktu.
      // Perbaikan format oleh cadangan juga dibatasi, apa pun alasannya.
      const batasCadangan =
        (alasanCadangan === "batas_waktu" || (alasanCadangan && perbaikan)) && opsi.sisaUntukCadangan
          ? opsi.sisaUntukCadangan()
          : Number.POSITIVE_INFINITY;
      const waktuPermintaan = AbortSignal.timeout(batasPermintaanMs(cfg, ktx.sisaWaktu(), batasCadangan));
      const j = await port.klien.kirim({ ...kirimIni, model }, AbortSignal.any([sinyal, waktuPermintaan]));
      await ktx.catatPanggilan({
        peran,
        model,
        modelDipakai: j.modelDipakai,
        galat: null,
        lamaMs: port.sekarang() - t0,
        token: j.pemakaian,
        ulangan,
      });
      return { ...j, modelDiminta: model, alasanCadangan };
    } catch (e) {
      const g = e instanceof GalatModel ? e : new GalatModel(null, "jaringan", "galat tidak dikenal");
      const kodeGalat = kodeGalatPanggilan(g);
      await ktx.catatPanggilan({
        peran,
        model,
        modelDipakai: null,
        galat: kodeGalat,
        lamaMs: port.sekarang() - t0,
        token: { masuk: 0, keluar: 0, pikir: 0 },
        ulangan,
      });
      if (sinyal.aborted) throw new GalatAgen("batas_waktu");
      if (g.jenis === "batas_waktu") {
        // Batas waktu satu permintaan (bukan batas waktu seluruh pemeriksaan).
        if (alasanCadangan) {
          // Yang melewati batas adalah model cadangan: berhenti, tidak diulang lagi.
          await ktx.pesanLangkah(PESAN_CADANGAN_JUGA_LAMBAT);
          throw new GalatAgen("batas_waktu_cadangan");
        }
        if (cadangan && opsi.sisaUntukCadangan && sisaUlanganPeran(a, peran) > 0) {
          if (opsi.sisaUntukCadangan() >= cfg.cadanganMinMs) {
            ulangan = true;
            await pindahKeCadangan("batas_waktu");
            continue;
          }
          await ktx.pesanLangkah(PESAN_CADANGAN_TIDAK_CUKUP_WAKTU);
        }
        throw new GalatAgen("batas_waktu");
      }
      if (g.status === 400) {
        // Permintaan ditolak. Hanya karena skema atau format permintaan: dialihkan SEKALI ke cadangan (model utama tidak
        // diminta lagi dengan permintaan yang sama). Kunci API salah atau foto rusak tidak dialihkan.
        if (bolehAlihkan400(jenisGalat400(g.message)) && cadangan && waktuCukup() && sisaUlanganPeran(a, peran) > 0) {
          ulangan = true;
          await pindahKeCadangan("format_ditolak", kodeGalat);
          continue;
        }
        throw new GalatAgen("layanan_ai", `HTTP ${kodeGalat}`);
      }
      const bisaUlang = g.status !== null && STATUS_COBA_ULANG.has(g.status);
      if (bisaUlang && sisaUlanganPeran(a, peran) > 0) {
        ulangan = true;
        if (cadangan && waktuCukup()) {
          // Model utama sibuk: coba sekali dengan model cadangan, tanpa jeda.
          await pindahKeCadangan("sibuk");
          continue;
        }
        const jeda = hitungJeda(coba, port.acak ? port.acak() : Math.random(), cfg, ktx.sisaWaktu());
        if (jeda === null) throw new GalatAgen("sibuk");
        await ktx.pesanLangkah(PESAN_SIBUK);
        await port.tidur(jeda, sinyal);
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
