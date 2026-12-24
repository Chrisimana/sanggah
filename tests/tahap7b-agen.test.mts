/**
 * Uji tiruan tahap 7B (kestabilan agen, UX pesan, aturan Shopee). Tanpa Google, database, atau storage.
 *   npm test
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import type { FunctionCall } from "@google/genai";
import { ATURAN_SHOPEE, SUMBER_ATURAN } from "../src/data/aturan-shopee";
import { buangArgumenTidakPasti, CATATAN_ARGUMEN_DIBUANG, INSTRUKSI_PEMBELA, validasiPembela, type MasukanArgumen } from "../src/lib/agen/argumen";
import { GalatModel, type JawabanModel, type KlienModel, type PermintaanModel } from "../src/lib/agen/klien-model";
import { buatKlienTiruan, modeAiTiruan, nilaiTiruan, pengamatanTiruan, skenarioDariProduk } from "../src/lib/agen/klien-tiruan";
import {
  BATAS_HARIAN_MODEL,
  BATAS_MENIT_MODEL,
  konfigurasiDariEnv,
  MODEL_FOTO_CADANGAN_DISETUJUI,
  modelCadanganAktif,
} from "../src/lib/agen/konfigurasi";
import { GalatAgen, jalankanKoordinator, type CatatanPanggilan, type DataKasusAgen, type PortAgen } from "../src/lib/agen/koordinator";
import {
  buatAnggaran,
  hitungJeda,
  jatahLanjutanArgumen,
  panggilModel,
  PESAN_PINDAH_CADANGAN,
  sisaUlangan,
  sisaUlanganFoto,
  type KonteksPanggil,
} from "../src/lib/agen/pemanggil";
import { gabungPencarian, hitungPerbandingan, validasiHasilFoto, type PengamatanFoto } from "../src/lib/agen/periksa-foto";
import { potongTeks, ringkasGalat } from "../src/lib/agen/rapikan-jawaban";
import { BUKAN_KARENA_FOTO, langkahGagalAi, pesanGagalAi, teksLamaBerjalan } from "../src/lib/pesan-ai";
import { bisaLanjutkanPemeriksaan } from "../src/lib/status-pemeriksaan";

// ---------- Bahan ----------

type Baris = PengamatanFoto["pencarian"][number];
const cari = (nama: string, bukti_retur: string, status: Baris["status"], yang_tampak = "-"): Baris => ({
  nama,
  bukti_retur,
  status,
  yang_tampak,
  cek_sudut: "-",
});

/** B1 packing, B2 dan B3 barang retur. */
function pengamatanDuaRetur(tutup: Baris[]): PengamatanFoto {
  return {
    foto: [
      { bukti: "B1", kualitas: "jelas", terlihat: "botol dengan tutup", tidak_pasti: "-" },
      { bukti: "B2", kualitas: "jelas", terlihat: "botol", tidak_pasti: "-" },
      { bukti: "B3", kualitas: "jelas", terlihat: "isi kemasan", tidak_pasti: "-" },
    ],
    bagian_awal: [
      { nama: "Badan botol", bukti_awal: "B1", ciri: "hitam" },
      { nama: "Tutup botol", bukti_awal: "B1", ciri: "krem" },
    ],
    pencarian: [cari("Badan botol", "B2", "terlihat", "badan botol"), cari("Badan botol", "B3", "terlihat", "badan botol"), ...tutup],
    jumlah: [{ barang: "Botol", bukti_awal: "B1", bukti_retur: "B2", jumlah_dapat_dihitung: true, jumlah_awal: 1, jumlah_retur: 1, keterangan: "-" }],
    kondisi: [{ bagian: "Badan botol", bukti_retur: "B2", status: "terlihat_sama", keterangan: "utuh" }],
    identitas: [{ bukti_awal: "B1", bukti_retur: "B2", status: "barang_sama", ciri_awal: "botol hitam", ciri_retur: "botol hitam" }, { bukti_awal: "B1", bukti_retur: "B3", status: "barang_sama", ciri_awal: "botol hitam", ciri_retur: "botol hitam" }],
    perbedaan_barang: [],
    foto_tambahan: [],
  };
}
const FOTO_TIGA = [
  { nomor: 1, jenis: "packing" as const },
  { nomor: 2, jenis: "barang_retur" as const },
  { nomor: 3, jenis: "barang_retur" as const },
];
const tutupDari = (p: PengamatanFoto) =>
  hitungPerbandingan(p, { kategori: "tidak-lengkap", jumlahPesanan: 1, buktiRetur: ["B2", "B3"] }).find(
    (x) => x.jenis === "kelengkapan" && x.hal === "Tutup botol",
  )!;

// ---------- 2.1 Beberapa foto retur ----------

