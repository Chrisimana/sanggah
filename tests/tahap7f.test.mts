/**
 * Batas waktu dan model cadangan: permintaan model foto utama yang melewati batas 90 detik dialihkan SATU KALI ke model
 * cadangan, hanya bila waktu masih cukup untuk penilaian syarat, Pembela, dan Penguji. Cadangan yang juga melewati batas
 * waktu menghentikan pemeriksaan dengan kode sendiri dan tidak diulang. Jawaban yang ditolak tetap tidak dialihkan.
 * Semua tiruan, tanpa jaringan dan tanpa database.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import type { FunctionCall } from "@google/genai";
import { GalatModel, type JawabanModel, type KlienModel, type PermintaanModel } from "../src/lib/agen/klien-model";
import { nilaiTiruan, pengamatanTiruan } from "../src/lib/agen/klien-tiruan";
import { konfigurasiDariEnv } from "../src/lib/agen/konfigurasi";
import { GalatAgen, jalankanKoordinator, type DataKasusAgen, type PortAgen } from "../src/lib/agen/koordinator";
import {
  batasPermintaanMs,
  buatAnggaran,
  KETERANGAN_CADANGAN,
  panggilModel,
  PESAN_CADANGAN_JUGA_LAMBAT,
  PESAN_CADANGAN_TIDAK_CUKUP_WAKTU,
  PESAN_PINDAH_CADANGAN_LAMBAT,
  type KonteksPanggil,
} from "../src/lib/agen/pemanggil";
import { BUKAN_KARENA_FOTO, pesanGagalAi, TEKS_MODEL_CADANGAN } from "../src/lib/pesan-ai";
import { KODE_TEKNIS } from "../scripts/uji-kasus/nilai";

const baca = (p: string) => readFileSync(p, "utf8");
const minta = (model = "utama"): PermintaanModel => ({ model, contents: [], config: {} });
const jawab = (model: string): JawabanModel => ({
  konten: undefined,
  teks: "{}",
  panggilanFungsi: [],
  pemakaian: { masuk: 0, keluar: 0, pikir: 0 },
  modelDipakai: model,
  alasanSelesai: "STOP",
});
const lambat = () => new GalatModel(null, "batas_waktu", "Batas waktu permintaan habis.");

function konteks(klien: KlienModel, o: { sisaWaktu?: () => number; anggaran?: ReturnType<typeof buatAnggaran>; sinyal?: AbortSignal } = {}) {
  const pesan: string[] = [];
  const ktx: KonteksPanggil = {
    port: { klien, konfigurasi: konfigurasiDariEnv({}), async jatah() {}, async tidur() {}, sekarang: () => 0, acak: () => 0 },
    anggaran: o.anggaran ?? buatAnggaran(6, 2, 2),
    sinyal: o.sinyal ?? new AbortController().signal,
    sisaWaktu: o.sisaWaktu ?? (() => 150_000),
    async catatPanggilan() {},
    async pesanLangkah(t) {
      pesan.push(t);
    },
  };
  return { ktx, pesan };
}

describe("1: model foto utama melewati batas 90 detik", () => {
  it("waktu cukup: dialihkan sekali ke cadangan dengan alasan batas waktu, memakai jatah ulangan foto", async () => {
    const diminta: string[] = [];
    const klien: KlienModel = {
      async kirim(p) {
        diminta.push(p.model);
        if (p.model === "utama") throw lambat();
        return jawab(p.model);
      },
    };
    const { ktx, pesan } = konteks(klien);
    const j = await panggilModel(ktx, "foto", minta(), { modelCadangan: "cadangan", sisaUntukCadangan: () => 100_000 });
    assert.deepEqual(diminta, ["utama", "cadangan"]);
    assert.equal(j.alasanCadangan, "batas_waktu");
    assert.equal(j.modelDiminta, "cadangan");
    assert.deepEqual(pesan, [PESAN_PINDAH_CADANGAN_LAMBAT]);
    assert.equal(ktx.anggaran.ulanganFoto, 1);
    assert.match(KETERANGAN_CADANGAN.batas_waktu, /tidak menjawab dalam 90 detik/);
  });
  it("waktu tidak cukup untuk langkah berikutnya: tidak dialihkan, berhenti dengan batas waktu dan pesan yang jelas", async () => {
    const diminta: string[] = [];
    const klien: KlienModel = {
      async kirim(p) {
        diminta.push(p.model);
        throw lambat();
      },
    };
    const { ktx, pesan } = konteks(klien);
    const cfg = konfigurasiDariEnv({});
    await assert.rejects(
      panggilModel(ktx, "foto", minta(), { modelCadangan: "cadangan", sisaUntukCadangan: () => cfg.cadanganMinMs - 1 }),
      (e) => e instanceof GalatAgen && e.kode === "batas_waktu",
    );
    assert.deepEqual(diminta, ["utama"]);
    assert.deepEqual(pesan, [PESAN_CADANGAN_TIDAK_CUKUP_WAKTU]);
  });
  it("cadangan juga melewati batas waktu: berhenti dengan batas_waktu_cadangan, tidak diulang lagi", async () => {
    const diminta: string[] = [];
    const klien: KlienModel = {
      async kirim(p) {
        diminta.push(p.model);
        throw lambat();
      },
    };
    const { ktx, pesan } = konteks(klien);
    await assert.rejects(
      panggilModel(ktx, "foto", minta(), { modelCadangan: "cadangan", sisaUntukCadangan: () => 100_000 }),
      (e) => e instanceof GalatAgen && e.kode === "batas_waktu_cadangan",
    );
    assert.deepEqual(diminta, ["utama", "cadangan"]);
    assert.deepEqual(pesan, [PESAN_PINDAH_CADANGAN_LAMBAT, PESAN_CADANGAN_JUGA_LAMBAT]);
  });
  it("model utama sibuk lalu cadangan melewati batas waktu: juga berhenti dengan batas_waktu_cadangan", async () => {
    const diminta: string[] = [];
    const klien: KlienModel = {
      async kirim(p) {
        diminta.push(p.model);
        if (p.model === "utama") throw new GalatModel(503, "api", "x");
        throw lambat();
      },
    };
    const { ktx } = konteks(klien);
    await assert.rejects(
      panggilModel(ktx, "foto", minta(), { modelCadangan: "cadangan", sisaUntukCadangan: () => 100_000 }),
      (e) => e instanceof GalatAgen && e.kode === "batas_waktu_cadangan",
    );
    assert.deepEqual(diminta, ["utama", "cadangan"]);
  });
  it("tanpa cadangan aktif, tanpa sisaUntukCadangan, atau tanpa jatah ulangan foto: tidak dialihkan", async () => {
    for (const opsi of [
      { modelCadangan: null, sisaUntukCadangan: () => 100_000 },
      { modelCadangan: "cadangan" },
    ]) {
      const diminta: string[] = [];
      const klien: KlienModel = { async kirim(p) { diminta.push(p.model); throw lambat(); } };
      const { ktx } = konteks(klien);
      await assert.rejects(panggilModel(ktx, "foto", minta(), opsi), (e) => e instanceof GalatAgen && e.kode === "batas_waktu");
      assert.deepEqual(diminta, ["utama"]);
    }
    const diminta: string[] = [];
    const klien: KlienModel = { async kirim(p) { diminta.push(p.model); throw lambat(); } };
    const { ktx } = konteks(klien, { anggaran: buatAnggaran(6, 2, 0) });
    await assert.rejects(
      panggilModel(ktx, "foto", minta(), { modelCadangan: "cadangan", sisaUntukCadangan: () => 100_000 }),
      (e) => e instanceof GalatAgen && e.kode === "batas_waktu",
    );
    assert.deepEqual(diminta, ["utama"]);
  });
  it("batas waktu seluruh pemeriksaan (sinyal dibatalkan) tidak dialihkan ke cadangan", async () => {
    const ac = new AbortController();
    const diminta: string[] = [];
    const klien: KlienModel = {
      async kirim(p) {
        diminta.push(p.model);
        ac.abort();
        throw lambat();
      },
    };
    const { ktx } = konteks(klien, { sinyal: ac.signal });
    await assert.rejects(
      panggilModel(ktx, "foto", minta(), { modelCadangan: "cadangan", sisaUntukCadangan: () => 100_000 }),
      (e) => e instanceof GalatAgen && e.kode === "batas_waktu",
    );
    assert.deepEqual(diminta, ["utama"]);
  });
  it("permintaan cadangan dibatasi ke waktu yang boleh dipakainya, paling lama 90 detik", () => {
    const cfg = konfigurasiDariEnv({});
    assert.equal(batasPermintaanMs(cfg, 200_000), 90_000);
    assert.equal(batasPermintaanMs(cfg, 200_000, 60_000), 60_000);
    assert.equal(batasPermintaanMs(cfg, 30_000, 60_000), 30_000);
    assert.equal(batasPermintaanMs(cfg, 0), 1_000);
    assert.equal(cfg.cadanganMinMs, 45_000);
    assert.equal(cfg.cadanganSisaSyaratMs, 20_000);
    assert.equal(cfg.cadanganSisaArgumenMs, 50_000);
    // Waktu yang disisakan untuk Pembela dan Penguji mencakup batas minimal Penguji untuk mulai.
    assert.ok(cfg.cadanganSisaArgumenMs > cfg.minSisaArgumenMs);
  });
  it("pesan gagal jelas, dan untuk uji kasus dihitung gangguan teknis", () => {
    const p = pesanGagalAi("batas_waktu_cadangan");
    assert.match(p, /model foto cadangan juga tidak menjawab dalam batas waktu/);
    assert.match(p, /tidak diulang otomatis/);
    assert.ok(p.includes(BUKAN_KARENA_FOTO));
    assert.ok(!/4 menit/.test(pesanGagalAi("batas_waktu")));
    assert.ok(KODE_TEKNIS.has("batas_waktu_cadangan"));
    assert.match(TEKS_MODEL_CADANGAN, /tidak menjawab dalam 90 detik/);
    assert.match(baca("src/app/privasi/page.tsx"), /tidak menjawab dalam\s+90 detik/);
    assert.match(baca("src/lib/server/pemeriksaan-ai.ts"), /batas_waktu_cadangan: "model foto cadangan juga melewati batas waktu"/);
  });
});

// ---------- Koordinator dengan jam tiruan ----------

function dataKasus(): DataKasusAgen {
  return {
    kategori: "berbeda-dipakai",
    produk: "Barang",
    varian: null,
    jumlah: 1,
    harga: 100_000,
    alasanPembeli: "Barang berbeda",
    tuntutan: "Pengembalian dana",
    klaimSeller: null,
    chat: [],
    bukti: [
      { nomor: 1, jenis: "packing", judul: "Foto packing", bisaDibaca: true },
      { nomor: 2, jenis: "barang_retur", judul: "Barang retur", bisaDibaca: true },
    ],
  };
}
const fotoSah = () =>
  JSON.stringify(
    pengamatanTiruan({ kategori: "berbeda-dipakai", produk: "Barang", jumlah: 1, bukti: [{ nomor: 1, jenis: "packing", bisaDibaca: true }, { nomor: 2, jenis: "barang_retur", bisaDibaca: true }] }),
  );
function jawabFungsi(model: string, calls: { name: string; args: Record<string, unknown> }[]): JawabanModel {
  const fc: FunctionCall[] = calls.map((c, i) => ({ id: `c${i}`, name: c.name, args: c.args }));
  return { ...jawab(model), konten: { role: "model", parts: fc.map((f) => ({ functionCall: f })) }, teks: undefined, panggilanFungsi: fc };
}
/** Klien Koordinator: model foto ditentukan `foto` (boleh memajukan jam tiruan dan melempar galat). */
function klienKoordinator(foto: (p: PermintaanModel) => string, diminta: string[]): KlienModel {
  return {
    async kirim(p) {
      diminta.push(p.model);
      if (p.config.responseJsonSchema) return { ...jawab(p.model), teks: foto(p) };
      const boleh = p.config.toolConfig?.functionCallingConfig?.allowedFunctionNames ?? [];
      if (boleh.includes("ambil_pesanan")) {
        return jawabFungsi(p.model, [
          { name: "susun_rencana", args: { langkah: [{ alat: "ambil_pesanan", tujuan: "baca" }, { alat: "cari_kebijakan", tujuan: "syarat" }, { alat: "periksa_foto", tujuan: "foto" }, { alat: "nilai_syarat", tujuan: "nilai" }] } },
          { name: "ambil_pesanan", args: {} },
          { name: "cari_kebijakan", args: {} },
        ]);
      }
      if (boleh.includes("periksa_foto")) return jawabFungsi(p.model, [{ name: "periksa_foto", args: { fokus: ["kondisi"] } }]);
      return jawabFungsi(p.model, [{ name: "nilai_syarat", args: nilaiTiruan("berbeda-dipakai") }]);
    },
  };
}
function port(klien: KlienModel, jam: { t: number }) {
  const langkah: { id: string; alat: string; status: string; hasil?: string; pesan: string[] }[] = [];
  const p: PortAgen = {
    klien,
    konfigurasi: { ...konfigurasiDariEnv({ GEMINI_MODEL_AGEN: "agen", GEMINI_MODEL_FOTO: "utama" }), modelFotoCadangan: "cadangan" },
    catat: {
      async rencana() {},
      async mulai(alat) {
        const id = `L${langkah.length + 1}`;
        langkah.push({ id, alat, status: "berjalan", pesan: [] });
        return id;
      },
      async pesan(id, teks) {
        langkah.find((l) => l.id === id)!.pesan.push(teks);
      },
      async selesai(id, hasil) {
        Object.assign(langkah.find((l) => l.id === id)!, { status: "selesai", hasil });
      },
      async gagal(id, hasil) {
        Object.assign(langkah.find((l) => l.id === id)!, { status: "gagal", hasil });
      },
      async panggilan() {},
    },
    async ambilFoto(nomor) {
      return nomor.map((n) => ({ nomor: n, jenis: n === 1 ? "packing" : "barang_retur", tipeKonten: "image/jpeg", data: "AAAA" }));
    },
    async jatah() {},
    async tidur() {},
    sekarang: () => jam.t,
    acak: () => 0,
  };
  return { port: p, langkah };
}

