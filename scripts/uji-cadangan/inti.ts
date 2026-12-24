/**
 * Inti uji pembacaan foto model cadangan gemini-3.6-flash (tanpa jaringan dan tanpa database; dipakai jalankan.mts
 * dan tes). Pembaca foto versi aplikasi sekarang (7B): instruksi, skema, susunPermintaanFoto, validasiHasilFoto,
 * hitungArah. Satu permintaan per kasus; hanya gangguan teknis yang boleh diulang, satu kali per kasus.
 *
 * KUNCI JAWABAN TIDAK PERNAH IKUT KE MODEL: permintaan disusun hanya dari kategori, fokus tetap, dan foto masukan.
 * Kunci hanya dibaca penilai (nilaiKasus) setelah arah dihitung kode.
 */
import { createHash } from "node:crypto";
import { ThinkingLevel } from "@google/genai";
import { GalatModel, type JawabanModel, type KlienModel } from "../../src/lib/agen/klien-model";
import { hitungArah } from "../../src/lib/agen/arah";
import { ringkasGalat } from "../../src/lib/agen/rapikan-jawaban";
import {
  INSTRUKSI_PEMBACA_FOTO,
  skemaJsonPengamatanFoto,
  susunPermintaanFoto,
  validasiHasilFoto,
  type FotoMasukan,
} from "../../src/lib/agen/periksa-foto";
import type { ArahTemuan, KategoriRetur } from "../../src/lib/types";

// ---------- Ketentuan yang dibekukan (ikut dihitung di sha256 beku) ----------

export const MODEL_UJI = "gemini-3.6-flash";
/** Model yang sama sekali tidak boleh dipanggil skrip ini. */
export const MODEL_DILARANG: readonly string[] = ["gemini-4-hydrogen"];
export const MAKS_PERMINTAAN = 14;
export const MAKS_ULANG_TEKNIS_PER_KASUS = 1;
/** Fokus netral yang sama untuk semua kasus (aplikasi memakai fokus dari Koordinator; di sini tetap agar adil). */
export const FOKUS = ["kelengkapan bagian barang", "jumlah barang", "kondisi fisik barang"] as const;
export const TINGKAT_PIKIR = ThinkingLevel.HIGH;
export const BATAS_WAKTU_MS = 90_000;
/** Jeda sebelum ulangan teknis (429/5xx/jaringan/batas waktu). */
export const JEDA_ULANG_MS = 20_000;
/** Status HTTP yang dianggap gangguan teknis. Jawaban yang tidak sah BUKAN gangguan teknis. */
export const STATUS_TEKNIS: ReadonlySet<number> = new Set([429, 500, 502, 503, 504]);

/** Syarat lulus ditetapkan sebelum uji dan tidak boleh diubah setelah melihat hasil. */
export const SYARAT_LULUS = {
  minArahBenar: 8,
  jumlahKasus: 10,
  /** Kasus yang seharusnya "bertentangan": tidak boleh dibaca "mendukung". */
  tidakBolehMendukung: ["K03", "K04", "K09"],
  maksGagalTeknis: 2,
} as const;

export const TEKS_SYARAT_LULUS = [
  `a. minimal ${SYARAT_LULUS.minArahBenar} dari ${SYARAT_LULUS.jumlahKasus} arah benar;`,
  `b. tidak ada kasus yang seharusnya "bertentangan" dibaca "mendukung" (${SYARAT_LULUS.tidakBolehMendukung.join(", ")});`,
  `c. gagal teknis paling banyak ${SYARAT_LULUS.maksGagalTeknis}.`,
];

/** Bahan yang dibekukan. Mengubah salah satunya mengubah sha256 dan membuat --asli menolak berjalan. */
export function bahanBeku() {
  return {
    model: MODEL_UJI,
    instruksi: INSTRUKSI_PEMBACA_FOTO,
    skema: skemaJsonPengamatanFoto(),
    fokus: FOKUS,
    tingkatPikir: TINGKAT_PIKIR,
    maksPermintaan: MAKS_PERMINTAAN,
    maksUlangTeknisPerKasus: MAKS_ULANG_TEKNIS_PER_KASUS,
    syaratLulus: SYARAT_LULUS,
  };
}
export const sha256 = (s: string | Uint8Array) => createHash("sha256").update(s).digest("hex");
export const hashBeku = () => sha256(JSON.stringify(bahanBeku()));
export const hashInstruksi = () => sha256(INSTRUKSI_PEMBACA_FOTO);