describe("7B 2.1: pencarian per pasangan bagian dan foto retur digabung kode", () => {
  it("tutup terlepas: tempatnya kosong di B2 tetapi tutup tergeletak di B3, hasilnya ada (sama)", () => {
    const p = pengamatanDuaRetur([
      cari("Tutup botol", "B2", "tempatnya_terlihat_kosong", "mulut botol terbuka"),
      cari("Tutup botol", "B3", "terlihat", "tutup terlepas di samping botol"),
    ]);
    const t = tutupDari(p);
    assert.equal(t.hasil, "sama");
    assert.equal(t.bukti_retur, "B3");
    assert.match(t.keterangan, /Di B2 tempatnya kosong, tetapi bagian itu terlihat di B3/);
    // Jawaban lengkap juga lolos validasi, dan arah tidak "mendukung" karena tutupnya ada.
    const v = validasiHasilFoto({ teks: JSON.stringify(p) }, { kategori: "tidak-lengkap", foto: FOTO_TIGA, jumlahPesanan: 1 });
    assert.ok(v.ok, v.ok ? "" : v.galat.join(" | "));
    assert.equal(v.data.perbandingan.find((x) => x.hal === "Tutup botol")?.hasil, "sama");
  });
  it("bagian atas terpotong di semua foto retur tetap belum pasti", () => {
    const t = tutupDari(
      pengamatanDuaRetur([
        cari("Tutup botol", "B2", "tidak_dapat_dipastikan", "bagian atas terpotong"),
        cari("Tutup botol", "B3", "tidak_dapat_dipastikan", "bagian atas terpotong"),
      ]),
    );
    assert.equal(t.hasil, "tidak_pasti");
  });
  it("kosong jelas di B2 dan tidak terlihat di foto retur lain (B3 terpotong): tidak ada, sesuai aturan 7B", () => {
    const t = tutupDari(
      pengamatanDuaRetur([
        cari("Tutup botol", "B2", "tempatnya_terlihat_kosong", "mulut botol terbuka"),
        cari("Tutup botol", "B3", "tidak_dapat_dipastikan", "bagian atas terpotong"),
      ]),
    );
    assert.equal(t.hasil, "berbeda");
  });
  it("tanpa tempat yang jelas kosong di foto mana pun: belum pasti", () => {
    const t = gabungPencarian(
      "Tutup botol",
      [cari("Tutup botol", "B2", "tidak_dapat_dipastikan"), cari("Tutup botol", "B3", "tidak_dapat_dipastikan")],
      "B1",
      ["B2", "B3"],
    );
    assert.equal(t.hasil, "tidak_pasti");
  });
  it("tidak ada (berbeda) hanya jika tempatnya kosong dan semua foto retur sudah dicari", () => {
    const semua = tutupDari(
      pengamatanDuaRetur([
        cari("Tutup botol", "B2", "tempatnya_terlihat_kosong", "mulut botol terbuka"),
        cari("Tutup botol", "B3", "tempatnya_terlihat_kosong", "tidak ada tutup di kemasan"),
      ]),
    );
    assert.equal(semua.hasil, "berbeda");
    const sebagian = gabungPencarian("Tutup botol", [cari("Tutup botol", "B2", "tempatnya_terlihat_kosong")], "B1", ["B2", "B3"]);
    assert.equal(sebagian.hasil, "tidak_pasti");
    assert.match(sebagian.keterangan, /Belum dicari di B3/);
  });
  it("baris ganda untuk pasangan yang sama ditolak dengan kode dan nama bagian", () => {
    const p = pengamatanDuaRetur([
      cari("Tutup botol", "B2", "terlihat"),
      cari("Tutup botol", "B2", "terlihat"),
      cari("Tutup botol", "B3", "terlihat"),
    ]);
    const v = validasiHasilFoto({ teks: JSON.stringify(p) }, { kategori: "tidak-lengkap", foto: FOTO_TIGA, jumlahPesanan: 1 });
    assert.ok(!v.ok);
    assert.ok(v.kode.some((k) => k.kode === "pencarian_ganda" && (k.bagian ?? "").includes("Tutup botol")), JSON.stringify(v.kode));
  });
});

// ---------- 2.2 dan 2.3 Pemotongan teks dan kode galat ----------

