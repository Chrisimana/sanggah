import type { FunctionCall } from "@google/genai";
import { ATURAN_SHOPEE } from "@/data/aturan-shopee";
import { JENIS_FOTO_AWAL, JENIS_FOTO_RETUR } from "@/lib/foto-dibaca";
import { jenisBacaan } from "./periksa-foto";
import type { KategoriRetur, JenisFoto } from "@/lib/types";
import { GalatModel, type JawabanModel, type KlienModel, type PermintaanModel } from "./klien-model";

/**
 * Klien AI TIRUAN untuk uji tampilan di komputer pengembang. Tidak pernah memanggil Google.
 * Aktif hanya jika NODE_ENV bukan production DAN SANGGAH_AI_TIRUAN=1 (lihat modeAiTiruan). Build produksi
 * (next build/next start) selalu memakai NODE_ENV=production, jadi mode ini tidak bisa menyala di Vercel.
 *
 * Skenario dipilih dari penanda di nama produk kasus. Pekerjaan diberi tahu server lewat opsi.pekerjaan:
 * "baru" (pemeriksaan yang membaca foto), "lanjutan" (Lanjutkan pemeriksaan, hasil baca foto tersimpan), dan
 * "argumen" (Lanjutkan uji argumen).
 *   [tiruan:sibuk-setelah-foto]  baru: foto terbaca, lalu semua permintaan berikutnya dijawab 503. lanjutan: berhasil.
 *   [tiruan:sibuk-lagi]          seperti sibuk-setelah-foto, tetapi pekerjaan lanjutan juga dijawab 503.
 *   [tiruan:pembela-gagal]       baru seperti sibuk-setelah-foto. lanjutan: syarat dinilai, jawaban Pembela tidak sah
 *                               (juga setelah perbaikan format). argumen: berhasil.
 *   [tiruan:pembela-gagal-lagi]  seperti pembela-gagal, tetapi Pembela juga gagal pada pekerjaan argumen.
 *   [tiruan:penguji-gagal]       baru seperti sibuk-setelah-foto. lanjutan: Pembela berhasil, Penguji dijawab 503.
 *                               argumen: berhasil (Pembela tidak dipanggil lagi karena hasilnya tersimpan).
 *   [tiruan:sibuk]               semua permintaan dijawab 503.
 *   [tiruan:barang-berbeda]      semua berhasil; pembaca foto menilai barang di foto retur berbeda (warna).
 *   [tiruan:cadangan]            permintaan foto pertama dijawab 503, jadi model foto cadangan (bila aktif) yang
 *                               membaca foto; sisanya berhasil.
 *   [tiruan:argumen]             semua berhasil; Pembela menyusun tiga argumen dan Penguji menilainya bertahan, lemah,
 *                               dan gugur, masing-masing dengan Celah dan Penilaian (untuk uji tampilan argumen).
 *   tanpa penanda                semua permintaan berhasil.
 */

export function modeAiTiruan(env: Record<string, string | undefined> = process.env): boolean {
  return env.NODE_ENV !== "production" && env.SANGGAH_AI_TIRUAN === "1";
}

export const SKENARIO_TIRUAN = [
  "sibuk-setelah-foto",
  "sibuk-lagi",
  "pembela-gagal-lagi",
  "pembela-gagal",
  "penguji-gagal",
  "sibuk",
  "barang-berbeda",
  "cadangan",
  "argumen",
] as const;
export type SkenarioTiruan = "berhasil" | (typeof SKENARIO_TIRUAN)[number];
export type PekerjaanTiruan = "baru" | "lanjutan" | "argumen";

export function skenarioDariProduk(produk: string | null | undefined): SkenarioTiruan {
  const m = /\[tiruan:([a-z-]+)\]/.exec(produk ?? "");
  return (SKENARIO_TIRUAN as readonly string[]).includes(m?.[1] ?? "") ? (m![1] as SkenarioTiruan) : "berhasil";
}