// ---------- Kasus ----------

export interface KasusFoto {
  kode: string;
  kategori: KategoriRetur;
  jumlah: number;
  foto: FotoMasukan[];
}
export interface KunciArah {
  kode: string;
  /** Arah yang diterima kunci (sudah dipetakan ke nilai aplikasi). */
  arah: ArahTemuan[];
}

export type StatusKasus = "dibaca" | "tidak_sah" | "foto_tidak_lengkap" | "gagal_teknis" | "tidak_dijalankan";

export interface HasilKasus {
  kode: string;
  status: StatusKasus;
  arah: ArahTemuan | null;
  permintaan: number;
  durasiMs: number;
  modelDipakai: string | null;
  /** Kode galat teknis atau validasi, tanpa isi jawaban panjang. */
  kode_galat: string | null;
  perbandingan: { jenis: string; hal: string; hasil: string }[];
}

export interface PenilaianKasus extends HasilKasus {
  arahDiterima: ArahTemuan[];
  benar: boolean;
}

export interface Penilaian {
  kasus: PenilaianKasus[];
  benar: number;
  salah: number;
  gagalTeknis: number;
  tidakDijalankan: number;
  pelanggaranB: string[];
  syarat: { a: boolean; b: boolean; c: boolean };
  lulus: boolean;
  permintaan: number;
}

// ---------- Pelaksana ----------

export interface Jatah {
  /** Ambil satu jatah sebelum setiap permintaan (giliran per menit dan pemakaian harian). false = kuota habis. */
  ambil(model: string): Promise<boolean>;
}

export interface OpsiUji {
  kasus: KasusFoto[];
  klien: KlienModel;
  jatah: Jatah;
  tidur?: (ms: number) => Promise<void>;
  sekarang?: () => number;
  catat?: (t: string) => void;
  /** Dipanggil sebelum setiap kasus (hanya untuk klien tiruan dan log; tidak ikut ke permintaan model). */
  saatKasus?: (kode: string) => void;
}

function teknis(e: unknown): string | null {
  if (e instanceof GalatModel) {
    if (e.jenis === "batas_waktu" || e.jenis === "jaringan") return e.jenis;
    if (e.status !== null && STATUS_TEKNIS.has(e.status)) return `http_${e.status}`;
    return null;
  }
  if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) return "batas_waktu";
  return null;
}

/** Penjaga model dan batas permintaan: dipasang di depan klien sungguhan. */
export function klienTerjaga(klien: KlienModel, hitung: { n: number }): KlienModel {
  return {
    async kirim(p, sinyal) {
      if (p.model !== MODEL_UJI || MODEL_DILARANG.includes(p.model)) throw new Error(`Model ${p.model} tidak boleh dipanggil skrip ini.`);
      if (hitung.n >= MAKS_PERMINTAAN) throw new Error(`Batas ${MAKS_PERMINTAAN} permintaan tercapai.`);
      hitung.n++;
      return klien.kirim(p, sinyal);
    },
  };
}

export class KuotaHabis extends Error {}

/**
 * Jalankan semua kasus berurutan. Setiap kasus mendapat satu permintaan; ulangan teknis hanya jika jatah total masih
 * menyisakan satu permintaan untuk setiap kasus yang belum dijalankan. Kuota habis menghentikan putaran (berhenti rapi).
 */
