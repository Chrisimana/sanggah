/**
 * Sesudah tahap 7H, Bagian 1: model foto utama menolak permintaan (galat 400) karena skema atau format permintaannya.
 * Pembacaan foto dialihkan SATU KALI ke model cadangan, kode galat dicatat dengan jenisnya, dan model utama tidak diminta
 * lagi dengan permintaan yang sama. Galat karena kunci API salah atau foto rusak tidak dialihkan.
 * Semua tiruan, tanpa jaringan dan tanpa database.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { GalatModel, jenisGalat400, type JawabanModel, type KlienModel, type PermintaanModel } from "../src/lib/agen/klien-model";
import { buatKlienTiruan } from "../src/lib/agen/klien-tiruan";
import { konfigurasiDariEnv } from "../src/lib/agen/konfigurasi";
import { jalankanKoordinator, type DataKasusAgen, type PortAgen } from "../src/lib/agen/koordinator";
import {
  buatAnggaran,
  GalatAgen,
  KETERANGAN_CADANGAN,
  kodeGalatPanggilan,
  panggilModel,
  PESAN_PINDAH_CADANGAN_FORMAT,
  type CatatanPanggilan,
  type KonteksPanggil,
} from "../src/lib/agen/pemanggil";
import type { JenisFoto } from "../src/lib/types";

// Contoh pesan galat 400 dari Google (bentuk umum; isi persisnya bisa berbeda).
const PESAN = {
  kunci: "API key not valid. Please pass a valid API key.",
  kunciKedaluwarsa: "API key expired. Please renew the API key.",
  foto: "Unable to process input image. Please retry or report in https://developers.generativeai.google/guide/troubleshooting",
  fotoData: "Invalid value at 'contents[0].parts[1].inline_data.data' (TYPE_BYTES), Base64 decoding failed",
  skemaEnum: "Invalid JSON payload received. Unknown name \"enum\" at 'generation_config.response_json_schema.properties[0].value'",
  skemaAlat: "* GenerateContentRequest.tools[0].function_declarations[1].parameters.properties[bukti].items.enum: only allowed for STRING type",
  skemaMime: "* GenerateContentRequest.generation_config.response_mime_type: allowed mimetypes are text/plain and application/json",
  umum: "Request contains an invalid argument.",
};

describe("Jenis galat 400 dari pesan Google", () => {
  it("kunci API salah atau kedaluwarsa: kunci_api", () => {
    assert.equal(jenisGalat400(PESAN.kunci), "kunci_api");
    assert.equal(jenisGalat400(PESAN.kunciKedaluwarsa), "kunci_api");
  });
  it("foto rusak atau tidak bisa diproses: foto", () => {
    assert.equal(jenisGalat400(PESAN.foto), "foto");
    assert.equal(jenisGalat400(PESAN.fotoData), "foto");
  });
  it("skema jawaban, deklarasi alat, atau tipe jawaban ditolak: skema (response_mime_type bukan foto)", () => {
    assert.equal(jenisGalat400(PESAN.skemaEnum), "skema");
    assert.equal(jenisGalat400(PESAN.skemaAlat), "skema");
    assert.equal(jenisGalat400(PESAN.skemaMime), "skema");
  });
  it("pesan umum tanpa keterangan foto atau kunci: format", () => {
    assert.equal(jenisGalat400(PESAN.umum), "format");
  });
  it("kode galat yang disimpan: 400 dengan jenisnya, status lain tetap angka", () => {
    assert.equal(kodeGalatPanggilan(new GalatModel(400, "api", PESAN.skemaEnum)), "400_skema");
    assert.equal(kodeGalatPanggilan(new GalatModel(400, "api", PESAN.kunci)), "400_kunci_api");
    assert.equal(kodeGalatPanggilan(new GalatModel(503, "api", "x")), "503");
    assert.equal(kodeGalatPanggilan(new GalatModel(null, "jaringan", "x")), "jaringan");
  });
});

const minta = (model = "utama"): PermintaanModel => ({ model, contents: [], config: {} });
const jawab = (model: string): JawabanModel => ({ konten: undefined, teks: "{}", panggilanFungsi: [], pemakaian: { masuk: 0, keluar: 0, pikir: 0 }, modelDipakai: model, alasanSelesai: "STOP" });

/** Klien yang menolak model tertentu dengan galat 400 berpesan tertentu. */
function klienTolak(tolak: Record<string, string>) {
  const diminta: string[] = [];
  const klien: KlienModel = {
    async kirim(p) {
      diminta.push(p.model);
      if (tolak[p.model]) throw new GalatModel(400, "api", tolak[p.model]);
      return jawab(p.model);
    },
  };
  return { klien, diminta };
}
function konteks(klien: KlienModel) {
  const pesan: string[] = [];
  const catatan: CatatanPanggilan[] = [];
  const anggaran = buatAnggaran(6, 2, 2);
  const ktx: KonteksPanggil = {
    port: { klien, konfigurasi: konfigurasiDariEnv({}), async jatah() {}, async tidur() {}, sekarang: () => 0, acak: () => 0 },
    anggaran,
    sinyal: new AbortController().signal,
    sisaWaktu: () => 200_000,
    async catatPanggilan(c) {
      catatan.push(c);
    },
    async pesanLangkah(t) {
      pesan.push(t);
    },
  };
  return { ktx, pesan, catatan, anggaran };
}
async function gagalDengan(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    assert.ok(e instanceof GalatAgen);
    return e;
  }
  assert.fail("seharusnya gagal");
}