describe("1: Koordinator mengalihkan pembacaan foto yang melewati batas waktu", () => {
  it("model utama 90 detik tanpa jawaban di awal pekerjaan: foto dibaca cadangan, alasannya tercatat di langkah", async () => {
    const jam = { t: 0 };
    const diminta: string[] = [];
    const foto = (q: PermintaanModel) => {
      if (q.model === "utama") {
        jam.t += 90_000;
        throw lambat();
      }
      jam.t += 40_000;
      return fotoSah();
    };
    const { port: p, langkah } = port(klienKoordinator(foto, diminta), jam);
    const h = await jalankanKoordinator(dataKasus(), p);
    assert.equal(h.modelFoto, "cadangan");
    assert.deepEqual(diminta.filter((m) => m !== "agen"), ["utama", "cadangan"]);
    const l = langkah.find((x) => x.alat === "periksa_foto")!;
    assert.ok(l.pesan.includes(PESAN_PINDAH_CADANGAN_LAMBAT));
    assert.match(l.hasil!, new RegExp(`dibaca dengan cadangan \\(${KETERANGAN_CADANGAN.batas_waktu}\\)`));
  });
  it("pekerjaan sudah lama berjalan (sisa untuk Pembela dan Penguji tidak cukup): tidak dialihkan", async () => {
    const jam = { t: 0 };
    const diminta: string[] = [];
    const foto = (q: PermintaanModel) => {
      if (q.model === "utama") {
        jam.t += 90_000;
        throw lambat();
      }
      return fotoSah();
    };
    const { port: p, langkah } = port(klienKoordinator(foto, diminta), jam);
    // Pekerjaan dimulai 100 detik sebelum Koordinator: sisa 270 - 190 = 80 detik, dikurangi 20 + 50 = 10 detik < 45.
    await assert.rejects(
      jalankanKoordinator(dataKasus(), p, { mulaiPekerjaanMs: -100_000 }),
      (e) => e instanceof GalatAgen && e.kode === "batas_waktu",
    );
    assert.ok(!diminta.includes("cadangan"));
    assert.ok(langkah.find((x) => x.alat === "periksa_foto")!.pesan.includes(PESAN_CADANGAN_TIDAK_CUKUP_WAKTU));
  });
  it("jawaban cadangan yang ditolak diperbaiki cadangan sendiri, tidak kembali ke model utama dan tidak ke model lain", async () => {
    const jam = { t: 0 };
    const diminta: string[] = [];
    let keCadangan = 0;
    const foto = (q: PermintaanModel) => {
      if (q.model === "utama") {
        jam.t += 90_000;
        throw lambat();
      }
      jam.t += 20_000;
      return keCadangan++ === 0 ? "bukan json" : fotoSah();
    };
    const { port: p } = port(klienKoordinator(foto, diminta), jam);
    const h = await jalankanKoordinator(dataKasus(), p);
    assert.equal(h.modelFoto, "cadangan");
    assert.deepEqual(diminta.filter((m) => m !== "agen"), ["utama", "cadangan", "cadangan"]);
  });
  it("jawaban model utama yang ditolak tetap tidak dialihkan ke cadangan", async () => {
    const jam = { t: 0 };
    const diminta: string[] = [];
    const { port: p } = port(klienKoordinator(() => "bukan json", diminta), jam);
    await assert.rejects(jalankanKoordinator(dataKasus(), p), (e) => e instanceof GalatAgen && e.kode === "keluaran_tidak_sah");
    assert.ok(!diminta.includes("cadangan"));
  });
  it("server memberi waktu mulai pekerjaan ke Koordinator", () => {
    assert.match(baca("src/lib/server/pemeriksaan-ai.ts"), /\{ bacaFotoTersimpan: tersimpan, mulaiPekerjaanMs: mulaiMs \}/);
  });
});