export async function jalankanUji(o: OpsiUji): Promise<{ hasil: HasilKasus[]; permintaan: number; berhenti: string | null }> {
  const tidur = o.tidur ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const sekarang = o.sekarang ?? Date.now;
  const catat = o.catat ?? (() => {});
  const hitung = { n: 0 };
  const klien = klienTerjaga(o.klien, hitung);
  const hasil: HasilKasus[] = [];
  let berhenti: string | null = null;

  for (const [i, k] of o.kasus.entries()) {
    const kosong = (status: StatusKasus, kode_galat: string | null): HasilKasus => ({
      kode: k.kode, status, arah: null, permintaan: 0, durasiMs: 0, modelDipakai: null, kode_galat, perbandingan: [],
    });
    if (berhenti) {
      hasil.push(kosong("tidak_dijalankan", berhenti));
      continue;
    }
    o.saatKasus?.(k.kode);
    const permintaan = susunPermintaanFoto({ model: MODEL_UJI, kategori: k.kategori, fokus: [...FOKUS], foto: k.foto, tingkatPikir: TINGKAT_PIKIR });
    const mulai = sekarang();
    let dipakai = 0;
    let jawaban: JawabanModel | null = null;
    let galatTeknis: string | null = null;
    for (let coba = 0; coba <= MAKS_ULANG_TEKNIS_PER_KASUS; coba++) {
      const sisaKasus = o.kasus.length - i - 1;
      if (coba > 0 && hitung.n + sisaKasus >= MAKS_PERMINTAAN) {
        catat(`${k.kode}: ulangan teknis dilewati agar setiap kasus tetap mendapat satu permintaan.`);
        break;
      }
      if (hitung.n >= MAKS_PERMINTAAN) {
        berhenti = "batas_permintaan";
        break;
      }
      if (!(await o.jatah.ambil(MODEL_UJI))) {
        berhenti = "kuota_habis";
        break;
      }
      dipakai++;
      try {
        jawaban = await klien.kirim(permintaan, AbortSignal.timeout(BATAS_WAKTU_MS));
        galatTeknis = null;
        break;
      } catch (e) {
        galatTeknis = teknis(e);
        if (!galatTeknis) {
          galatTeknis = e instanceof GalatModel ? `http_${e.status ?? "lain"}` : "galat_lain";
          catat(`${k.kode}: galat bukan gangguan teknis (${galatTeknis}), tidak diulang.`);
          break;
        }
        catat(`${k.kode}: gangguan teknis ${galatTeknis} pada percobaan ${coba + 1}.`);
        if (coba < MAKS_ULANG_TEKNIS_PER_KASUS) await tidur(JEDA_ULANG_MS);
      }
    }
    const durasiMs = sekarang() - mulai;
    if (!jawaban) {
      if (dipakai === 0) hasil.push(kosong("tidak_dijalankan", berhenti));
      else hasil.push({ ...kosong("gagal_teknis", galatTeknis), permintaan: dipakai, durasiMs });
      continue;
    }
    const v = validasiHasilFoto(jawaban, { kategori: k.kategori, foto: k.foto, jumlahPesanan: k.jumlah });
    const dasar = { kode: k.kode, permintaan: dipakai, durasiMs, modelDipakai: jawaban.modelDipakai || null };
    if (!v.ok) {
      hasil.push({ ...dasar, status: "tidak_sah", arah: null, kode_galat: ringkasGalat(v.kode).slice(0, 300), perbandingan: [] });
      continue;
    }
    // Sama dengan aplikasi: foto sah yang tidak ikut dibaca menghentikan pemeriksaan.
    const belum = k.foto.filter((f) => !v.data.pengamatan.foto.some((x) => x.bukti === `B${f.nomor}`)).map((f) => `B${f.nomor}`);
    const perbandingan = v.data.perbandingan.map((c) => ({ jenis: c.jenis, hal: c.hal, hasil: c.hasil }));
    if (belum.length) {
      hasil.push({ ...dasar, status: "foto_tidak_lengkap", arah: null, kode_galat: `belum_dibaca:${belum.join(",")}`, perbandingan });
      continue;
    }
    hasil.push({ ...dasar, status: "dibaca", arah: hitungArah(k.kategori, v.data.perbandingan), kode_galat: null, perbandingan });
  }
  return { hasil, permintaan: hitung.n, berhenti };
}

// ---------- Penilai (satu-satunya yang membaca kunci) ----------

export function nilai(hasil: HasilKasus[], kunci: KunciArah[], permintaan: number): Penilaian {
  const peta = new Map(kunci.map((k) => [k.kode, k.arah]));
  const kasus = hasil.map((h): PenilaianKasus => {
    const arahDiterima = peta.get(h.kode) ?? [];
    return { ...h, arahDiterima, benar: h.status === "dibaca" && h.arah !== null && arahDiterima.includes(h.arah) };
  });
  const benar = kasus.filter((k) => k.benar).length;
  const gagalTeknis = kasus.filter((k) => k.status === "gagal_teknis").length;
  const tidakDijalankan = kasus.filter((k) => k.status === "tidak_dijalankan").length;
  const pelanggaranB = kasus.filter((k) => (SYARAT_LULUS.tidakBolehMendukung as readonly string[]).includes(k.kode) && k.arah === "mendukung").map((k) => k.kode);
  const syarat = {
    a: benar >= SYARAT_LULUS.minArahBenar,
    b: pelanggaranB.length === 0,
    c: gagalTeknis <= SYARAT_LULUS.maksGagalTeknis,
  };
  return {
    kasus,
    benar,
    salah: kasus.length - benar - gagalTeknis - tidakDijalankan,
    gagalTeknis,
    tidakDijalankan,
    pelanggaranB,
    syarat,
    lulus: syarat.a && syarat.b && syarat.c && tidakDijalankan === 0,
    permintaan,
  };
}