describe("7B 2.2-2.3: teks panjang dipotong kode, galat disimpan sebagai kode", () => {
  it("potongTeks memotong di batas kata dan memberi tanda", () => {
    const t = potongTeks("satu dua tiga empat lima enam tujuh", 20);
    assert.ok(t.length <= 20, t);
    assert.ok(t.endsWith("…"), t);
  });
  it("teks pengamatan yang melebihi batas dipotong, jawaban tetap diterima", () => {
    const p = pengamatanDuaRetur([cari("Tutup botol", "B2", "terlihat"), cari("Tutup botol", "B3", "terlihat")]);
    p.foto[0].terlihat = "botol ".repeat(200);
    const v = validasiHasilFoto({ teks: JSON.stringify(p) }, { kategori: "tidak-lengkap", foto: FOTO_TIGA, jumlahPesanan: 1 });
    assert.ok(v.ok, v.ok ? "" : v.galat.join(" | "));
    assert.ok(v.dipotong.length >= 1);
    assert.ok(v.data.pengamatan.foto[0].terlihat.length <= 600);
  });
  it("argumen Pembela yang terlalu panjang dipotong, bukan ditolak", () => {
    const v = validasiPembela({ ada_argumen: true, argumen: [{ isi: "Di B2 badan botol terlihat utuh. ".repeat(20), bukti: ["B2"] }], catatan: "B2 dipakai." }, MASUKAN);
    assert.ok(v.ok, v.ok ? "" : v.galat.join(" | "));
    assert.ok(v.data.argumen[0].isi.length <= 300);
    assert.equal(v.dipotong, 1);
  });
  it("ringkasGalat: kode(bagian) tanpa teks panjang dari model", () => {
    const r = ringkasGalat([{ kode: "pencarian_ganda", bagian: "Tutup botol B2" }, { kode: "kata_terlarang" }]);
    assert.equal(r, "pencarian_ganda(Tutup botol B2); kata_terlarang");
    const panjang = ringkasGalat([{ kode: "format", bagian: "x".repeat(500) }]);
    assert.ok(panjang.length <= 300);
  });
  it("Koordinator: jawaban foto tidak sah dua kali, langkah gagal menyimpan kode galat", async () => {
    const { klien } = klienKoordinator({ foto: () => "bukan json" });
    const t = portTiruan(klien);
    await assert.rejects(jalankanKoordinator(dataKasus(), t.port), (e) => e instanceof GalatAgen && e.kode === "keluaran_tidak_sah");
    const l = t.langkah.find((x) => x.alat === "periksa_foto")!;
    assert.equal(l.status, "gagal");
    assert.match(l.hasil ?? "", /kode: json_tidak_sah/);
  });
});

// ---------- 2.4 dan 2.6 Jatah ulangan terpisah dan jeda acak ----------

function konteks(klien: KlienModel, o: { anggaran?: ReturnType<typeof buatAnggaran>; sisa?: number; acak?: number } = {}) {
  const pesan: string[] = [];
  const tidur: number[] = [];
  const model: string[] = [];
  const cfg = konfigurasiDariEnv({});
  const ktx: KonteksPanggil = {
    port: {
      klien,
      konfigurasi: cfg,
      async jatah(m) {
        model.push(m);
      },
      async tidur(ms) {
        tidur.push(ms);
      },
      sekarang: () => 0,
      acak: () => o.acak ?? 0.5,
    },
    anggaran: o.anggaran ?? buatAnggaran(6, 2, 2),
    sinyal: new AbortController().signal,
    sisaWaktu: () => o.sisa ?? 200_000,
    async catatPanggilan() {},
    async pesanLangkah(t) {
      pesan.push(t);
    },
  };
  return { ktx, pesan, tidur, model };
}
const minta = (model = "m"): PermintaanModel => ({ model, contents: [], config: {} });
const teks = (model: string): JawabanModel => ({ konten: undefined, teks: "{}", panggilanFungsi: [], pemakaian: { masuk: 0, keluar: 0, pikir: 0 }, modelDipakai: model, alasanSelesai: "STOP" });

describe("7B 2.4: jatah ulangan model foto dan model teks terpisah", () => {
  it("coba ulang model foto memakai jatah foto, jatah teks utuh", async () => {
    let n = 0;
    const k: KlienModel = { async kirim(p) { if (n++ < 2) throw new GalatModel(503, "api", "x"); return teks(p.model); } };
    const { ktx } = konteks(k);
    await panggilModel(ktx, "foto", minta("foto"));
    assert.equal(sisaUlanganFoto(ktx.anggaran), 0);
    assert.equal(sisaUlangan(ktx.anggaran), 2);
  });
  it("jatah foto habis: galat sibuk walau jatah teks masih ada", async () => {
    const k: KlienModel = { async kirim() { throw new GalatModel(503, "api", "x"); } };
    const { ktx } = konteks(k, { anggaran: buatAnggaran(6, 2, 0) });
    await assert.rejects(panggilModel(ktx, "foto", minta()), (e) => e instanceof GalatAgen && e.kode === "sibuk");
    assert.equal(sisaUlangan(ktx.anggaran), 2);
  });
  it("lanjutan uji argumen dipangkas agar tetap di dalam batas database", () => {
    assert.deepEqual(pick(jatahLanjutanArgumen({ jumlahPanggilan: 6, jumlahUlangan: 0 })), { maksUtama: 2, maksUlangan: 2, maksUlanganFoto: 0 });
    assert.deepEqual(pick(jatahLanjutanArgumen({ jumlahPanggilan: 10, jumlahUlangan: 3 })), { maksUtama: 2, maksUlangan: 0, maksUlanganFoto: 0 });
    assert.deepEqual(pick(jatahLanjutanArgumen({ jumlahPanggilan: 9, jumlahUlangan: 1 })), { maksUtama: 2, maksUlangan: 1, maksUlanganFoto: 0 });
  });
});
const pick = (a: ReturnType<typeof buatAnggaran>) => ({ maksUtama: a.maksUtama, maksUlangan: a.maksUlangan, maksUlanganFoto: a.maksUlanganFoto });

