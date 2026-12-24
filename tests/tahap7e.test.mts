/**
 * Tahap 7E: model foto cadangan aktif (hanya bila model utama sibuk atau kuotanya habis) dan identitas barang
 * (barang yang sama, berbeda, atau belum pasti) yang dihitung kode. Semua tiruan, tanpa jaringan dan tanpa database.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import type { FunctionCall } from "@google/genai";
import { hitungArah, kalimatIdentitas } from "../src/lib/agen/arah";
import { dataUntukModel, siapkanMasukan, type MasukanArgumen } from "../src/lib/agen/argumen";
import { GalatModel, type JawabanModel, type KlienModel, type PermintaanModel } from "../src/lib/agen/klien-model";
import { buatKlienTiruan, nilaiTiruan, pengamatanTiruan } from "../src/lib/agen/klien-tiruan";
import { adalahModelCadangan, konfigurasiDariEnv, MODEL_FOTO_CADANGAN_DISETUJUI } from "../src/lib/agen/konfigurasi";
import { GalatAgen, jalankanKoordinator, type DataKasusAgen, type PortAgen } from "../src/lib/agen/koordinator";
import {
  buatAnggaran,
  KETERANGAN_CADANGAN,
  panggilModel,
  PESAN_PINDAH_CADANGAN,
  PESAN_PINDAH_CADANGAN_KUOTA,
  type KonteksPanggil,
} from "../src/lib/agen/pemanggil";
import {
  hitungIdentitas,
  INSTRUKSI_PEMBACA_FOTO,
  validasiHasilFoto,
  type PengamatanFoto,
  type PerbandinganFoto,
} from "../src/lib/agen/periksa-foto";
import { SARAN_CEK_KATEGORI } from "../src/lib/pesan-ai";

const baca = (p: string) => readFileSync(p, "utf8");

// ---------- Bahan ----------

type Identitas = PengamatanFoto["identitas"][number];
type Beda = PengamatanFoto["perbedaan_barang"][number];
const idn = (status: Identitas["status"], retur = "B2"): Identitas => ({
  bukti_awal: "B1",
  bukti_retur: retur,
  status,
  ciri_awal: "badan bening, tutup krem",
  ciri_retur: "badan bening, tutup krem",
});
const beda = (jenis: Beda["jenis"], retur = "B2"): Beda => ({ bukti_retur: retur, jenis, di_foto_awal: "a", di_foto_retur: "b" });
const banding = (jenis: PerbandinganFoto["jenis"], hasil: PerbandinganFoto["hasil"]): PerbandinganFoto => ({
  jenis,
  hal: "Bagian",
  hasil,
  bukti_awal: "B1",
  bukti_retur: "B2",
  keterangan: "-",
});

/** Pengamatan sah: B1 packing, B2 retur; tutup terlihat atau kosong. */
function pengamatan(o: { identitas?: Identitas[]; perbedaan?: Beda[]; tutup?: "terlihat" | "tempatnya_terlihat_kosong" } = {}): PengamatanFoto {
  return {
    foto: [
      { bukti: "B1", kualitas: "jelas", terlihat: "botol dengan tutup", tidak_pasti: "-" },
      { bukti: "B2", kualitas: "jelas", terlihat: "botol", tidak_pasti: "-" },
    ],
    bagian_awal: [
      { nama: "Badan", bukti_awal: "B1", ciri: "bening" },
      { nama: "Tutup", bukti_awal: "B1", ciri: "krem" },
    ],
    pencarian: [
      { nama: "Badan", bukti_retur: "B2", status: "terlihat", yang_tampak: "badan", cek_sudut: "-" },
      { nama: "Tutup", bukti_retur: "B2", status: o.tutup ?? "terlihat", yang_tampak: "tutup terlepas di samping", cek_sudut: "-" },
    ],
    jumlah: [{ barang: "Botol", bukti_awal: "B1", bukti_retur: "B2", jumlah_dapat_dihitung: true, jumlah_awal: 1, jumlah_retur: 1, keterangan: "-" }],
    kondisi: [{ bagian: "Badan", bukti_retur: "B2", status: "terlihat_sama", keterangan: "utuh" }],
    identitas: o.identitas ?? [idn("barang_sama")],
    perbedaan_barang: o.perbedaan ?? [],
    foto_tambahan: [],
  };
}
const FOTO = [
  { nomor: 1, jenis: "packing" as const },
  { nomor: 2, jenis: "barang_retur" as const },
];

