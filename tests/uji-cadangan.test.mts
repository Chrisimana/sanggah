import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { GalatModel, type KlienModel, type PermintaanModel } from "../src/lib/agen/klien-model";
import { MODEL_FOTO_CADANGAN_DISETUJUI } from "../src/lib/agen/konfigurasi";
import {
  hashBeku,
  jalankanUji,
  klienTerjaga,
  MAKS_PERMINTAAN,
  MODEL_DILARANG,
  MODEL_UJI,
  nilai,
  susunLaporan,
  SYARAT_LULUS,
  UJI_ULANG,
  type HasilKasus,
  type KasusFoto,
  type KunciArah,
} from "../scripts/uji-cadangan/inti";
import { muatKasusCadangan, SHA_KASUS } from "../scripts/uji-cadangan/muat-kasus";
import { buatKlienTiruanCadangan } from "../scripts/uji-cadangan/tiruan";
import { BERKAS_BAWAAN } from "../scripts/uji-kasus/muat";

// Pelaksana dan penilai diuji dengan bentuk 10 kasus yang disalin ke tests/data (tanpa foto dan tanpa alasan kunci);
// klien tiruan hanya memakai kode, kategori, jumlah, serta nomor dan jenis foto. Isi foto diganti data pengganti.
const fixture = JSON.parse(readFileSync("tests/data/uji-cadangan-kasus.json", "utf8")) as {
  kasus: (Omit<KasusFoto, "foto"> & { foto: Omit<KasusFoto["foto"][number], "data">[] })[];
  kunci: KunciArah[];
};
const muat: { kasus: KasusFoto[]; kunci: KunciArah[] } = {
  kasus: fixture.kasus.map((k) => ({
    ...k,
    foto: k.foto.map((f) => ({ ...f, data: Buffer.from(`foto-pengganti-${k.kode}-${f.nomor}`).toString("base64") })),
  })),
  kunci: fixture.kunci,
};
// Kasus uji asli (foto dan kunci) dan hasil lama ada di uji-ai/, arsip lokal yang diabaikan Git.
const LEWATI_TANPA_ARSIP = existsSync(BERKAS_BAWAAN) ? false : "arsip kasus uji (uji-ai/) tidak ada: berkas lokal yang diabaikan Git, tidak ikut di clone";
const BERKAS_HASIL_LAMA = "uji-ai/2026-12-24_cadangan-3.6-flash_hasil/hasil.json";
const tanpaTidur = { tidur: async () => {} };
const jatahBebas = { ambil: async () => true };

describe("uji model cadangan: ketentuan beku", () => {
  it("syarat lulus, model, dan batas sesuai keputusan pemilik", () => {
    assert.deepEqual(
      { ...SYARAT_LULUS, tidakBolehMendukung: [...SYARAT_LULUS.tidakBolehMendukung] },
      { minArahBenar: 8, jumlahKasus: 10, tidakBolehMendukung: ["K03", "K04", "K09"], maksGagalTeknis: 2 },
    );
    assert.equal(MODEL_UJI, "gemini-3.6-flash");
    assert.deepEqual([...MODEL_DILARANG], ["gemini-4-hydrogen"]);
    assert.equal(MAKS_PERMINTAAN, 14);
    assert.match(hashBeku(), /^[0-9a-f]{64}$/);
    assert.equal(hashBeku(), hashBeku());
  });
  it("hanya gemini-3.6-flash yang disetujui sebagai cadangan; salinan bentuk kasus berisi 10 kasus", () => {
    assert.deepEqual([...MODEL_FOTO_CADANGAN_DISETUJUI], ["gemini-3.6-flash"]);
    assert.equal(muat.kasus.length, 10);
    assert.deepEqual(muat.kunci.map((k) => k.kode), muat.kasus.map((k) => k.kode));
  });
  it("10 kasus dimuat dari berkas yang sha256-nya sama, dan bentuknya sama dengan salinan di tests/data", { skip: LEWATI_TANPA_ARSIP }, () => {
    const asli = muatKasusCadangan();
    assert.deepEqual(asli.galat, []);
    assert.equal(asli.sha256, SHA_KASUS);
    assert.equal(asli.kasus.length, 10);
    assert.deepEqual(asli.kunci, fixture.kunci);
    assert.deepEqual(
      asli.kasus.map((k) => ({ kode: k.kode, kategori: k.kategori, jumlah: k.jumlah, foto: k.foto.map((f) => ({ nomor: f.nomor, jenis: f.jenis, tipeKonten: f.tipeKonten })) })),
      fixture.kasus,
    );
  });
});