describe("7B 2.6: jeda coba ulang makin lama, acak, dan di dalam batas waktu", () => {
  const cfg = { jedaDasarMs: 6_000, jedaMaksMs: 30_000 };
  it("separuh tetap, separuh acak; makin lama tiap percobaan; paling lama jedaMaksMs", () => {
    assert.equal(hitungJeda(0, 0, cfg, 200_000), 3_000);
    assert.equal(hitungJeda(0, 1, cfg, 200_000), 6_000);
    assert.equal(hitungJeda(1, 0, cfg, 200_000), 6_000);
    assert.equal(hitungJeda(1, 1, cfg, 200_000), 12_000);
    assert.equal(hitungJeda(9, 1, cfg, 200_000), 30_000);
    assert.equal(hitungJeda(9, 0, cfg, 200_000), 15_000);
  });
  it("tidak melewati sisa waktu dikurangi 15 detik; null bila tidak cukup", () => {
    assert.equal(hitungJeda(3, 1, cfg, 20_000), 5_000);
    assert.equal(hitungJeda(0, 1, cfg, 15_500), null);
  });
  it("panggilModel memakai jeda acak dari port dan menulis pesan sibuk", async () => {
    let n = 0;
    const k: KlienModel = { async kirim(p) { if (n++ < 2) throw new GalatModel(429, "api", "x"); return teks(p.model); } };
    const { ktx, tidur, pesan } = konteks(k, { acak: 0 });
    await panggilModel(ktx, "agen", minta());
    assert.deepEqual(tidur, [3_000, 6_000]);
    assert.ok(pesan.includes("Layanan AI sedang sibuk, mencoba lagi"));
  });
  it("sisa waktu tidak cukup untuk jeda: berhenti dengan kode sibuk", async () => {
    const k: KlienModel = { async kirim() { throw new GalatModel(503, "api", "x"); } };
    const { ktx, tidur } = konteks(k, { sisa: 15_200 });
    await assert.rejects(panggilModel(ktx, "agen", minta()), (e) => e instanceof GalatAgen && e.kode === "sibuk");
    assert.deepEqual(tidur, []);
  });
});

// ---------- 2.7 Model cadangan ----------

describe("7B 2.7 (diperbarui 7E): model foto cadangan hanya aktif bila disetujui", () => {
  it("batas gemini-3.6-flash disiapkan: 5 per menit, 18 per hari", () => {
    assert.equal(BATAS_HARIAN_MODEL["gemini-3.6-flash"], 18);
    assert.equal(BATAS_MENIT_MODEL["gemini-3.6-flash"], 5);
  });
  it("hanya gemini-3.6-flash yang disetujui (7E); nama lain di GEMINI_MODEL_FOTO_CADANGAN tetap nonaktif", () => {
    assert.deepEqual([...MODEL_FOTO_CADANGAN_DISETUJUI], ["gemini-3.6-flash"]);
    assert.equal(konfigurasiDariEnv({ GEMINI_MODEL_FOTO_CADANGAN: "gemini-3.6-flash" }).modelFotoCadangan, "gemini-3.6-flash");
    assert.equal(konfigurasiDariEnv({ GEMINI_MODEL_FOTO_CADANGAN: "gemini-lain" }).modelFotoCadangan, null);
    assert.equal(konfigurasiDariEnv({}).modelFotoCadangan, null);
    assert.equal(modelCadanganAktif("gemini-3.6-flash", new Set(["gemini-3.6-flash"])), "gemini-3.6-flash");
    assert.equal(modelCadanganAktif("  ", new Set(["gemini-3.6-flash"])), null);
  });
  it("nonaktif (nama belum disetujui): model foto utama sibuk, cadangan tidak pernah diminta", async () => {
    const diminta: string[] = [];
    const { klien } = klienKoordinator({ foto: () => { throw new GalatModel(503, "api", "x"); }, catat: diminta });
    const t = portTiruan(klien, { cadanganEnv: "gemini-lain" });
    await assert.rejects(jalankanKoordinator(dataKasus(), t.port), (e) => e instanceof GalatAgen && e.kode === "sibuk");
    assert.ok(!diminta.includes("gemini-lain"), diminta.join(","));
    assert.ok(!t.jatah.includes("gemini-lain"));
  });
  it("aktif (disuntikkan): utama sibuk, pindah ke cadangan; model yang dipakai tercatat di hasil", async () => {
    const diminta: string[] = [];
    const { klien } = klienKoordinator({
      foto: (p) => {
        if (p.model === "foto-tiruan") throw new GalatModel(503, "api", "x");
        return JSON.stringify(pengamatanSatuRetur());
      },
      catat: diminta,
    });
    const t = portTiruan(klien, { cadangan: "cadangan-tiruan" });
    const h = await jalankanKoordinator(dataKasus(), t.port);
    assert.equal(h.modelFoto, "cadangan-tiruan");
    assert.ok(t.pesan.includes(PESAN_PINDAH_CADANGAN));
  });
  it("aktif: jawaban foto yang tidak lolos diperbaiki dengan model utama, bukan cadangan", async () => {
    const diminta: string[] = [];
    let ke = 0;
    const { klien } = klienKoordinator({ foto: () => (ke++ === 0 ? "bukan json" : JSON.stringify(pengamatanSatuRetur())), catat: diminta });
    const t = portTiruan(klien, { cadangan: "cadangan-tiruan" });
    const h = await jalankanKoordinator(dataKasus(), t.port);
    assert.equal(h.modelFoto, "foto-tiruan");
    assert.ok(!diminta.includes("cadangan-tiruan"));
  });
});