/** Apa yang terjadi pada satu permintaan: berhasil, dijawab 503, atau dijawab dengan JSON yang tidak sah. */
export function aksiTiruan(
  skenario: SkenarioTiruan,
  pekerjaan: PekerjaanTiruan,
  peran: "agen" | "foto" | "pembela" | "penguji",
  fotoSudahDibaca: boolean,
): "jawab" | "sibuk" | "tidak_sah" {
  if (skenario === "berhasil" || skenario === "barang-berbeda" || skenario === "cadangan" || skenario === "argumen") return "jawab";
  if (skenario === "sibuk") return "sibuk";
  if (pekerjaan === "baru") return fotoSudahDibaca ? "sibuk" : "jawab";
  if (pekerjaan === "lanjutan") {
    if (skenario === "sibuk-lagi") return "sibuk";
    if ((skenario === "pembela-gagal" || skenario === "pembela-gagal-lagi") && peran === "pembela") return "tidak_sah";
    if (skenario === "penguji-gagal" && peran === "penguji") return "sibuk";
    return "jawab";
  }
  return skenario === "pembela-gagal-lagi" && peran === "pembela" ? "tidak_sah" : "jawab";
}

export interface DataTiruan {
  kategori: KategoriRetur;
  produk: string;
  jumlah: number;
  bukti: { nomor: number; jenis: JenisFoto; bisaDibaca: boolean }[];
}

const PEMAKAIAN = { masuk: 0, keluar: 0, pikir: 0 };

function jawabFungsi(model: string, calls: { name: string; args: Record<string, unknown> }[]): JawabanModel {
  const fc: FunctionCall[] = calls.map((c, i) => ({ id: `tiruan${i}`, name: c.name, args: c.args }));
  return {
    konten: { role: "model", parts: fc.map((f) => ({ functionCall: f })) },
    teks: undefined,
    panggilanFungsi: fc,
    pemakaian: PEMAKAIAN,
    modelDipakai: `tiruan-${model}`,
    alasanSelesai: "STOP",
  };
}

function jawabTeks(model: string, isi: unknown): JawabanModel {
  const teks = JSON.stringify(isi);
  return {
    konten: { role: "model", parts: [{ text: teks }] },
    teks,
    panggilanFungsi: [],
    pemakaian: PEMAKAIAN,
    modelDipakai: `tiruan-${model}`,
    alasanSelesai: "STOP",
  };
}

/**
 * Pengamatan foto tiruan yang lolos validasi: badan barang terlihat, tutup tidak dapat dipastikan (bagian atas
 * terpotong). Identitas: barang yang sama (beda cahaya dicatat, tidak dihitung), atau barang berbeda (warna).
 * Bentuknya mengikuti permintaan yang dikirim (lihat jenisBacaan): tanpa foto packing atau tanpa foto barang retur hanya
 * bacaan per foto (ditambah jumlah di foto packing untuk kategori jumlah barang atau dana salah).
 */