describe("uji model cadangan: pelaksana", () => {
  it("penjaga menolak gemini-4-hydrogen dan permintaan ke-15", async () => {
    const dasar: KlienModel = { kirim: async () => ({ konten: undefined, teks: "{}", panggilanFungsi: [], pemakaian: { masuk: 0, keluar: 0, pikir: 0 }, modelDipakai: "x", alasanSelesai: "STOP" }) };
    const hitung = { n: 0 };
    const k = klienTerjaga(dasar, hitung);
    await assert.rejects(k.kirim({ model: "gemini-4-hydrogen", contents: [], config: {} } as PermintaanModel), /tidak boleh dipanggil/);
    for (let i = 0; i < MAKS_PERMINTAAN; i++) await k.kirim({ model: MODEL_UJI, contents: [], config: {} } as PermintaanModel);
    await assert.rejects(k.kirim({ model: MODEL_UJI, contents: [], config: {} } as PermintaanModel), /Batas 14/);
  });
  it("tiruan: satu permintaan per kasus, ulangan hanya untuk gangguan teknis, jawaban tidak sah tidak diulang", async () => {
    const t = buatKlienTiruanCadangan(muat.kasus);
    const r = await jalankanUji({ kasus: muat.kasus, klien: t, jatah: jatahBebas, saatKasus: t.pilihKasus, ...tanpaTidur });
    const per = Object.fromEntries(r.hasil.map((h) => [h.kode, h]));
    assert.equal(per.K02.permintaan, 2);
    assert.equal(per.K02.status, "dibaca");
    assert.equal(per.K05.permintaan, 1);
    assert.equal(per.K05.status, "tidak_sah");
    assert.equal(per.K07.permintaan, 2);
    assert.equal(per.K07.status, "gagal_teknis");
    assert.equal(r.permintaan, 12);
    assert.ok(t.panggilan.every((p) => p.model === MODEL_UJI));
  });
  it("kode kasus dan isian kunci tidak pernah ikut ke model", async () => {
    const terkirim: string[] = [];
    const t = buatKlienTiruanCadangan(muat.kasus);
    const pengintai: KlienModel = {
      kirim: async (p, s) => {
        terkirim.push(JSON.stringify(p.contents.map((c) => c.parts?.map((x) => x.text ?? "")).flat()) + JSON.stringify(p.config.systemInstruction));
        return t.kirim(p, s);
      },
    };
    await jalankanUji({ kasus: muat.kasus, klien: pengintai, jatah: jatahBebas, saatKasus: t.pilihKasus, ...tanpaTidur });
    assert.ok(terkirim.length > 0);
    assert.ok(!/arah_diterima|kekuatan_diterima|"K0\d"|K10/.test(terkirim.join("\n")));
  });
  it("alasan kunci jawaban kasus uji asli tidak pernah ikut ke model", { skip: LEWATI_TANPA_ARSIP }, async () => {
    const asli = muatKasusCadangan();
    const isiKunci = (JSON.parse(readFileSync(BERKAS_BAWAAN, "utf8")) as { kunci: { alasan: string } }[]).map((k) => k.kunci.alasan);
    const terkirim: string[] = [];
    const t = buatKlienTiruanCadangan(asli.kasus);
    const pengintai: KlienModel = {
      kirim: async (p, s) => {
        terkirim.push(JSON.stringify(p.contents.map((c) => c.parts?.map((x) => x.text ?? "")).flat()) + JSON.stringify(p.config.systemInstruction));
        return t.kirim(p, s);
      },
    };
    await jalankanUji({ kasus: asli.kasus, klien: pengintai, jatah: jatahBebas, saatKasus: t.pilihKasus, ...tanpaTidur });
    const semua = terkirim.join("\n");
    for (const a of isiKunci) assert.ok(!semua.includes(a.slice(0, 40)), "alasan kunci ikut terkirim");
    assert.ok(!/arah_diterima|kekuatan_diterima|"K0\d"|K10/.test(semua));
  });
  it("semua permintaan sibuk: total tidak melewati 14 dan setiap kasus tetap mendapat satu permintaan", async () => {
    const sibuk: KlienModel = { kirim: async () => { throw new GalatModel(503, "api", "sibuk"); } };
    const r = await jalankanUji({ kasus: muat.kasus, klien: sibuk, jatah: jatahBebas, ...tanpaTidur });
    assert.ok(r.permintaan <= MAKS_PERMINTAAN);
    assert.equal(r.permintaan, 14);
    assert.ok(r.hasil.every((h) => h.status === "gagal_teknis" && h.permintaan >= 1));
    const p = nilai(r.hasil, muat.kunci, r.permintaan);
    assert.equal(p.gagalTeknis, 10);
    assert.equal(p.lulus, false);
  });
  it("galat 400 bukan gangguan teknis sementara: tidak diulang", async () => {
    const tolak: KlienModel = { kirim: async () => { throw new GalatModel(400, "api", "ditolak"); } };
    const r = await jalankanUji({ kasus: muat.kasus.slice(0, 1), klien: tolak, jatah: jatahBebas, ...tanpaTidur });
    assert.equal(r.hasil[0].permintaan, 1);
  });
  it("kuota habis: berhenti rapi, sisa kasus tidak dijalankan, tidak bisa dinyatakan lulus", async () => {
    let n = 0;
    const t = buatKlienTiruanCadangan(muat.kasus);
    const r = await jalankanUji({ kasus: muat.kasus, klien: t, jatah: { ambil: async () => n++ < 3 }, saatKasus: t.pilihKasus, ...tanpaTidur });
    assert.equal(r.berhenti, "kuota_habis");
    assert.ok(r.hasil.slice(3).every((h) => h.status === "tidak_dijalankan"));
    assert.equal(nilai(r.hasil, muat.kunci, r.permintaan).lulus, false);
  });
});

