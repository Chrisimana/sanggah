import type { FunctionCall } from "@google/genai";
import { ATURAN_SHOPEE } from "@/data/aturan-shopee";
import { JENIS_FOTO_AWAL, JENIS_FOTO_RETUR } from "@/lib/foto-dibaca";
import type { KategoriRetur, JenisFoto } from "@/lib/types";
import { GalatModel, type JawabanModel, type KlienModel, type PermintaanModel } from "./klien-model";

/**
 * Klien AI TIRUAN untuk uji tampilan di komputer pengembang. Tidak pernah memanggil Google.
 * Aktif hanya jika NODE_ENV bukan production DAN SANGGAH_AI_TIRUAN=1 (lihat modeAiTiruan). Build produksi
 * (next build/next start) selalu memakai NODE_ENV=production, jadi mode ini tidak bisa menyala di Vercel.
 *
 * Skenario dipilih dari penanda di nama produk kasus:
 *   [tiruan:sibuk-setelah-foto]  foto terbaca, lalu semua permintaan berikutnya pada pekerjaan yang sama dijawab 503.
 *                               Pekerjaan lanjutan memakai klien baru tanpa pembacaan foto, jadi berhasil.
 *   [tiruan:sibuk]               semua permintaan dijawab 503.
 *   tanpa penanda                semua permintaan berhasil.
 */

export function modeAiTiruan(env: Record<string, string | undefined> = process.env): boolean {
  return env.NODE_ENV !== "production" && env.SANGGAH_AI_TIRUAN === "1";
}

export type SkenarioTiruan = "berhasil" | "sibuk-setelah-foto" | "sibuk";

export function skenarioDariProduk(produk: string | null | undefined): SkenarioTiruan {
  const m = /\[tiruan:(sibuk-setelah-foto|sibuk)\]/.exec(produk ?? "");
  return (m?.[1] as SkenarioTiruan | undefined) ?? "berhasil";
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

/** Pengamatan foto tiruan yang lolos validasi: badan barang terlihat, tutup tidak dapat dipastikan (bagian atas terpotong). */
export function pengamatanTiruan(d: DataTiruan) {
  const baca = d.bukti.filter((b) => b.bisaDibaca);
  const awal = baca.find((b) => b.jenis === "packing") ?? baca.find((b) => JENIS_FOTO_AWAL.has(b.jenis));
  const retur = baca.filter((b) => JENIS_FOTO_RETUR.has(b.jenis));
  const B = (n: number) => `B${n}`;
  const bagian = awal && retur.length ? ["Badan barang", "Tutup"] : [];
  return {
    foto: baca.map((b) => ({
      bukti: B(b.nomor),
      kualitas: "jelas",
      terlihat: "Isi foto tiruan untuk uji tampilan.",
      tidak_pasti: "Mode tiruan: foto tidak dibaca model.",
    })),
    bagian_awal: awal ? bagian.map((nama) => ({ nama, bukti_awal: B(awal.nomor), ciri: `${nama} terlihat di foto awal` })) : [],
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

const tidur = (ms: number, sinyal?: AbortSignal) =>
  new Promise<void>((selesai, gagal) => {
    if (sinyal?.aborted) return gagal(Object.assign(new Error("dibatalkan"), { name: "TimeoutError" }));
    const t = setTimeout(selesai, ms);
    sinyal?.addEventListener("abort", () => {
      clearTimeout(t);
      gagal(Object.assign(new Error("dibatalkan"), { name: "TimeoutError" }));
    }, { once: true });
  });

/** Satu klien per pekerjaan. data boleh kosong untuk pekerjaan uji argumen (Pembela dan Penguji tidak butuh data kasus). */
export function buatKlienTiruan(data: DataTiruan | null, opsi: { jedaMs?: number } = {}): KlienModel {
  const skenario = skenarioDariProduk(data?.produk);
  const jeda = opsi.jedaMs ?? 1_500;
  let fotoSudahDibaca = false;
  return {
    async kirim(p: PermintaanModel, sinyal?: AbortSignal) {
      try {
        await tidur(jeda, sinyal);
      } catch {
        throw new GalatModel(null, "batas_waktu", "dibatalkan");
      }
      if (skenario === "sibuk" || (skenario === "sibuk-setelah-foto" && fotoSudahDibaca)) {
        throw new GalatModel(503, "api", "tiruan sibuk");
      }
      const instruksi = typeof p.config.systemInstruction === "string" ? p.config.systemInstruction : "";
      if (instruksi.startsWith("Kamu Pembela")) {
        return jawabTeks(p.model, { ada_argumen: false, argumen: [], catatan: "Mode tiruan: argumen tidak disusun model." });
      }
      if (instruksi.startsWith("Kamu Penguji")) {
        return jawabTeks(p.model, { bantahan: [], risiko: "Mode tiruan: risiko tidak dinilai model." });
      }
      if (p.config.responseJsonSchema) {
        if (!data) throw new GalatModel(400, "api", "tiruan tanpa data");
        fotoSudahDibaca = true;
        return jawabTeks(p.model, pengamatanTiruan(data));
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
