import { ApiError, GoogleGenAI, type Content, type GenerateContentConfig, type FunctionCall } from "@google/genai";

/**
 * Lapisan tipis di atas SDK Gemini. Modul ini tidak membaca variabel lingkungan dan tidak
 * mencatat isi permintaan, supaya bisa diganti klien tiruan saat pengujian.
 */

export interface PermintaanModel {
  model: string;
  contents: Content[];
  config: GenerateContentConfig;
}

export interface PemakaianToken {
  masuk: number;
  keluar: number;
  pikir: number;
}

export interface JawabanModel {
  /** Giliran model apa adanya (termasuk thought signature) untuk dikirim balik tanpa diubah. */
  konten: Content | undefined;
  teks: string | undefined;
  panggilanFungsi: FunctionCall[];
  pemakaian: PemakaianToken;
  /** Nama model yang dilaporkan Google, atau nama yang diminta jika tidak dilaporkan. */
  modelDipakai: string;
  alasanSelesai: string | undefined;
}

export interface KlienModel {
  kirim(permintaan: PermintaanModel, signal?: AbortSignal): Promise<JawabanModel>;
}

/** Galat dari layanan model dengan status HTTP, tanpa isi permintaan. */
export class GalatModel extends Error {
  constructor(
    readonly status: number | null,
    readonly jenis: "batas_waktu" | "jaringan" | "api",
    pesan: string,
  ) {
    super(pesan);
    this.name = "GalatModel";
  }
}

/**
 * Tolak saat sinyal dibatalkan. Dipakai untuk berpacu dengan panggilan SDK: di server Next.js,
 * fetch global dibungkus Next dan pembatalan tidak selalu memutus permintaan (uji tahap 4: 291 detik).
 */
function saatDibatalkan(signal: AbortSignal | undefined): Promise<never> {
  return new Promise((_, gagal) => {
    if (!signal) return;
    const tolak = () => gagal(Object.assign(new Error("dibatalkan"), { name: "TimeoutError" }));
    if (signal.aborted) tolak();
    else signal.addEventListener("abort", tolak, { once: true });
  });
}

/** opsi.fetch hanya untuk uji (fetch tiruan); aplikasi memakai fetch bawaan. */
export function buatKlienGemini(apiKey: string, opsi: { fetch?: typeof fetch } = {}): KlienModel {
  const ai = new GoogleGenAI({ apiKey, ...(opsi.fetch ? { httpOptions: { fetch: opsi.fetch } } : {}) });
  return {
    async kirim({ model, contents, config }, signal) {
      try {
        const r = await Promise.race([
          ai.models.generateContent({ model, contents, config: { ...config, abortSignal: signal } }),
          saatDibatalkan(signal),
        ]);
        const u = r.usageMetadata;
        const konten = r.candidates?.[0]?.content;
        // Teks disusun sendiri dari bagian teks (tanpa bagian pikiran), agar SDK tidak mencetak peringatan
        // ke log saat jawaban berisi function call.
        const bagianTeks = (konten?.parts ?? []).filter((p) => typeof p.text === "string" && !p.thought);
        return {
          konten,
          teks: bagianTeks.length ? bagianTeks.map((p) => p.text).join("") : undefined,
          panggilanFungsi: r.functionCalls ?? [],
          pemakaian: {
            masuk: (u?.promptTokenCount ?? 0) + (u?.toolUsePromptTokenCount ?? 0),
            keluar: u?.candidatesTokenCount ?? 0,
            pikir: u?.thoughtsTokenCount ?? 0,
          },
          modelDipakai: r.modelVersion ?? model,
          alasanSelesai: r.candidates?.[0]?.finishReason,
        };
      } catch (e) {
        if (e instanceof ApiError) {
          // Pesan Google bisa berisi detail permintaan; simpan potongan (maks 1.000 karakter) tanpa kunci.
          throw new GalatModel(e.status, "api", ringkasPesan(e.message));
        }
        if (e instanceof Error && (e.name === "AbortError" || e.name === "TimeoutError")) {
          throw new GalatModel(null, "batas_waktu", "Batas waktu permintaan habis.");
        }
        throw new GalatModel(null, "jaringan", "Layanan AI tidak bisa dihubungi.");
      }
    },
  };
}

/**
 * Jenis galat 400 dari pesan Google (pesan tidak disimpan, hanya jenisnya):
 * - kunci_api: kunci API salah, kedaluwarsa, atau tidak diizinkan;
 * - foto: foto tidak bisa diproses;
 * - skema: skema jawaban atau deklarasi alat ditolak;
 * - format: format permintaan lain ditolak (pesan umum "invalid argument" tanpa keterangan foto atau kunci).
 * Urutan pemeriksaan: kunci, foto, skema, lalu format.
 */
export type Jenis400 = "kunci_api" | "foto" | "skema" | "format";
export function jenisGalat400(pesan: string): Jenis400 {
  if (/api[_ ]?key|key expired|permission[_ ]denied|unregistered callers|credential/i.test(pesan)) return "kunci_api";
  if (/image|inline_?data|base64|unable to process input/i.test(pesan)) return "foto";
  if (/schema|function_?declarations|generation_?config|invalid json payload|unknown name|\benum\b|response_?mime/i.test(pesan)) {
    return "skema";
  }
  return "format";
}
/** Galat 400 yang boleh dialihkan sekali ke model foto cadangan: hanya karena skema atau format permintaan. */
export const bolehAlihkan400 = (j: Jenis400) => j === "skema" || j === "format";

/** Pesan galat Google sampai 1.000 karakter, dengan kunci API disamarkan. */
export function ringkasPesan(pesan: string) {
  return pesan
    .replace(/key=[^&\s"]+/gi, "key=***")
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "***")
    .slice(0, 1000);
}