describe("Model foto utama menolak skema atau format: dialihkan sekali ke cadangan", () => {
  for (const [nama, pesanGalat, kode] of [
    ["skema", PESAN.skemaEnum, "400_skema"],
    ["format umum", PESAN.umum, "400_format"],
  ] as const) {
    it(`${nama}: cadangan dipakai sekali, kode ${kode} dicatat, model utama tidak diminta lagi`, async () => {
      const { klien, diminta } = klienTolak({ utama: pesanGalat });
      const { ktx, pesan, catatan, anggaran } = konteks(klien);
      const j = await panggilModel(ktx, "foto", minta(), { modelCadangan: "cadangan" });
      assert.deepEqual(diminta, ["utama", "cadangan"]);
      assert.equal(j.alasanCadangan, "format_ditolak");
      assert.equal(j.modelDiminta, "cadangan");
      assert.deepEqual(
        catatan.map((c) => [c.model, c.galat, c.ulangan]),
        [
          ["utama", kode, false],
          ["cadangan", null, true],
        ],
      );
      assert.deepEqual(pesan, [`${PESAN_PINDAH_CADANGAN_FORMAT} (kode: ${kode})`]);
      assert.equal(anggaran.ulanganFoto, 1);
    });
  }
  it("cadangan juga menolak: berhenti dengan galat layanan, model utama tidak diminta lagi", async () => {
    const { klien, diminta } = klienTolak({ utama: PESAN.skemaEnum, cadangan: PESAN.skemaEnum });
    const { ktx } = konteks(klien);
    const e = await gagalDengan(panggilModel(ktx, "foto", minta(), { modelCadangan: "cadangan" }));
    assert.equal(e.kode, "layanan_ai");
    assert.equal(e.message, "HTTP 400_skema");
    assert.deepEqual(diminta, ["utama", "cadangan"]);
  });
  it("tanpa model cadangan: berhenti dengan galat layanan dan kode 400_skema, tanpa diulang", async () => {
    const { klien, diminta } = klienTolak({ utama: PESAN.skemaEnum });
    const { ktx, catatan } = konteks(klien);
    const e = await gagalDengan(panggilModel(ktx, "foto", minta(), {}));
    assert.equal(e.kode, "layanan_ai");
    assert.deepEqual(diminta, ["utama"]);
    assert.equal(catatan[0].galat, "400_skema");
  });
  it("model teks (tanpa cadangan) yang menolak skema: galat layanan, tidak diulang", async () => {
    const { klien, diminta } = klienTolak({ agen: PESAN.skemaAlat });
    const { ktx } = konteks(klien);
    const e = await gagalDengan(panggilModel(ktx, "agen", minta("agen")));
    assert.equal(e.kode, "layanan_ai");
    assert.deepEqual(diminta, ["agen"]);
  });
});