// ---------- 2. Identitas barang ----------

describe("7E 2: identitas barang dihitung kode", () => {
  it("barang_berbeda dengan perbedaan ciri khas (warna) = barang berbeda; keterangan memakai ciri di kedua foto", () => {
    const i = hitungIdentitas({ identitas: [idn("barang_berbeda")], perbedaan_barang: [beda("warna")] })!;
    assert.equal(i.hasil, "berbeda");
    assert.match(i.keterangan, /warna: a di foto awal B1, b di foto retur B2/);
  });
  it("tutup terlepas bukan barang berbeda: barang_berbeda yang hanya karena bagian terlepas menjadi belum pasti", () => {
    const i = hitungIdentitas({ identitas: [idn("barang_berbeda")], perbedaan_barang: [beda("bagian_terlepas")] })!;
    assert.equal(i.hasil, "tidak_pasti");
    assert.deepEqual(i.diabaikan, ["bagian yang terlepas"]);
    const s = hitungIdentitas({ identitas: [idn("barang_sama")], perbedaan_barang: [beda("bagian_terlepas")] })!;
    assert.equal(s.hasil, "sama");
  });
  it("cahaya, sudut foto, dan latar yang berbeda bukan barang berbeda", () => {
    for (const j of ["cahaya", "sudut_foto", "latar"] as const) {
      assert.equal(hitungIdentitas({ identitas: [idn("barang_berbeda")], perbedaan_barang: [beda(j)] })!.hasil, "tidak_pasti", j);
      assert.equal(hitungIdentitas({ identitas: [idn("barang_sama")], perbedaan_barang: [beda(j)] })!.hasil, "sama", j);
    }
  });
  it("bagian yang tidak terlihat (hilang dari foto) tidak dihitung sebagai barang berbeda", () => {
    const i = hitungIdentitas({ identitas: [idn("barang_berbeda")], perbedaan_barang: [beda("bagian_tidak_terlihat")] })!;
    assert.equal(i.hasil, "tidak_pasti");
    // Kategori tidak lengkap: bagian yang tempatnya kosong tetap mendukung, identitas belum pasti tidak mengubahnya.
    assert.equal(hitungArah("tidak-lengkap", [banding("kelengkapan", "berbeda")], i), "mendukung");
  });
  it("barang_sama tetapi ada perbedaan ciri khas = belum pasti (jawaban bertentangan sendiri); ragu = belum pasti", () => {
    assert.equal(hitungIdentitas({ identitas: [idn("barang_sama")], perbedaan_barang: [beda("bentuk")] })!.hasil, "tidak_pasti");
    assert.equal(hitungIdentitas({ identitas: [idn("belum_pasti")], perbedaan_barang: [] })!.hasil, "tidak_pasti");
  });
  it("dua foto retur: satu sama, satu berbeda = belum pasti; satu sama dan satu ragu = sama", () => {
    const dua = (a: Identitas["status"], b: Identitas["status"], p: Beda[]) =>
      hitungIdentitas({ identitas: [idn(a, "B2"), idn(b, "B3")], perbedaan_barang: p })!.hasil;
    assert.equal(dua("barang_sama", "barang_berbeda", [beda("warna", "B3")]), "tidak_pasti");
    assert.equal(dua("barang_sama", "belum_pasti", []), "sama");
    assert.equal(dua("barang_berbeda", "belum_pasti", [beda("motif", "B2")]), "berbeda");
  });
  it("pengamatan lama tanpa penilaian identitas: NULL, aturan arah lama tetap berlaku", () => {
    assert.equal(hitungIdentitas({}), null);
    assert.equal(hitungIdentitas({ identitas: [] }), null);
    assert.equal(hitungArah("berbeda-dipakai", [banding("kondisi", "sama")], null), "bertentangan");
    assert.equal(hitungArah("berbeda-dipakai", [banding("kondisi", "berbeda")]), "mendukung");
  });
});