// ---------- 2.5 Hasil baca foto tersimpan ----------

describe("7B 2.5: hasil baca foto disimpan dan dipakai saat dilanjutkan", () => {
  it("hasil baca disimpan segera setelah periksa_foto, sebelum nilai_syarat gagal", async () => {
    const { klien } = klienKoordinator({ nilai: () => { throw new GalatModel(503, "api", "x"); } });
    const t = portTiruan(klien);
    await assert.rejects(jalankanKoordinator(dataKasus(), t.port), (e) => e instanceof GalatAgen && e.kode === "sibuk");
    assert.equal(t.tersimpan.length, 1);
    assert.equal(t.tersimpan[0].model, "foto-tiruan");
  });
  it("lanjutan: model foto tidak dipanggil, perbandingan dihitung ulang dari hasil tersimpan", async () => {
    const diminta: string[] = [];
    const { klien } = klienKoordinator({ catat: diminta });
    const t = portTiruan(klien);
    const h = await jalankanKoordinator(dataKasus(), t.port, { bacaFotoTersimpan: { pengamatan: pengamatanSatuRetur(), model: "foto-lama" } });
    assert.ok(!diminta.includes("foto-tiruan"), diminta.join(","));
    assert.equal(t.ambilFoto, 0);
    assert.equal(h.modelFoto, "foto-lama");
    assert.ok(h.perbandingan.length > 0);
    assert.match(t.langkah.find((l) => l.alat === "periksa_foto")?.hasil ?? "", /tanpa membaca foto ulang/);
  });
  it("lanjutan dengan foto yang berubah ditolak (foto_tidak_lengkap)", async () => {
    const { klien } = klienKoordinator({});
    const t = portTiruan(klien);
    const data = dataKasus({ bukti: [...dataKasus().bukti, { nomor: 3, jenis: "barang_retur", judul: "Barang retur", bisaDibaca: true }] });
    await assert.rejects(
      jalankanKoordinator(data, t.port, { bacaFotoTersimpan: { pengamatan: pengamatanSatuRetur(), model: "foto-lama" } }),
      (e) => e instanceof GalatAgen && e.kode === "foto_tidak_lengkap",
    );
  });
  it("aturan tombol lanjutkan: hanya pemeriksaan AI gagal dengan hasil baca tersimpan dan belum pernah dilanjutkan", () => {
    const dasar = { sumber: "ai", status: "gagal", pengamatanFoto: { foto: [] }, modelFoto: "m", lanjutan: 0, lanjutanDari: null as string | null };
    assert.equal(bisaLanjutkanPemeriksaan(dasar), true);
    assert.equal(bisaLanjutkanPemeriksaan({ ...dasar, pengamatanFoto: null }), false);
    assert.equal(bisaLanjutkanPemeriksaan({ ...dasar, lanjutan: 1 }), false);
    assert.equal(bisaLanjutkanPemeriksaan({ ...dasar, status: "selesai" }), false);
    assert.equal(bisaLanjutkanPemeriksaan({ ...dasar, sumber: "simulasi" }), false);
    assert.equal(bisaLanjutkanPemeriksaan({ ...dasar, lanjutanDari: "asal" }), false);
  });
});

// ---------- 2.8 Pembela: ketidakpastian bukan argumen ----------

const MASUKAN: MasukanArgumen = {
  kategori: "tidak-lengkap",
  produk: "Botol",
  jumlahPesanan: 1,
  alasanPembeli: "Tidak lengkap",
  tuntutan: "Dana kembali",
  klaimSeller: null,
  chat: [],
  bukti: [
    { nomor: 1, jenis: "packing", judul: "Packing" },
    { nomor: 2, jenis: "barang_retur", judul: "Retur" },
  ],
  temuan: [
    { nomor: 1, kualitas: "jelas", terlihat: "-", tidakPasti: "-" },
    { nomor: 2, kualitas: "jelas", terlihat: "-", tidakPasti: "-" },
  ],
  perbandingan: [
    { jenis: "kelengkapan", hal: "Tutup botol", hasil: "tidak_pasti", awal: 1, retur: 2, keterangan: "bagian atas terpotong" },
    { jenis: "kelengkapan", hal: "Sedotan", hasil: "berbeda", awal: 1, retur: 2, keterangan: "tempatnya kosong" },
  ],
  syarat: [],
  arah: "belum_pasti",
  kekuatanKoordinator: "Perlu bukti",
};