describe("Kunci API salah atau foto rusak: tidak dialihkan", () => {
  for (const [nama, pesanGalat, kode] of [
    ["kunci API salah", PESAN.kunci, "400_kunci_api"],
    ["foto rusak", PESAN.foto, "400_foto"],
    ["data foto tidak sah", PESAN.fotoData, "400_foto"],
  ] as const) {
    it(`${nama}: berhenti, cadangan tidak diminta, kode ${kode}`, async () => {
      const { klien, diminta } = klienTolak({ utama: pesanGalat });
      const { ktx, pesan, catatan } = konteks(klien);
      const e = await gagalDengan(panggilModel(ktx, "foto", minta(), { modelCadangan: "cadangan" }));
      assert.equal(e.kode, "layanan_ai");
      assert.equal(e.message, `HTTP ${kode}`);
      assert.deepEqual(diminta, ["utama"]);
      assert.deepEqual(pesan, []);
      assert.equal(catatan[0].galat, kode);
    });
  }
  it("galat 401 dan 403 tetap tidak dialihkan", async () => {
    for (const status of [401, 403]) {
      const diminta: string[] = [];
      const klien: KlienModel = {
        async kirim(p) {
          diminta.push(p.model);
          throw new GalatModel(status, "api", "x");
        },
      };
      const { ktx } = konteks(klien);
      const e = await gagalDengan(panggilModel(ktx, "foto", minta(), { modelCadangan: "cadangan" }));
      assert.equal(e.kode, "layanan_ai");
      assert.deepEqual(diminta, ["utama"]);
    }
  });
});

// Koordinator lengkap dengan klien tiruan aplikasi: model foto utama menolak skema.
function dataKasus(): DataKasusAgen {
  const foto: { nomor: number; jenis: JenisFoto }[] = [
    { nomor: 1, jenis: "packing" },
    { nomor: 2, jenis: "barang_retur" },
    { nomor: 3, jenis: "label_resi" },
  ];
  return {
    kategori: "tidak-lengkap",
    produk: "Barang",
    varian: null,
    jumlah: 1,
    harga: null,
    alasanPembeli: "Kurang cocok",
    tuntutan: "Pengembalian dana",
    klaimSeller: "Tutup tidak ada",
    chat: [],
    bukti: foto.map((f) => ({ ...f, judul: f.jenis, bisaDibaca: true })),
  };
}

describe("Pemeriksaan lengkap saat model foto utama menolak skema", () => {
  it("pemeriksaan selesai dengan model cadangan; langkah membaca foto menyebut alasannya; model utama diminta sekali", async () => {
    const d = dataKasus();
    const dasar = buatKlienTiruan({ kategori: d.kategori, produk: d.produk, jumlah: d.jumlah, bukti: d.bukti }, { jedaMs: 0 });
    const diminta: string[] = [];
    const galat: (string | null)[] = [];
    const langkah: { id: string; alat: string; hasil?: string; pesan: string[] }[] = [];
    const port: PortAgen = {
      klien: {
        async kirim(q, s) {
          diminta.push(q.model);
          if (q.model === "utama") throw new GalatModel(400, "api", PESAN.skemaEnum);
          return dasar.kirim(q, s);
        },
      },
      konfigurasi: konfigurasiDariEnv({ GEMINI_MODEL_AGEN: "agen", GEMINI_MODEL_FOTO: "utama", GEMINI_MODEL_FOTO_CADANGAN: "gemini-3.6-flash" }),
      catat: {
        async rencana() {},
        async mulai(alat) {
          const id = `L${langkah.length + 1}`;
          langkah.push({ id, alat, pesan: [] });
          return id;
        },
        async pesan(id, teks) {
          langkah.find((l) => l.id === id)!.pesan.push(teks);
        },
        async selesai(id, hasil) {
          langkah.find((l) => l.id === id)!.hasil = hasil;
        },
        async gagal(id, hasil) {
          langkah.find((l) => l.id === id)!.hasil = hasil;
        },
        async panggilan(c) {
          galat.push(c.galat);
        },
      },
      async ambilFoto(nomor) {
        return nomor.map((n) => ({ nomor: n, jenis: d.bukti.find((b) => b.nomor === n)!.jenis, tipeKonten: "image/jpeg", data: "AAAA" }));
      },
      async jatah() {},
      async tidur() {},
      sekarang: () => 0,
      acak: () => 0,
    };
    const h = await jalankanKoordinator(d, port);
    assert.equal(diminta.filter((m) => m === "utama").length, 1);
    assert.equal(diminta.filter((m) => m === "gemini-3.6-flash").length, 1);
    assert.ok(galat.includes("400_skema"));
    assert.match(h.modelFoto, /gemini-3\.6-flash$/);
    const foto = langkah.find((l) => l.alat === "periksa_foto")!;
    assert.ok(foto.hasil!.includes(KETERANGAN_CADANGAN.format_ditolak), foto.hasil);
    assert.deepEqual(foto.pesan, [`${PESAN_PINDAH_CADANGAN_FORMAT} (kode: 400_skema)`]);
  });
});
