/**
 * Satu putaran uji: menjalankan kasus satu per satu lewat pelaksana, dengan anggaran permintaan, jeda per menit,
 * berhenti rapi bila anggaran atau kuota habis, dan bisa dilanjutkan tanpa mengulang kasus yang sudah selesai.
 * Hanya gagal teknis yang diulang, satu kali. Jawaban yang salah tidak pernah diulang.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { KasusSiap, MasukanKasus } from "./muat";
import { nilaiKasus, teknis, type HasilMentah, type Penilaian } from "./nilai";

/** Batas satu putaran (disepakati pemilik proyek). */
export const ANGGARAN_BAWAAN = { foto: 17, agen: 90 } as const;
/**
 * Pemakaian terburuk satu pemeriksaan: jatah 6 utama + 2 ulangan. Model foto paling banyak 1 baca + 2 ulangan,
 * model agen paling banyak 8 dikurangi baca foto pertama. Kasus hanya dimulai bila sisa anggaran cukup untuk ini.
 */
export const TERBURUK_PER_PEMERIKSAAN = { foto: 3, agen: 8 } as const;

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
  versi: 1;
  sha256Berkas: string;
  /** Urutan putaran; naik setiap kali skrip dijalankan ulang untuk melanjutkan. */
  putaran: number;
  anggaran: { foto: number; agen: number };
  /** Terpakai di putaran ini (dibatasi anggaran). */
  terpakai: { foto: number; agen: number };
  /** Terpakai di semua putaran. */
  terpakaiTotal: { foto: number; agen: number };
  selesai: CatatanKasus[];
  /** Percobaan kasus yang terpotong (mis. kuota habis sebelum ulangan); dihitung saat dilanjutkan. */
  tertunda: Record<string, HasilMentah[]>;
  berhenti: null | { alasan: "anggaran" | "kuota_habis" | "galat"; pesan: string; pada: string };
}

export function muatProgres(path: string, sha256: string, anggaran: { foto: number; agen: number }): Progres {
  if (existsSync(path)) {
    const p = JSON.parse(readFileSync(path, "utf8")) as Progres;
    if (p.sha256Berkas !== sha256) {
      throw new Error(`Progres di ${path} dibuat dari berkas kasus lain (sha256 berbeda). Pakai folder keluaran baru.`);
    }
    return { ...p, tertunda: p.tertunda ?? {}, putaran: p.putaran + 1, anggaran, terpakai: { foto: 0, agen: 0 }, berhenti: null };
  }
  return {
    versi: 1,
    sha256Berkas: sha256,
    putaran: 1,
    anggaran,
    terpakai: { foto: 0, agen: 0 },
    terpakaiTotal: { foto: 0, agen: 0 },
    selesai: [],
    tertunda: {},
    berhenti: null,
  };
}

function simpan(path: string, p: Progres) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(p, null, 2));
}

function cukup(p: Progres): boolean {
  return (
    p.anggaran.foto - p.terpakai.foto >= TERBURUK_PER_PEMERIKSAAN.foto &&
    p.anggaran.agen - p.terpakai.agen >= TERBURUK_PER_PEMERIKSAAN.agen
  );
}

export async function jalankanPutaran(opsi: {
  kasus: KasusSiap[];
  sha256: string;
  pelaksana: Pelaksana;
  pathProgres: string;
  anggaran?: { foto: number; agen: number };
  catat?: (pesan: string) => void;
}): Promise<Progres> {
  const catat = opsi.catat ?? (() => {});
  const p = muatProgres(opsi.pathProgres, opsi.sha256, opsi.anggaran ?? { ...ANGGARAN_BAWAAN });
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
        if (!cukup(p)) {
          p.berhenti = {
            alasan: "anggaran",
            pesan: `Sisa anggaran foto ${p.anggaran.foto - p.terpakai.foto}, agen ${p.anggaran.agen - p.terpakai.agen}; kurang untuk satu pemeriksaan lagi.`,
            pada: masukan.id,
          };
          break;
        }
        await opsi.pelaksana.tungguGiliran();
        catat(`${masukan.id}: mulai${ke ? " (ulang sekali karena gangguan teknis)" : ""}.`);
        const h = await opsi.pelaksana.jalankan(masukan);
        percobaan.push(h);
        p.terpakai.foto += h.permintaan.foto;
        p.terpakai.agen += h.permintaan.agen;
        p.terpakaiTotal.foto += h.permintaan.foto;
        p.terpakaiTotal.agen += h.permintaan.agen;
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
        agen: percobaan.reduce((n, h) => n + h.permintaan.agen, 0),
      };
      p.selesai.push({ id: masukan.id, percobaan, penilaian });
      delete p.tertunda[masukan.id];
      catat(`${masukan.id}: ${p.selesai[p.selesai.length - 1].penilaian.hasil}.`);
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