describe("7E 2: arah dihitung kode dari identitas barang", () => {
  const sama = { hasil: "sama" as const };
  const berbeda = { hasil: "berbeda" as const };
  const ragu = { hasil: "tidak_pasti" as const };
  it("berbeda atau sudah dipakai: barang berbeda = mendukung, walau semua kondisi sama", () => {
    assert.equal(hitungArah("berbeda-dipakai", [banding("kondisi", "sama")], berbeda), "mendukung");
    assert.equal(hitungArah("berbeda-dipakai", [], berbeda), "mendukung");
  });
  it("berbeda atau sudah dipakai: barang sama tanpa perbedaan kondisi = bertentangan; dengan perbedaan kondisi = aturan lama", () => {
    assert.equal(hitungArah("berbeda-dipakai", [banding("kondisi", "sama")], sama), "bertentangan");
    assert.equal(hitungArah("berbeda-dipakai", [banding("kondisi", "sama"), banding("kondisi", "berbeda")], sama), "mendukung");
    assert.equal(hitungArah("berbeda-dipakai", [banding("kondisi", "tidak_pasti")], sama), "belum_pasti");
    assert.equal(hitungArah("berbeda-dipakai", [], sama), "belum_pasti");
  });
  it("berbeda atau sudah dipakai: identitas belum pasti = belum pasti, juga bila ada kondisi berbeda", () => {
    assert.equal(hitungArah("berbeda-dipakai", [banding("kondisi", "berbeda")], ragu), "belum_pasti");
    assert.equal(hitungArah("berbeda-dipakai", [banding("kondisi", "sama")], ragu), "belum_pasti");
  });
  it("tidak lengkap: barang jelas berbeda = belum pasti, dan seller disarankan memeriksa kategori", () => {
    assert.equal(hitungArah("tidak-lengkap", [banding("kelengkapan", "berbeda")], berbeda), "belum_pasti");
    assert.equal(hitungArah("tidak-lengkap", [banding("kelengkapan", "sama")], berbeda), "belum_pasti");
    assert.equal(kalimatIdentitas("tidak-lengkap", berbeda), SARAN_CEK_KATEGORI);
    assert.equal(kalimatIdentitas("tidak-lengkap", sama), null);
    assert.equal(kalimatIdentitas("berbeda-dipakai", berbeda), null);
    assert.match(SARAN_CEK_KATEGORI, /Barang retur berbeda atau sudah dipakai/);
  });
  it("tidak lengkap: barang sama atau belum pasti mengikuti aturan lama; jumlah salah tidak terpengaruh", () => {
    assert.equal(hitungArah("tidak-lengkap", [banding("kelengkapan", "berbeda")], sama), "mendukung");
    assert.equal(hitungArah("tidak-lengkap", [banding("kelengkapan", "sama")], ragu), "bertentangan");
    const jumlah: PerbandinganFoto = { ...banding("jumlah", "sama"), bukti_retur: null, selisih_pesanan: 0 };
    assert.equal(hitungArah("jumlah-dana-salah", [jumlah], berbeda), "mendukung");
  });
  it("tanpa aturan khusus botol atau K08 di kode pembaca foto dan arah", () => {
    for (const f of ["src/lib/agen/periksa-foto.ts", "src/lib/agen/arah.ts"]) {
      assert.doesNotMatch(baca(f), /botol|K08|K0\d/i, f);
    }
  });
});