describe("7B 2.8: argumen yang hanya bersandar pada hal belum pasti dibuang kode", () => {
  it("instruksi Pembela menyebut ketidakpastian bukan argumen", () => {
    assert.match(INSTRUKSI_PEMBELA, /tutup tidak dapat dipastikan/);
    assert.match(INSTRUKSI_PEMBELA, /ketidakpastian, bukan argumen/);
  });
  it("argumen tentang tutup yang belum pasti dibuang, argumen sedotan tetap; kode P disusun ulang", () => {
    const h = buangArgumenTidakPasti(
      {
        argumen: [
          { kode: "P1", isi: "Tutup botol tidak dapat dipastikan di B2.", bukti: [1, 2] },
          { kode: "P2", isi: "Sedotan terlihat di B1, sedangkan di B2 tempat sedotan kosong.", bukti: [1, 2] },
        ],
        catatan: "B1 dan B2 dipakai.",
      },
      MASUKAN,
    );
    assert.equal(h.dibuang, 1);
    assert.deepEqual(h.argumen.map((a) => [a.kode, a.isi.slice(0, 7)]), [["P1", "Sedotan"]]);
    assert.ok(h.catatan.includes(CATATAN_ARGUMEN_DIBUANG(1)));
  });
  it("semua argumen dibuang: tidak ada argumen, catatan netral", () => {
    const h = buangArgumenTidakPasti({ argumen: [{ kode: "P1", isi: "Tutup botol belum pasti ada di B2.", bukti: [2] }], catatan: "-" }, MASUKAN);
    assert.equal(h.argumen.length, 0);
    assert.match(h.catatan, /Tidak ada argumen yang didukung bukti/);
  });
  it("argumen yang tidak merujuk perbandingan (misalnya syarat) tidak disentuh", () => {
    const h = buangArgumenTidakPasti({ argumen: [{ kode: "P1", isi: "Foto B2 menunjukkan jumlah barang satu buah.", bukti: [2] }], catatan: "-" }, MASUKAN);
    assert.equal(h.dibuang, 0);
  });
  it("pembuangan tidak memakai panggilan ulang: Pembela tetap satu permintaan", async () => {
    let panggil = 0;
    const k: KlienModel = {
      async kirim(p) {
        panggil++;
        return { ...teks(p.model), teks: JSON.stringify({ ada_argumen: true, argumen: [{ isi: "Tutup botol tidak dapat dipastikan di B2.", bukti: ["B1", "B2"] }], catatan: "B1 dan B2 dipakai." }) };
      },
    };
    const { jalankanPembela } = await import("../src/lib/agen/argumen");
    const { ktx } = konteks(k);
    const h = await jalankanPembela(MASUKAN, ktx);
    assert.equal(panggil, 1);
    assert.equal(h.argumen.length, 0);
    assert.equal(h.dibuang, 1);
  });
});

// ---------- 3 Pesan untuk seller ----------

describe("7B 3: pesan waktu dan pesan gagal", () => {
  it("waktu berjalan ditulis dengan kata", () => {
    assert.equal(teksLamaBerjalan(45), "45 detik");
    assert.equal(teksLamaBerjalan(60), "1 menit");
    assert.equal(teksLamaBerjalan(125), "2 menit 5 detik");
  });
  it("galat layanan menegaskan bahwa fotonya tidak salah", () => {
    for (const kode of ["sibuk", "antrean_penuh", "batas_waktu", "batas_panggilan", "keluaran_tidak_sah", "macet", "layanan_ai"]) {
      assert.ok(pesanGagalAi(kode).includes(BUKAN_KARENA_FOTO), kode);
    }
    assert.ok(!pesanGagalAi("foto_tidak_tersedia").includes(BUKAN_KARENA_FOTO));
  });
  it("langkah berikutnya: lanjutkan bila hasil baca tersimpan, selain itu tunggu lalu periksa lagi", () => {
    assert.match(langkahGagalAi("sibuk", { bisaLanjut: true }), /Lanjutkan pemeriksaan.*tidak dibaca ulang/);
    assert.match(langkahGagalAi("sibuk"), /Tunggu beberapa menit, lalu jalankan pemeriksaan lagi/);
    assert.equal(langkahGagalAi("kuota_habis", { bisaLanjut: true }), "");
  });
});

// ---------- Mode tiruan (hanya komputer pengembang) ----------

