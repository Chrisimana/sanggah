/**
 * Satu putaran uji: menjalankan kasus satu per satu lewat pelaksana, dengan anggaran permintaan, jeda per menit,
 * berhenti rapi bila anggaran atau kuota habis, dan bisa dilanjutkan tanpa mengulang kasus yang sudah selesai.
 * Hanya gagal teknis yang diulang, satu kali. Jawaban yang salah tidak pernah diulang.
 * Berhenti juga bila 3 kasus berturut-turut gagal karena format jawaban (supaya kuota tidak terbuang), dan bila
 * pemeriksaan sebelum kasus (misalnya sha256 instruksi beku) melaporkan perubahan.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { KasusSiap, MasukanKasus } from "./muat";
import { nilaiKasus, teknis, type HasilMentah, type Penilaian, type Permintaan } from "./nilai";

/**
 * Batas satu putaran (disepakati pemilik proyek pada 24 Desember 2026): foto = model foto utama (gemini-4-hydrogen),
 * cadangan = model foto cadangan (gemini-3.6-flash), agen = model teks (gemini-3.5-flash-lite).
 */
export const ANGGARAN_BAWAAN: Readonly<Permintaan> = { foto: 17, cadangan: 17, agen: 110 };
/**
 * Pemakaian terburuk satu pemeriksaan: jatah 6 utama + 2 ulangan teks + 2 ulangan foto. Model foto paling banyak
 * 1 baca + 2 ulangan, dan semuanya bisa jatuh ke model utama ATAU ke cadangan; model teks paling banyak 8.
 * Kasus hanya dimulai bila sisa anggaran setiap model cukup untuk ini.
 */
export const TERBURUK_PER_PEMERIKSAAN: Readonly<Permintaan> = { foto: 3, cadangan: 3, agen: 8 };
/** Berhenti bila sekian kasus berturut-turut gagal karena format jawaban. */
export const MAKS_FORMAT_BERUNTUN = 3;

/** Kasus gagal karena format jawaban AI (pemeriksaan atau uji argumen). */
export function gagalFormat(h: HasilMentah): boolean {
  return h.kodeGalat === "keluaran_tidak_sah" || h.kodeGalatArgumen === "keluaran_tidak_sah";
}

export class KuotaHabis extends Error {
  constructor(pesan: string) {
    super(pesan);
    this.name = "KuotaHabis";
  }
}

export interface Pelaksana {
  /** Menjalankan alur pengguna untuk satu kasus dengan sesi baru. Tidak pernah menerima kunci jawaban. */
  jalankan(masukan: MasukanKasus): Promise<HasilMentah>;
  /** Tunggu sampai batas per menit model longgar lagi. */
  tungguGiliran(): Promise<void>;
}

export interface CatatanKasus {
  id: string;
  percobaan: HasilMentah[];
  penilaian: Penilaian;
}

export interface Progres {
  versi: 1 | 2;
  sha256Berkas: string;
  /** Urutan putaran; naik setiap kali skrip dijalankan ulang untuk melanjutkan. */
  putaran: number;
  anggaran: Permintaan;
  /** Terpakai di putaran ini (dibatasi anggaran). */
  terpakai: Permintaan;
  /** Terpakai di semua putaran. */
  terpakaiTotal: Permintaan;
  selesai: CatatanKasus[];
  /** Percobaan kasus yang terpotong (mis. kuota habis sebelum ulangan); dihitung saat dilanjutkan. */
  tertunda: Record<string, HasilMentah[]>;
  berhenti: null | { alasan: "anggaran" | "kuota_habis" | "galat" | "format" | "berubah"; pesan: string; pada: string };
}

const nol = (): Permintaan => ({ foto: 0, cadangan: 0, agen: 0 });

export function muatProgres(path: string, sha256: string, anggaran: Permintaan): Progres {
  if (existsSync(path)) {
    const p = JSON.parse(readFileSync(path, "utf8")) as Progres;
    if (p.sha256Berkas !== sha256) {
      throw new Error(`Progres di ${path} dibuat dari berkas kasus lain (sha256 berbeda). Pakai folder keluaran baru.`);
    }
    return {
      ...p,
      versi: 2,
      tertunda: p.tertunda ?? {},
      putaran: p.putaran + 1,
      anggaran,
      terpakai: nol(),
      terpakaiTotal: { ...nol(), ...p.terpakaiTotal },
      berhenti: null,
    };
  }
  return {
    versi: 2,
    sha256Berkas: sha256,
    putaran: 1,
    anggaran,
    terpakai: nol(),
    terpakaiTotal: nol(),
    selesai: [],
    tertunda: {},
    berhenti: null,
  };
}

function simpan(path: string, p: Progres) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(p, null, 2));
}

const MODEL: (keyof Permintaan)[] = ["foto", "cadangan", "agen"];
/**
 * Syarat mulai satu pemeriksaan untuk uji ulang kecil: anggarannya terlalu kecil untuk perkiraan terburuk, jadi batas
 * keras per model dijaga kuota harian server (AI_BATAS_HARIAN diisi pemakaian hari ini ditambah anggaran sebelum server
 * dan skrip dijalankan). Skrip hanya memulai pemeriksaan bila masih ada minimal 1 permintaan model foto (utama atau
 * cadangan) dan 5 permintaan model teks (Koordinator 3 + Pembela + Penguji).
 */
export const SYARAT_MULAI_UJI_ULANG = { fotoGabungan: 1, agen: 5 } as const;