describe("7E 2: pembaca foto menilai identitas secara terpisah", () => {
  it("instruksi: tiga status, ciri di kedua foto, dan beda cahaya/sudut/latar/bagian terlepas bukan alasan", () => {
    assert.match(INSTRUKSI_PEMBACA_FOTO, /barang_sama/);
    assert.match(INSTRUKSI_PEMBACA_FOTO, /barang_berbeda/);
    assert.match(INSTRUKSI_PEMBACA_FOTO, /belum_pasti/);
    assert.match(INSTRUKSI_PEMBACA_FOTO, /Beda cahaya, sudut foto, jarak, latar, bagian yang terlepas.*BUKAN alasan/);
    assert.match(INSTRUKSI_PEMBACA_FOTO, /Kalau ragu, pilih belum_pasti/);
  });
  it("validasi: satu baris identitas per foto retur; hasil identitas ikut dihitung", () => {
    const ok = validasiHasilFoto({ teks: JSON.stringify(pengamatan()) }, { kategori: "tidak-lengkap", foto: FOTO });
    assert.ok(ok.ok, JSON.stringify(ok));
    assert.equal(ok.ok && ok.data.identitas?.hasil, "sama");
    const kurang = validasiHasilFoto({ teks: JSON.stringify(pengamatan({ identitas: [] })) }, { kategori: "tidak-lengkap", foto: FOTO });
    assert.ok(!kurang.ok && kurang.kode.some((k) => k.kode === "identitas_tidak_sekali"));
    const ganda = validasiHasilFoto(
      { teks: JSON.stringify(pengamatan({ identitas: [idn("barang_sama"), idn("barang_sama")] })) },
      { kategori: "tidak-lengkap", foto: FOTO },
    );
    assert.ok(!ganda.ok && ganda.kode.some((k) => k.kode === "identitas_tidak_sekali"));
  });
  it("validasi: identitas tanpa foto retur diabaikan (7H, skema kecil); perbedaan tanpa baris identitas dan nomor bukti salah ditolak", () => {
    const tanpaRetur = validasiHasilFoto(
      { teks: JSON.stringify({ ...pengamatan(), foto: [pengamatan().foto[0]], pencarian: [], kondisi: [], jumlah: [] }) },
      { kategori: "tidak-lengkap", foto: [FOTO[0]] },
    );
    assert.ok(tanpaRetur.ok && tanpaRetur.data.pengamatan.identitas.length === 0 && tanpaRetur.data.identitas === null);
    const lepas = validasiHasilFoto({ teks: JSON.stringify(pengamatan({ perbedaan: [beda("warna", "B3")] })) }, { kategori: "tidak-lengkap", foto: FOTO });
    assert.ok(!lepas.ok && lepas.kode.some((k) => k.kode === "perbedaan_tanpa_identitas"));
    const terbalik = validasiHasilFoto(
      { teks: JSON.stringify(pengamatan({ identitas: [{ ...idn("barang_sama"), bukti_awal: "B2" }] })) },
      { kategori: "tidak-lengkap", foto: FOTO },
    );
    assert.ok(!terbalik.ok && terbalik.kode.some((k) => k.kode === "bukan_foto_awal"));
  });
  it("tutup terlepas di foto retur (K04): bagian dibaca ada, identitas barang sama, arah bertentangan", () => {
    const v = validasiHasilFoto(
      { teks: JSON.stringify(pengamatan({ identitas: [idn("barang_sama")], perbedaan: [beda("bagian_terlepas")] })) },
      { kategori: "tidak-lengkap", foto: FOTO },
    );
    assert.ok(v.ok);
    assert.ok(v.ok && v.data.perbandingan.filter((p) => p.jenis === "kelengkapan").every((p) => p.hasil === "sama"));
    assert.equal(v.ok && hitungArah("tidak-lengkap", v.data.perbandingan, v.data.identitas), "bertentangan");
  });
  it("Pembela dan Penguji menerima identitas barang sebagai data", () => {
    const m: MasukanArgumen = {
      kategori: "tidak-lengkap",
      produk: "x",
      jumlahPesanan: 1,
      alasanPembeli: "x",
      tuntutan: "x",
      klaimSeller: null,
      chat: [],
      bukti: [{ nomor: 1, jenis: "packing", judul: "Foto packing" }],
      temuan: [],
      perbandingan: [],
      syarat: [],
      arah: "belum_pasti",
      kekuatanKoordinator: "Perlu bukti",
      identitas: { hasil: "berbeda", keterangan: "Barang berbeda." },
    };
    const d = dataUntukModel(siapkanMasukan(m)) as Record<string, unknown>;
    assert.deepEqual((d.identitas_barang as { hasil: string }).hasil, "barang berbeda");
    assert.equal("identitas_barang" in (dataUntukModel(siapkanMasukan({ ...m, identitas: null })) as object), false);
  });
});