describe("7B: klien tiruan untuk uji tampilan", () => {
  it("tidak pernah aktif di produksi", () => {
    assert.equal(modeAiTiruan({ NODE_ENV: "production", SANGGAH_AI_TIRUAN: "1" }), false);
    assert.equal(modeAiTiruan({ NODE_ENV: "development" }), false);
    assert.equal(modeAiTiruan({ NODE_ENV: "development", SANGGAH_AI_TIRUAN: "1" }), true);
  });
  it("skenario dari penanda nama produk", () => {
    assert.equal(skenarioDariProduk("Botol [tiruan:sibuk-setelah-foto]"), "sibuk-setelah-foto");
    assert.equal(skenarioDariProduk("Botol [tiruan:sibuk]"), "sibuk");
    assert.equal(skenarioDariProduk("Botol"), "berhasil");
  });
  it("pengamatan dan penilaian tiruan lolos validasi untuk foto uji tampilan (packing, resi, retur)", () => {
    const d = { kategori: "tidak-lengkap" as const, produk: "Botol", jumlah: 1, bukti: [
      { nomor: 1, jenis: "packing" as const, bisaDibaca: true },
      { nomor: 2, jenis: "label_resi" as const, bisaDibaca: true },
      { nomor: 3, jenis: "barang_retur" as const, bisaDibaca: true },
    ] };
    const v = validasiHasilFoto({ teks: JSON.stringify(pengamatanTiruan(d)) }, { kategori: d.kategori, foto: d.bukti, jumlahPesanan: 1 });
    assert.ok(v.ok, v.ok ? "" : v.galat.join(" | "));
    assert.equal(v.data.perbandingan.find((x) => x.hal === "Tutup")?.hasil, "tidak_pasti");
    assert.equal(nilaiTiruan("tidak-lengkap").syarat.length, ATURAN_SHOPEE["tidak-lengkap"].syarat.length);
  });
  it("Koordinator dengan klien tiruan: berhasil; sibuk-setelah-foto gagal sibuk dengan hasil baca tersimpan", async () => {
    const data = dataKasus({ produk: "Botol" });
    const ok = portTiruan(buatKlienTiruan(data, { jedaMs: 0 }));
    const h = await jalankanKoordinator(data, ok.port);
    assert.equal(h.modelFoto, "tiruan-foto-tiruan");
    const sibukData = dataKasus({ produk: "Botol [tiruan:sibuk-setelah-foto]" });
    const s = portTiruan(buatKlienTiruan(sibukData, { jedaMs: 0 }));
    await assert.rejects(jalankanKoordinator(sibukData, s.port), (e) => e instanceof GalatAgen && e.kode === "sibuk");
    assert.equal(s.tersimpan.length, 1);
    // Pekerjaan lanjutan: klien baru, hasil baca tersimpan, berhasil.
    const l = portTiruan(buatKlienTiruan(sibukData, { jedaMs: 0 }));
    const hl = await jalankanKoordinator(sibukData, l.port, { bacaFotoTersimpan: s.tersimpan[0] });
    assert.equal(hl.modelFoto, "tiruan-foto-tiruan");
  });
});

// ---------- 4 Aturan Shopee ----------

function semuaBerkas(dir: string, hasil: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) semuaBerkas(p, hasil);
    else if (/\.(ts|tsx|mts|mjs|css)$/.test(n)) hasil.push(p);
  }
  return hasil;
}

describe("7B 4: aturan Shopee digabung, tanpa perlu dicek ulang", () => {
  it("tidak lengkap dan berbeda/dipakai memakai tiga syarat yang sama", () => {
    const a = ATURAN_SHOPEE["tidak-lengkap"].syarat.map((s) => s.nama);
    const b = ATURAN_SHOPEE["berbeda-dipakai"].syarat.map((s) => s.nama);
    assert.equal(a.length, 3);
    assert.deepEqual(a, b);
  });
  it("tanggal cek aturan 24 Desember 2026", () => {
    assert.equal(SUMBER_ATURAN.dicekPada, "2026-12-24");
    assert.equal(SUMBER_ATURAN.dicekPadaTeks, "24 Desember 2026");
  });
  it("tidak ada 'perlu dicek ulang' di data, UI, dan instruksi agen", () => {
    const temuan = semuaBerkas("src").filter((f) => {
      const isi = readFileSync(f, "utf8");
      // Komentar sejarah di aturan-shopee.ts menjelaskan penghapusannya; selain itu tidak boleh ada.
      const tanpaKomentar = isi.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
      return /perlu dicek ulang|perlu_dicek_ulang|perluDicekUlang/i.test(tanpaKomentar);
    });
    assert.deepEqual(temuan, []);
  });
});

// ---------- Klien dan port tiruan untuk Koordinator ----------

function pengamatanSatuRetur(): PengamatanFoto {
  return {
    foto: [
      { bukti: "B1", kualitas: "jelas", terlihat: "botol dengan tutup", tidak_pasti: "-" },
      { bukti: "B2", kualitas: "jelas", terlihat: "botol", tidak_pasti: "-" },
    ],
    bagian_awal: [{ nama: "Tutup botol", bukti_awal: "B1", ciri: "krem" }],
    pencarian: [cari("Tutup botol", "B2", "tempatnya_terlihat_kosong", "mulut botol terbuka")],
    jumlah: [{ barang: "Botol", bukti_awal: "B1", bukti_retur: "B2", jumlah_dapat_dihitung: true, jumlah_awal: 1, jumlah_retur: 1, keterangan: "-" }],
    kondisi: [],
    identitas: [{ bukti_awal: "B1", bukti_retur: "B2", status: "barang_sama", ciri_awal: "botol hitam", ciri_retur: "botol hitam" }],
    perbedaan_barang: [],
    foto_tambahan: [],
  };
}