describe("uji model cadangan: penilai dan laporan", () => {
  const h = (kode: string, arah: HasilKasus["arah"], status: HasilKasus["status"] = "dibaca"): HasilKasus => ({
    kode, status, arah, permintaan: 1, durasiMs: 1000, modelDipakai: MODEL_UJI, kode_galat: null, perbandingan: [],
  });
  const benarSemua = () => muat.kunci.map((k) => h(k.kode, k.arah[0]));
  it("10 benar: lulus", () => {
    assert.equal(nilai(benarSemua(), muat.kunci, 10).lulus, true);
  });
  it("8 benar dan 2 gagal teknis: lulus; 7 benar: tidak lulus", () => {
    const x = benarSemua();
    x[0] = h(x[0].kode, null, "gagal_teknis");
    x[1] = h(x[1].kode, null, "gagal_teknis");
    assert.equal(nilai(x, muat.kunci, 12).lulus, true);
    x[4] = h(x[4].kode, "mendukung");
    assert.equal(nilai(x, muat.kunci, 12).lulus, false);
  });
  it("K04 dibaca mendukung: syarat b gagal walau 9 benar", () => {
    const x = benarSemua().map((y) => (y.kode === "K04" ? h("K04", "mendukung") : y));
    const p = nilai(x, muat.kunci, 10);
    assert.equal(p.benar, 9);
    assert.deepEqual(p.pelanggaranB, ["K04"]);
    assert.equal(p.lulus, false);
  });
  it("3 gagal teknis: syarat c gagal", () => {
    const x = benarSemua().map((y, i) => (i < 3 ? h(y.kode, null, "gagal_teknis") : y));
    assert.equal(nilai(x, muat.kunci, 13).syarat.c, false);
  });
  it("laporan tiruan diberi label jelas dan memuat semua syarat", () => {
    const t = susunLaporan(nilai(benarSemua(), muat.kunci, 10), { mode: "tiruan", hashBeku: "h", hashKasus: SHA_KASUS, mulai: "m", berhenti: null });
    assert.match(t, /TIRUAN, bukan hasil model/);
    assert.match(t, /minimal 8 dari 10/);
    assert.match(t, /K03, K04, K09/);
    assert.match(t, /paling banyak 2/);
  });
});