// ---------- 1. Model cadangan ----------

const minta = (model = "utama"): PermintaanModel => ({ model, contents: [], config: {} });
const jawab = (model: string): JawabanModel => ({ konten: undefined, teks: "{}", panggilanFungsi: [], pemakaian: { masuk: 0, keluar: 0, pikir: 0 }, modelDipakai: model, alasanSelesai: "STOP" });

function konteks(klien: KlienModel, o: { sisaHarian?: Record<string, number>; sisaWaktu?: () => number; jatah?: (m: string) => Promise<void> } = {}) {
  const pesan: string[] = [];
  const jatah: string[] = [];
  const ktx: KonteksPanggil = {
    port: {
      klien,
      konfigurasi: konfigurasiDariEnv({}),
      async jatah(m) {
        jatah.push(m);
        await o.jatah?.(m);
      },
      async tidur() {},
      sekarang: () => 0,
      acak: () => 0,
      ...(o.sisaHarian ? { sisaHarian: async (m: string) => o.sisaHarian![m] ?? 99 } : {}),
    },
    anggaran: buatAnggaran(6, 2, 2),
    sinyal: new AbortController().signal,
    sisaWaktu: o.sisaWaktu ?? (() => 200_000),
    async catatPanggilan() {},
    async pesanLangkah(t) {
      pesan.push(t);
    },
  };
  return { ktx, pesan, jatah };
}