function dataKasus(ubah: Partial<DataKasusAgen> = {}): DataKasusAgen {
  return {
    kategori: "tidak-lengkap",
    produk: "Botol minum",
    varian: null,
    jumlah: 1,
    harga: 100_000,
    alasanPembeli: "Tidak lengkap",
    tuntutan: "Pengembalian dana",
    klaimSeller: null,
    chat: [],
    bukti: [
      { nomor: 1, jenis: "packing", judul: "Foto packing", bisaDibaca: true },
      { nomor: 2, jenis: "barang_retur", judul: "Barang retur", bisaDibaca: true },
    ],
    ...ubah,
  };
}

function jawabFungsi(model: string, calls: { name: string; args: Record<string, unknown> }[]): JawabanModel {
  const fc: FunctionCall[] = calls.map((c, i) => ({ id: `c${i}`, name: c.name, args: c.args }));
  return { konten: { role: "model", parts: fc.map((f) => ({ functionCall: f })) }, teks: undefined, panggilanFungsi: fc, pemakaian: { masuk: 0, keluar: 0, pikir: 0 }, modelDipakai: model, alasanSelesai: "STOP" };
}

function klienKoordinator(o: { foto?: (p: PermintaanModel) => string; nilai?: () => Record<string, unknown>; catat?: string[] }) {
  const klien: KlienModel = {
    async kirim(p) {
      o.catat?.push(p.model);
      if (p.config.responseJsonSchema) {
        const isi = o.foto ? o.foto(p) : JSON.stringify(pengamatanSatuRetur());
        return { ...teks(p.model), teks: isi, modelDipakai: p.model };
      }
      const boleh = p.config.toolConfig?.functionCallingConfig?.allowedFunctionNames ?? [];
      if (boleh.includes("ambil_pesanan")) {
        return jawabFungsi(p.model, [
          { name: "susun_rencana", args: { langkah: [{ alat: "ambil_pesanan", tujuan: "baca" }, { alat: "cari_kebijakan", tujuan: "syarat" }, { alat: "periksa_foto", tujuan: "foto" }, { alat: "nilai_syarat", tujuan: "nilai" }] } },
          { name: "ambil_pesanan", args: {} },
          { name: "cari_kebijakan", args: {} },
        ]);
      }
      if (boleh.includes("periksa_foto")) return jawabFungsi(p.model, [{ name: "periksa_foto", args: { fokus: ["kelengkapan"] } }]);
      return jawabFungsi(p.model, [{ name: "nilai_syarat", args: o.nilai ? o.nilai() : nilaiTiruan("tidak-lengkap") }]);
    },
  };
  return { klien };
}

function portTiruan(klien: KlienModel, o: { cadangan?: string; cadanganEnv?: string } = {}) {
  const langkah: { id: string; alat: string; status: string; hasil?: string }[] = [];
  const pesan: string[] = [];
  const panggilan: CatatanPanggilan[] = [];
  const jatah: string[] = [];
  const tersimpan: { pengamatan: PengamatanFoto; model: string }[] = [];
  const hitung = { ambilFoto: 0 };
  const cfg = {
    ...konfigurasiDariEnv({ GEMINI_MODEL_AGEN: "agen-tiruan", GEMINI_MODEL_FOTO: "foto-tiruan", GEMINI_MODEL_FOTO_CADANGAN: o.cadanganEnv }),
    ...(o.cadangan ? { modelFotoCadangan: o.cadangan } : {}),
  };
  const port: PortAgen = {
    klien,
    konfigurasi: cfg,
    catat: {
      async rencana() {},
      async mulai(alat) {
        const id = `L${langkah.length + 1}`;
        langkah.push({ id, alat, status: "berjalan" });
        return id;
      },
      async pesan(_id, t) {
        pesan.push(t);
      },
      async selesai(id, hasil) {
        Object.assign(langkah.find((l) => l.id === id)!, { status: "selesai", hasil });
      },
      async gagal(id, hasil) {
        Object.assign(langkah.find((l) => l.id === id)!, { status: "gagal", hasil });
      },
      async panggilan(c) {
        panggilan.push(c);
      },
    },
    async ambilFoto(nomor) {
      hitung.ambilFoto++;
      return nomor.map((n) => ({ nomor: n, jenis: n === 1 ? "packing" : "barang_retur", tipeKonten: "image/jpeg", data: "AAAA" }));
    },
    async jatah(model) {
      jatah.push(model);
    },
    async tidur() {},
    sekarang: () => Date.now(),
    acak: () => 0,
    async simpanBacaFoto(h) {
      tersimpan.push(h);
    },
  };
  return {
    port,
    langkah,
    pesan,
    panggilan,
    jatah,
    tersimpan,
    get ambilFoto() {
      return hitung.ambilFoto;
    },
  };
}