export function pengamatanTiruan(d: DataTiruan, opsi: { identitas?: "sama" | "berbeda" } = {}) {
  const baca = d.bukti.filter((b) => b.bisaDibaca);
  const jenis = jenisBacaan(d.kategori, baca.map((b) => b.jenis));
  if (jenis !== "lengkap") {
    const foto = baca.map((b) => ({
      bukti: `B${b.nomor}`,
      kualitas: "jelas",
      terlihat: "Isi foto tiruan untuk uji tampilan.",
      tidak_pasti: "Mode tiruan: foto tidak dibaca model.",
    }));
    const packing = baca.find((b) => b.jenis === "packing");
    return {
      foto,
      ...(jenis === "bacaan_jumlah" && packing
        ? { jumlah_packing: [{ barang: d.produk.slice(0, 60) || "Barang", bukti_awal: `B${packing.nomor}`, jumlah_dapat_dihitung: true, jumlah_awal: d.jumlah, keterangan: "-" }] }
        : {}),
      foto_tambahan: [],
    };
  }
  const awal = baca.find((b) => b.jenis === "packing") ?? baca.find((b) => JENIS_FOTO_AWAL.has(b.jenis));
  const retur = baca.filter((b) => JENIS_FOTO_RETUR.has(b.jenis));
  const B = (n: number) => `B${n}`;
  const bagian = awal && retur.length ? ["Badan barang", "Tutup"] : [];
  const beda = opsi.identitas === "berbeda";
  return {
    foto: baca.map((b) => ({
      bukti: B(b.nomor),
      kualitas: "jelas",
      terlihat: "Isi foto tiruan untuk uji tampilan.",
      tidak_pasti: "Mode tiruan: foto tidak dibaca model.",
    })),
    isi_packing: awal ? bagian.map((nama, i) => ({ bukti: B(awal.nomor), nama, jenis: i === 0 ? "barang_utama" : "bagian_terpisah" })) : [],
    bagian_awal: awal ? bagian.map((nama) => ({ nama, bukti_awal: B(awal.nomor), ciri: `${nama} terlihat di foto awal`, disebut_klaim: false })) : [],
    pencarian: bagian.flatMap((nama) =>
      retur.map((r) =>
        nama === "Tutup"
          ? { nama, bukti_retur: B(r.nomor), status: "tidak_dapat_dipastikan", yang_tampak: "bagian atas terpotong", cek_sudut: "bagian atas di luar bingkai" }
          : { nama, bukti_retur: B(r.nomor), status: "terlihat", yang_tampak: "badan barang", cek_sudut: "-" },
      ),
    ),
    jumlah: awal
      ? [
          retur.length
            ? { barang: d.produk.slice(0, 60) || "Barang", bukti_awal: B(awal.nomor), bukti_retur: B(retur[0].nomor), jumlah_dapat_dihitung: true, jumlah_awal: d.jumlah, jumlah_retur: d.jumlah, keterangan: "-" }
            : { barang: d.produk.slice(0, 60) || "Barang", bukti_awal: B(awal.nomor), bukti_retur: "-", jumlah_dapat_dihitung: true, jumlah_awal: d.jumlah, jumlah_retur: 0, keterangan: "-" },
        ]
      : [],
    kondisi: awal ? retur.map((r) => ({ bagian: "Badan barang", bukti_retur: B(r.nomor), status: "terlihat_sama", keterangan: "utuh" })) : [],
    identitas:
      awal && retur.length
        ? retur.map((r) => ({
            bukti_awal: B(awal.nomor),
            bukti_retur: B(r.nomor),
            status: beda ? "barang_berbeda" : "barang_sama",
            ciri_awal: "Badan barang bening dengan tutup krem.",
            ciri_retur: beda ? "Badan barang cokelat dengan tutup hitam." : "Badan barang bening, bentuk dan ukuran sama.",
          }))
        : [],
    perbedaan_barang:
      awal && retur.length
        ? beda
          ? [{ bukti_retur: B(retur[0].nomor), jenis: "warna", di_foto_awal: "badan bening", di_foto_retur: "badan cokelat" }]
          : [{ bukti_retur: B(retur[0].nomor), jenis: "cahaya", di_foto_awal: "terang", di_foto_retur: "lebih gelap" }]
        : [],
    foto_tambahan: [],
  };
}

export function nilaiTiruan(kategori: KategoriRetur) {
  return {
    syarat: ATURAN_SHOPEE[kategori].syarat.map((s) => ({
      id_syarat: s.id,
      status: "kurang",
      catatan: "Mode tiruan: syarat tidak dinilai model.",
      bukti: [],
    })),
    penjelasan: "Mode tiruan: hasil ini disusun klien tiruan untuk uji tampilan, bukan oleh layanan AI.",
  };
}

/** Data yang dikirim ke Pembela/Penguji (lihat dataUntukModel di argumen.ts), dibaca kembali dari permintaan. */
function dataArgumen(p: PermintaanModel): {
  bukti?: { nomor: string; jenis: string; status_baca: string }[];
  syarat?: { kode: string; status: string }[];
  argumen_pembela?: { kode: string }[];
} {
  const teks = p.contents[0]?.parts?.[0]?.text ?? "{}";
  try {
    return JSON.parse(teks);
  } catch {
    return {};
  }
}