describe("7E 1: model foto cadangan gemini-3.6-flash aktif", () => {
  it("hanya gemini-3.6-flash yang disetujui; aktif bila GEMINI_MODEL_FOTO_CADANGAN berisi nama itu", () => {
    assert.deepEqual([...MODEL_FOTO_CADANGAN_DISETUJUI], ["gemini-3.6-flash"]);
    assert.equal(konfigurasiDariEnv({ GEMINI_MODEL_FOTO_CADANGAN: "gemini-3.6-flash" }).modelFotoCadangan, "gemini-3.6-flash");
    assert.equal(konfigurasiDariEnv({ GEMINI_MODEL_FOTO_CADANGAN: "" }).modelFotoCadangan, null);
  });
  it("kuota model utama sudah habis menurut catatan: cadangan langsung dipakai, model utama tidak dicoba", async () => {
    const diminta: string[] = [];
    const klien: KlienModel = { async kirim(p) { diminta.push(p.model); return jawab(p.model); } };
    const { ktx, pesan, jatah } = konteks(klien, { sisaHarian: { utama: 0, cadangan: 18 } });
    const j = await panggilModel(ktx, "foto", minta(), { modelCadangan: "cadangan" });
    assert.deepEqual(diminta, ["cadangan"]);
    assert.deepEqual(jatah, ["cadangan"]);
    assert.equal(j.alasanCadangan, "kuota_habis");
    assert.deepEqual(pesan, [PESAN_PINDAH_CADANGAN_KUOTA]);
  });
  it("kuota model utama masih ada: model utama dipakai, cadangan tidak diminta", async () => {
    const diminta: string[] = [];
    const klien: KlienModel = { async kirim(p) { diminta.push(p.model); return jawab(p.model); } };
    const { ktx } = konteks(klien, { sisaHarian: { utama: 3 } });
    const j = await panggilModel(ktx, "foto", minta(), { modelCadangan: "cadangan" });
    assert.deepEqual(diminta, ["utama"]);
    assert.equal(j.alasanCadangan, null);
  });
  it("model utama sibuk (503): cadangan dipakai sekali dengan alasan sibuk", async () => {
    const diminta: string[] = [];
    const klien: KlienModel = {
      async kirim(p) {
        diminta.push(p.model);
        if (p.model === "utama") throw new GalatModel(503, "api", "x");
        return jawab(p.model);
      },
    };
    const { ktx, pesan } = konteks(klien);
    const j = await panggilModel(ktx, "foto", minta(), { modelCadangan: "cadangan" });
    assert.deepEqual(diminta, ["utama", "cadangan"]);
    assert.equal(j.alasanCadangan, "sibuk");
    assert.ok(pesan.includes(PESAN_PINDAH_CADANGAN));
  });
  it("kuota habis saat mengambil jatah (catatan berubah di tengah jalan): pindah ke cadangan tanpa memanggil model utama", async () => {
    const diminta: string[] = [];
    const klien: KlienModel = { async kirim(p) { diminta.push(p.model); return jawab(p.model); } };
    const { ktx } = konteks(klien, {
      jatah: async (m) => {
        if (m === "utama") throw new GalatAgen("kuota_habis");
      },
    });
    const j = await panggilModel(ktx, "foto", minta(), { modelCadangan: "cadangan" });
    assert.deepEqual(diminta, ["cadangan"]);
    assert.equal(j.alasanCadangan, "kuota_habis");
  });
  it("sisa waktu tidak cukup setelah model utama sibuk: cadangan tidak dipakai, berhenti dengan batas waktu", async () => {
    const diminta: string[] = [];
    let sisa = 200_000;
    const klien: KlienModel = {
      async kirim(p) {
        diminta.push(p.model);
        sisa = 2_000; // permintaan utama menghabiskan waktu
        throw new GalatModel(503, "api", "x");
      },
    };
    const { ktx } = konteks(klien, { sisaWaktu: () => sisa });
    await assert.rejects(panggilModel(ktx, "foto", minta(), { modelCadangan: "cadangan" }), (e) => e instanceof GalatAgen && e.kode === "batas_waktu");
    assert.deepEqual(diminta, ["utama"]);
  });
  it("batas waktu tetap: pekerjaan 270 detik, Koordinator 240 detik, satu permintaan paling lama 90 detik", () => {
    const c = konfigurasiDariEnv({ GEMINI_MODEL_FOTO_CADANGAN: "gemini-3.6-flash" });
    assert.equal(c.batasWaktuPekerjaanMs, 270_000);
    assert.equal(c.batasWaktuTotalMs, 240_000);
    assert.equal(c.batasWaktuPermintaanMs, 90_000);
    // Batas waktu permintaan dipotong ke sisa waktu, juga untuk permintaan ke cadangan.
    assert.match(baca("src/lib/agen/pemanggil.ts"), /batasPermintaanMs\(cfg, ktx\.sisaWaktu\(\), batasCadangan\)/);
  });
  it("kuota harian diperiksa sebelum menunggu giliran per menit", () => {
    const s = baca("src/lib/server/kuota-ai.ts");
    assert.ok(s.indexOf("(await sisaHarian(opsi.model)) < 1") < s.indexOf("await ambilGiliranMenit(opsi.model)"));
    assert.match(baca("src/lib/server/pemeriksaan-ai.ts"), /sisaHarian: \(model: string\) => sisaHarian\(model\)/);
  });
  it("model cadangan dikenali di hasil (juga dengan awalan tiruan), model utama tidak", () => {
    assert.equal(adalahModelCadangan("gemini-3.6-flash", {}), true);
    assert.equal(adalahModelCadangan("tiruan-gemini-3.6-flash", {}), true);
    assert.equal(adalahModelCadangan("gemini-4-hydrogen", {}), false);
    assert.equal(adalahModelCadangan(null, {}), false);
    assert.equal(adalahModelCadangan("gemini-3.6-flash", { GEMINI_MODEL_FOTO: "gemini-3.6-flash" }), false);
  });
});