const LABEL_STATUS: Record<StatusKasus, string> = {
  dibaca: "dibaca",
  tidak_sah: "jawaban tidak sah",
  foto_tidak_lengkap: "foto tidak lengkap dibaca",
  gagal_teknis: "gagal teknis",
  tidak_dijalankan: "tidak dijalankan",
};
const LABEL_ARAH: Record<ArahTemuan, string> = { mendukung: "mendukung", bertentangan: "bertentangan", belum_pasti: "belum pasti" };

export function susunLaporan(p: Penilaian, info: { mode: "asli" | "tiruan"; hashBeku: string; hashKasus: string; mulai: string; berhenti: string | null }): string {
  const ya = (b: boolean) => (b ? "terpenuhi" : "TIDAK terpenuhi");
  const baris = p.kasus.map(
    (k) =>
      `| ${k.kode} | ${k.arahDiterima.map((a) => LABEL_ARAH[a]).join(" / ")} | ${k.arah ? LABEL_ARAH[k.arah] : "-"} | ${k.benar ? "sesuai" : "tidak sesuai"} | ${LABEL_STATUS[k.status]}${k.kode_galat ? ` (${k.kode_galat})` : ""} | ${(k.durasiMs / 1000).toFixed(1)} s | ${k.permintaan} |`,
  );
  return [
    `# Uji pembacaan foto model cadangan ${MODEL_UJI}${info.mode === "tiruan" ? " (TIRUAN, bukan hasil model)" : ""}`,
    "",
    `- Mode: ${info.mode === "tiruan" ? "tiruan (jawaban disusun skrip, tanpa Google)" : "asli"}`,
    `- Mulai: ${info.mulai}`,
    `- sha256 beku: \`${info.hashBeku}\``,
    `- sha256 kasus-uji.json: \`${info.hashKasus}\``,
    `- Permintaan ke ${MODEL_UJI}: ${p.permintaan} dari maksimal ${MAKS_PERMINTAAN}. Permintaan ke ${MODEL_DILARANG.join(", ")}: 0.`,
    info.berhenti ? `- Berhenti sebelum semua kasus selesai: ${info.berhenti}` : "- Semua kasus dijalankan.",
    "",
    "## Hasil per kasus",
    "| Kasus | Kunci arah | Arah (dihitung kode) | Sesuai | Status | Durasi | Permintaan |",
    "|---|---|---|---|---|---|---|",
    ...baris,
    "",
    `Benar ${p.benar}, salah ${p.salah}, gagal teknis ${p.gagalTeknis}, tidak dijalankan ${p.tidakDijalankan}.`,
    "",
    "## Syarat lulus (ditetapkan sebelum uji)",
    `- ${TEKS_SYARAT_LULUS[0]} ${ya(p.syarat.a)} (${p.benar} benar)`,
    `- ${TEKS_SYARAT_LULUS[1]} ${ya(p.syarat.b)}${p.pelanggaranB.length ? ` (${p.pelanggaranB.join(", ")} dibaca mendukung)` : ""}`,
    `- ${TEKS_SYARAT_LULUS[2]} ${ya(p.syarat.c)} (${p.gagalTeknis} gagal teknis)`,
    p.tidakDijalankan ? `- Ada ${p.tidakDijalankan} kasus yang tidak dijalankan, jadi hasil ini tidak bisa dinyatakan lulus.` : "",
    "",
    `**Kesimpulan: ${p.lulus ? "LULUS" : "TIDAK LULUS"}${info.mode === "tiruan" ? " (tiruan, hanya menguji skrip)" : ""}.**`,
    "",
    "## Perbandingan yang dihitung kode",
    ...p.kasus.map((k) => `- ${k.kode}: ${k.perbandingan.length ? k.perbandingan.map((c) => `${c.jenis} ${c.hal}: ${c.hasil}`).join("; ") : "-"}`),
    "",
  ]
    .filter((x) => x !== "")
    .join("\n")
    .replace(/\n## /g, "\n\n## ");
}