/** Skenario argumen: tiga argumen Pembela yang merujuk foto packing dan foto retur yang terbaca. */
export function pembelaTiruanArgumen(p: PermintaanModel) {
  const d = dataArgumen(p);
  const terbaca = (d.bukti ?? []).filter((b) => b.status_baca === "terbaca");
  const awal = terbaca.find((b) => b.jenis === "packing")?.nomor;
  const retur = terbaca.find((b) => b.jenis === "barang_retur")?.nomor;
  if (!awal || !retur) return { ada_argumen: false, argumen: [], catatan: "Mode tiruan: foto packing atau foto retur tidak ada." };
  return {
    ada_argumen: true,
    argumen: [
      { isi: `Badan barang di foto packing ${awal} dan foto retur ${retur} tampak utuh dengan bentuk yang sama.`, bukti: [awal, retur] },
      { isi: `Foto retur ${retur} memperlihatkan paket retur yang diterima seller beserta isinya.`, bukti: [retur] },
      { isi: `Kemasan luar di foto retur ${retur} tampak masih tersegel rapat seperti saat dikirim.`, bukti: [retur] },
    ],
    catatan: "Mode tiruan: argumen disusun klien tiruan untuk uji tampilan, bukan oleh layanan AI.",
  };
}

/** Skenario argumen: bantahan bertahan, lemah, dan gugur, masing-masing dengan celah dan penilaian. */
export function pengujiTiruanArgumen(p: PermintaanModel) {
  const d = dataArgumen(p);
  const retur = (d.bukti ?? []).find((b) => b.jenis === "barang_retur" && b.status_baca === "terbaca")?.nomor;
  const awal = (d.bukti ?? []).find((b) => b.jenis === "packing" && b.status_baca === "terbaca")?.nomor;
  const kurang = (d.syarat ?? []).find((s) => s.status !== "Terpenuhi")?.kode;
  const kode = new Set((d.argumen_pembela ?? []).map((a) => a.kode));
  const isi = [
    {
      kode: "P1",
      status: "bertahan",
      celah: "Sisi bawah tidak difoto dari dekat, jadi goresan kecil di sana belum bisa disingkirkan.",
      alasan: "Dua foto memperlihatkan bentuk dan permukaan yang cocok tanpa retak.",
      bukti: [awal, retur].filter(Boolean),
      syarat_kurang: [],
    },
    {
      kode: "P2",
      status: "lemah",
      celah: "Penerimaan paket belum terbukti tanpa foto kemasan saat pertama kali dibuka.",
      alasan: "Isi paket terlihat, tetapi bukti kemasan saat diterima masih kurang.",
      bukti: [retur].filter(Boolean),
      syarat_kurang: kurang ? [kurang] : [],
    },
    {
      kode: "P3",
      status: "gugur",
      celah: "Selotip di sudut kanan terlihat sudah terbuka, berlawanan dengan pernyataan segel rapat.",
      alasan: "Foto itu sendiri memperlihatkan selotip yang terbuka, jadi pernyataan segel tidak cocok.",
      bukti: [retur].filter(Boolean),
      syarat_kurang: [],
    },
  ].filter((b) => kode.has(b.kode));
  return { bantahan: isi, risiko: "Mode tiruan: risiko disusun klien tiruan untuk uji tampilan." };
}

const tidur = (ms: number, sinyal?: AbortSignal) =>
  new Promise<void>((selesai, gagal) => {
    if (sinyal?.aborted) return gagal(Object.assign(new Error("dibatalkan"), { name: "TimeoutError" }));
    const t = setTimeout(selesai, ms);
    sinyal?.addEventListener("abort", () => {
      clearTimeout(t);
      gagal(Object.assign(new Error("dibatalkan"), { name: "TimeoutError" }));
    }, { once: true });
  });