// ---------- 1. Koordinator: cadangan hanya untuk sibuk/kuota, tidak untuk jawaban yang ditolak ----------

function dataKasus(ubah: Partial<DataKasusAgen> = {}): DataKasusAgen {
  return {
    kategori: "tidak-lengkap",
    produk: "Barang",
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
      if (boleh.includes("periksa_foto")) return jawabFungsi(p.model, [{ name: "periksa_foto", args: { fokus: ["kelengkapan"] } }]);
      return jawabFungsi(p.model, [{ name: "nilai_syarat", args: nilaiTiruan("tidak-lengkap") }]);
    },
  };
}
function port(klien: KlienModel, o: { sisaHarian?: Record<string, number> } = {}) {
  const langkah: { id: string; alat: string; status: string; hasil?: string }[] = [];
  const p: PortAgen = {
    klien,
    konfigurasi: { ...konfigurasiDariEnv({ GEMINI_MODEL_AGEN: "agen", GEMINI_MODEL_FOTO: "utama" }), modelFotoCadangan: "cadangan" },
    catat: {
      async rencana() {},
      async mulai(alat) {
        const id = `L${langkah.length + 1}`;
        langkah.push({ id, alat, status: "berjalan" });
        return id;
      },
      async pesan() {},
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
    sekarang: () => Date.now(),
    acak: () => 0,
    ...(o.sisaHarian ? { sisaHarian: async (m: string) => o.sisaHarian![m] ?? 99 } : {}),
  };
  return { port: p, langkah };
}
const fotoSah = () => JSON.stringify(pengamatan());

describe("7E 1: Koordinator memakai cadangan hanya bila model utama sibuk atau kuotanya habis", () => {
  it("jawaban model utama yang ditolak (dua kali) tidak dialihkan ke cadangan", async () => {
    const diminta: string[] = [];
    const { port: p } = port(klienKoordinator(() => "bukan json", diminta));
    await assert.rejects(jalankanKoordinator(dataKasus(), p), (e) => e instanceof GalatAgen && e.kode === "keluaran_tidak_sah");
    assert.ok(!diminta.includes("cadangan"), diminta.join(","));
    assert.equal(diminta.filter((m) => m === "utama").length, 2);
  });
  it("kuota utama habis: foto dibaca cadangan, model utama tidak dipanggil, alasan tercatat di langkah", async () => {
    const diminta: string[] = [];
    const { port: p, langkah } = port(klienKoordinator(fotoSah, diminta), { sisaHarian: { utama: 0 } });
    const h = await jalankanKoordinator(dataKasus(), p);
    assert.equal(h.modelFoto, "cadangan");
    assert.ok(!diminta.includes("utama"));
    const foto = langkah.find((l) => l.alat === "periksa_foto")!;
    assert.match(foto.hasil!, new RegExp(`dibaca dengan cadangan \\(${KETERANGAN_CADANGAN.kuota_habis}\\)`));
  });
  it("utama sibuk: foto dibaca cadangan, perbaikan format memakai cadangan yang menjawab (bukan model utama lagi)", async () => {
    const diminta: string[] = [];
    let keCadangan = 0;
    const foto = (q: PermintaanModel) => {
      if (q.model === "utama") throw new GalatModel(503, "api", "x");
      return keCadangan++ === 0 ? "bukan json" : fotoSah();
    };
    const { port: p, langkah } = port(klienKoordinator(foto, diminta));
    const h = await jalankanKoordinator(dataKasus(), p);
    assert.equal(h.modelFoto, "cadangan");
    assert.deepEqual(diminta.filter((m) => m !== "agen"), ["utama", "cadangan", "cadangan"]);
    assert.match(langkah.find((l) => l.alat === "periksa_foto")!.hasil!, /model cadangan, karena model foto utama sedang sibuk/);
  });
  it("barang berbeda pada kategori tidak lengkap: alasan menyarankan memeriksa kategori", async () => {
    const diminta: string[] = [];
    const isi = pengamatan({ identitas: [idn("barang_berbeda")], perbedaan: [beda("warna")], tutup: "tempatnya_terlihat_kosong" });
    const { port: p } = port(klienKoordinator(() => JSON.stringify(isi), diminta));
    const h = await jalankanKoordinator(dataKasus(), p);
    assert.equal(h.arah, "belum_pasti");
    assert.ok(h.alasan.includes(SARAN_CEK_KATEGORI));
  });
});

// ---------- Klien tiruan, tampilan, dan privasi ----------

describe("7E: klien tiruan, tampilan, dan halaman privasi", () => {
  const data = { kategori: "berbeda-dipakai" as const, produk: "x", jumlah: 1, bukti: [{ nomor: 1, jenis: "packing" as const, bisaDibaca: true }, { nomor: 2, jenis: "barang_retur" as const, bisaDibaca: true }] };
  it("pengamatan tiruan lolos validasi dan memuat identitas (sama dengan beda cahaya diabaikan, atau berbeda karena warna)", () => {
    for (const [o, harap] of [[{}, "sama"], [{ identitas: "berbeda" as const }, "berbeda"]] as const) {
      const v = validasiHasilFoto({ teks: JSON.stringify(pengamatanTiruan(data, o)) }, { kategori: data.kategori, foto: data.bukti });
      assert.ok(v.ok, JSON.stringify(v));
      assert.equal(v.ok && v.data.identitas?.hasil, harap);
    }
  });
  it("skenario tiruan cadangan: permintaan foto pertama sibuk, berikutnya dijawab", async () => {
    const k = buatKlienTiruan(data, { jedaMs: 0, produk: "x [tiruan:cadangan]" });
    const foto: PermintaanModel = { model: "utama", contents: [], config: { responseJsonSchema: {} } };
    await assert.rejects(k.kirim(foto), (e) => e instanceof GalatModel && e.status === 503);
    const j = await k.kirim({ ...foto, model: "gemini-3.6-flash" });
    assert.equal(j.modelDipakai, "tiruan-gemini-3.6-flash");
  });
  it("Ruang sidang menampilkan identitas barang dengan bahasa biasa, saran kategori, dan keterangan model cadangan", () => {
    const s = baca("src/components/ruang-sidang/pemeriksaan-ai.tsx");
    assert.match(s, /data-identitas=\{p\.identitas\.hasil\}/);
    assert.match(s, /LABEL_IDENTITAS\[p\.identitas\.hasil\]/);
    assert.match(s, /SARAN_CEK_KATEGORI/);
    assert.match(s, /data-model-cadangan/);
    assert.match(s, /\(model cadangan\)/);
    assert.match(baca("src/lib/server/kasus-repo.ts"), /identitas: ai \? identitasDari\(p\.pengamatanFoto\) : null/);
  });
  it("halaman privasi menyebut model Gemini cadangan; pesan kuota habis tetap benar (cadangan ikut dihitung)", () => {
    assert.match(baca("src/app/privasi/page.tsx"), /model Gemini cadangan/);
    assert.match(baca("src/lib/server/pemeriksaan-ai.ts"), /cfg\.modelFotoCadangan \? await sisaHarian\(cfg\.modelFotoCadangan\) : 0/);
  });
});