describe("uji model cadangan: skrip", () => {
  const src = readFileSync("scripts/uji-cadangan/jalankan.mts", "utf8");
  it("asli wajib berkas beku dan --sha256 yang sama; kuota DB hanya dimuat di mode asli", () => {
    assert.match(src, /a\.sha256 !== hBeku/);
    assert.match(src, /includes\(`\*\*\$\{hBeku\}\*\*`\)/);
    assert.ok(src.indexOf('await import("../../src/lib/server/kuota-ai")') > src.indexOf("if (asli) {\n  const kuota"));
  });
  it("tidak membuat kasus dan tidak menulis hasil ke database; berkas hasil tidak pernah ditimpa", () => {
    assert.doesNotMatch(src, /insert\(|\.update\(|INSERT INTO|kasus-repo|aksi-kasus|ambilDb/);
    assert.equal((src.match(/flag: "wx"/g) ?? []).length, 4);
  });
});

describe("uji model cadangan: bacaan tersimpan dan uji ulang (7E)", () => {
  it("hasil menyimpan bacaan per foto, pencarian tiap bagian, dan identitas barang; jawaban tidak sah disimpan mentah", async () => {
    const t = buatKlienTiruanCadangan(muat.kasus);
    const r = await jalankanUji({ kasus: muat.kasus, klien: t, jatah: jatahBebas, saatKasus: t.pilihKasus, ...tanpaTidur });
    const per = Object.fromEntries(r.hasil.map((h) => [h.kode, h]));
    assert.ok(per.K01.bacaan && per.K01.bacaan.foto.length > 0 && per.K01.bacaan.pencarian.length > 0);
    assert.ok(per.K01.bacaan!.identitas.length > 0);
    assert.equal(per.K08.identitas?.hasil, "berbeda");
    assert.equal(per.K08.arah, "mendukung");
    assert.equal(per.K05.jawabanMentah, "bukan json");
    const laporan = susunLaporan(nilai(r.hasil, muat.kunci, r.permintaan), { mode: "tiruan", hashBeku: "h", hashKasus: SHA_KASUS, mulai: "m", berhenti: null });
    assert.match(laporan, /## Bacaan per kasus/);
    assert.match(laporan, /Pencarian tiap bagian di foto retur:/);
    assert.match(laporan, /Identitas dihitung kode: barang berbeda/);
  });
  it("teks log kasus terakhir: ulangan tidak dijalankan karena batas permintaan, bukan demi kasus berikutnya", async () => {
    const log: string[] = [];
    const sibuk: KlienModel = { kirim: async () => { throw new GalatModel(503, "api", "sibuk"); } };
    await jalankanUji({ kasus: muat.kasus, klien: sibuk, jatah: jatahBebas, catat: (x) => log.push(x), ...tanpaTidur });
    const k10 = log.filter((x) => x.startsWith("K10:"));
    assert.ok(k10.some((x) => /tidak dijalankan karena batas 14 permintaan sudah tercapai/.test(x)), k10.join(" | "));
    assert.ok(!k10.some((x) => /kasus berikutnya/.test(x)));
    assert.ok(log.some((x) => /^K05: ulangan teknis dilewati agar 5 kasus berikutnya/.test(x)), log.join(" | "));
  });
  it("uji ulang: K08 lalu K03, maks 4 permintaan, sha256 beku dan berkas terpisah dari uji 10 kasus", async () => {
    assert.deepEqual([...UJI_ULANG.kasus], ["K08", "K03"]);
    assert.equal(UJI_ULANG.maksPermintaan, 4);
    assert.notEqual(hashBeku("ulang"), hashBeku("penuh"));
    assert.notEqual(UJI_ULANG.berkasBeku, "uji-ai/2026-12-24_cadangan-3.6-flash_instruksi.md");
    assert.match(UJI_ULANG.folderHasil, /uji-ulang_hasil$/);
    const kasus = UJI_ULANG.kasus.map((k) => muat.kasus.find((x) => x.kode === k)!);
    const sibuk: KlienModel = { kirim: async () => { throw new GalatModel(503, "api", "sibuk"); } };
    const r = await jalankanUji({ kasus, klien: sibuk, jatah: jatahBebas, maksPermintaan: 4, ...tanpaTidur });
    assert.equal(r.permintaan, 4);
    assert.deepEqual(r.hasil.map((h) => h.permintaan), [2, 2]);
    const laporan = susunLaporan(nilai(r.hasil, muat.kunci, r.permintaan), { mode: "asli", hashBeku: "h", hashKasus: SHA_KASUS, mulai: "m", berhenti: null, varian: "ulang" });
    assert.match(laporan, /^# Uji ulang setelah perbaikan/);
    assert.match(laporan, /diperbaiki SETELAH melihat hasil K08/);
    assert.doesNotMatch(laporan, /Kesimpulan: (LULUS|TIDAK LULUS)/);
  });
  it("hasil uji 10 kasus yang lama tidak berubah", { skip: existsSync(BERKAS_HASIL_LAMA) ? false : "arsip hasil uji (uji-ai/) tidak ada: berkas lokal yang diabaikan Git, tidak ikut di clone" }, () => {
    const h = JSON.parse(readFileSync(BERKAS_HASIL_LAMA, "utf8"));
    assert.equal(h.penilaian.lulus, true);
    assert.equal(h.penilaian.benar, 8);
    assert.equal(h.hashBeku, "2bd65092598bfadad44dd824a6a999371f5a6cec496a71822095768ea1813b13");
  });
});