/**
 * Satu klien per pekerjaan. data boleh kosong untuk pekerjaan uji argumen (Pembela dan Penguji tidak butuh data
 * kasus); nama produk untuk skenario lalu diberikan lewat opsi.produk.
 */
export function buatKlienTiruan(
  data: DataTiruan | null,
  opsi: { jedaMs?: number; pekerjaan?: PekerjaanTiruan; produk?: string | null } = {},
): KlienModel {
  const skenario = skenarioDariProduk(opsi.produk ?? data?.produk);
  const pekerjaan: PekerjaanTiruan = opsi.pekerjaan ?? (data ? "baru" : "argumen");
  const jeda = opsi.jedaMs ?? 1_500;
  let fotoSudahDibaca = false;
  let fotoDicoba = 0;
  return {
    async kirim(p: PermintaanModel, sinyal?: AbortSignal) {
      try {
        await tidur(jeda, sinyal);
      } catch {
        throw new GalatModel(null, "batas_waktu", "dibatalkan");
      }
      const instruksi = typeof p.config.systemInstruction === "string" ? p.config.systemInstruction : "";
      const peran = instruksi.startsWith("Kamu Pembela")
        ? "pembela"
        : instruksi.startsWith("Kamu Penguji")
          ? "penguji"
          : p.config.responseJsonSchema
            ? "foto"
            : "agen";
      // Skenario cadangan: permintaan foto pertama (model utama) sibuk; pemanggil lalu memakai model cadangan.
      if (skenario === "cadangan" && peran === "foto" && fotoDicoba++ === 0) throw new GalatModel(503, "api", "tiruan sibuk");
      const aksi = aksiTiruan(skenario, pekerjaan, peran, fotoSudahDibaca);
      if (aksi === "sibuk") throw new GalatModel(503, "api", "tiruan sibuk");
      if (aksi === "tidak_sah") return jawabTeks(p.model, { tiruan: "jawaban tidak sah" });
      if (peran === "pembela") {
        if (skenario === "argumen") return jawabTeks(p.model, pembelaTiruanArgumen(p));
        return jawabTeks(p.model, { ada_argumen: false, argumen: [], catatan: "Mode tiruan: argumen tidak disusun model." });
      }
      if (instruksi.startsWith("Kamu Penguji")) {
        if (skenario === "argumen") return jawabTeks(p.model, pengujiTiruanArgumen(p));
        return jawabTeks(p.model, { bantahan: [], risiko: "Mode tiruan: risiko tidak dinilai model." });
      }
      if (p.config.responseJsonSchema) {
        if (!data) throw new GalatModel(400, "api", "tiruan tanpa data");
        fotoSudahDibaca = true;
        return jawabTeks(p.model, pengamatanTiruan(data, { identitas: skenario === "barang-berbeda" ? "berbeda" : "sama" }));
      }
      const boleh = p.config.toolConfig?.functionCallingConfig?.allowedFunctionNames ?? [];
      if (boleh.includes("ambil_pesanan")) {
        return jawabFungsi(p.model, [
          {
            name: "susun_rencana",
            args: {
              langkah: [
                { alat: "ambil_pesanan", tujuan: "Membaca data pesanan" },
                { alat: "cari_kebijakan", tujuan: "Mengambil syarat bukti" },
                { alat: "periksa_foto", tujuan: "Membaca foto" },
                { alat: "nilai_syarat", tujuan: "Menilai syarat" },
                { alat: "susun_argumen", tujuan: "Pembela" },
                { alat: "uji_argumen", tujuan: "Penguji" },
              ],
            },
          },
          { name: "ambil_pesanan", args: {} },
          { name: "cari_kebijakan", args: {} },
        ]);
      }
      if (boleh.includes("periksa_foto")) return jawabFungsi(p.model, [{ name: "periksa_foto", args: { fokus: ["kelengkapan"] } }]);
      if (!data) throw new GalatModel(400, "api", "tiruan tanpa data");
      return jawabFungsi(p.model, [{ name: "nilai_syarat", args: nilaiTiruan(data.kategori) }]);
    },
  };
}