function cukup(p: Progres, syarat?: { fotoGabungan: number; agen: number }): boolean {
  const sisa = (m: keyof Permintaan) => p.anggaran[m] - p.terpakai[m];
  if (syarat) return sisa("foto") + sisa("cadangan") >= syarat.fotoGabungan && sisa("agen") >= syarat.agen;
  return MODEL.every((m) => sisa(m) >= TERBURUK_PER_PEMERIKSAAN[m]);
}
const teksSisa = (p: Progres) => MODEL.map((m) => `${m} ${p.anggaran[m] - p.terpakai[m]}`).join(", ");

/** Jumlah kasus terakhir yang berturut-turut gagal karena format (dari kasus yang sudah dinilai). */
function formatBeruntun(p: Progres): number {
  let n = 0;
  for (let i = p.selesai.length - 1; i >= 0; i--) {
    const c = p.selesai[i];
    if (!gagalFormat(c.percobaan[c.percobaan.length - 1])) break;
    n++;
  }
  return n;
}

export async function jalankanPutaran(opsi: {
  kasus: KasusSiap[];
  sha256: string;
  pelaksana: Pelaksana;
  pathProgres: string;
  anggaran?: Permintaan;
  catat?: (pesan: string) => void;
  /** Dipanggil sebelum setiap kasus; pesan berarti ada yang berubah (misalnya instruksi beku) dan putaran berhenti. */
  cekSebelumKasus?: () => string | null;
  /** Uji ulang kecil: syarat mulai pemeriksaan (lihat SYARAT_MULAI_UJI_ULANG); bawaan perkiraan terburuk. */
  syaratMulai?: { fotoGabungan: number; agen: number };
}): Promise<Progres> {
  const catat = opsi.catat ?? (() => {});
  const p = muatProgres(opsi.pathProgres, opsi.sha256, opsi.anggaran ?? { ...ANGGARAN_BAWAAN });
  if (formatBeruntun(p) >= MAKS_FORMAT_BERUNTUN) {
    p.berhenti = { alasan: "format", pesan: `${MAKS_FORMAT_BERUNTUN} kasus berturut-turut gagal karena format jawaban.`, pada: "-" };
    simpan(opsi.pathProgres, p);
    return p;
  }
  const sudah = new Set(p.selesai.map((s) => s.id));

  for (const { masukan, kunci } of opsi.kasus) {
    if (sudah.has(masukan.id)) {
      catat(`${masukan.id}: sudah selesai, dilewati.`);
      continue;
    }
    const percobaan: HasilMentah[] = [...(p.tertunda[masukan.id] ?? [])];
    try {
      // Jawaban yang bukan gagal teknis tidak pernah diulang, juga bila tersimpan di putaran sebelumnya.
      const sudahFinal = () => percobaan.length > 0 && !teknis(percobaan[percobaan.length - 1]);
      for (let ke = percobaan.length; ke < 2 && !sudahFinal(); ke++) {
        if (!cukup(p, opsi.syaratMulai)) {
          p.berhenti = {
            alasan: "anggaran",
            pesan: `Sisa anggaran ${teksSisa(p)}; kurang untuk satu pemeriksaan lagi.`,
            pada: masukan.id,
          };
          break;
        }
        const berubah = opsi.cekSebelumKasus?.() ?? null;
        if (berubah) {
          p.berhenti = { alasan: "berubah", pesan: berubah, pada: masukan.id };
          break;
        }
        await opsi.pelaksana.tungguGiliran();
        catat(`${masukan.id}: mulai${ke ? " (ulang sekali karena gangguan teknis)" : ""}.`);
        const h = await opsi.pelaksana.jalankan(masukan);
        percobaan.push(h);
        for (const m of MODEL) {
          p.terpakai[m] += h.permintaan[m] ?? 0;
          p.terpakaiTotal[m] += h.permintaan[m] ?? 0;
        }
        p.tertunda[masukan.id] = percobaan;
        simpan(opsi.pathProgres, p);
        if (!teknis(h)) break;
        catat(`${masukan.id}: gagal teknis (${h.kodeGalat}).`);
      }
    } catch (e) {
      const kuota = e instanceof KuotaHabis;
      p.berhenti = { alasan: kuota ? "kuota_habis" : "galat", pesan: (e as Error).message, pada: masukan.id };
    }
    if (percobaan.length && (!p.berhenti || percobaan.some((h) => !teknis(h)) || percobaan.length === 2)) {
      const akhir = percobaan[percobaan.length - 1];
      const penilaian = nilaiKasus(akhir, kunci);
      // Durasi dan permintaan dijumlah dari semua percobaan, termasuk yang gagal teknis.
      penilaian.durasiMs = percobaan.reduce((n, h) => n + h.durasiMs, 0);
      penilaian.permintaan = {
        foto: percobaan.reduce((n, h) => n + h.permintaan.foto, 0),
        cadangan: percobaan.reduce((n, h) => n + (h.permintaan.cadangan ?? 0), 0),
        agen: percobaan.reduce((n, h) => n + h.permintaan.agen, 0),
      };
      p.selesai.push({ id: masukan.id, percobaan, penilaian });
      delete p.tertunda[masukan.id];
      catat(`${masukan.id}: ${p.selesai[p.selesai.length - 1].penilaian.hasil}.`);
      if (!p.berhenti && formatBeruntun(p) >= MAKS_FORMAT_BERUNTUN) {
        p.berhenti = {
          alasan: "format",
          pesan: `${MAKS_FORMAT_BERUNTUN} kasus berturut-turut gagal karena format jawaban; putaran dihentikan agar kuota tidak terbuang.`,
          pada: masukan.id,
        };
      }
    }
    simpan(opsi.pathProgres, p);
    if (p.berhenti) {
      catat(`Berhenti di ${p.berhenti.pada}: ${p.berhenti.pesan}`);
      break;
    }
  }
  simpan(opsi.pathProgres, p);
  return p;
}
