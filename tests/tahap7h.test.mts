/**
 * Tahap 7H (perbaikan setelah uji ulang K04 dan K10):
 * 1. Tanpa foto barang retur atau tanpa foto packing: permintaan dan skema kecil (hanya bacaan per foto), arah dihitung
 *    "belum pasti" dengan alasan yang jelas, dan pemberitahuan sebelum Periksa bukti.
 * 2. Nomor bukti yang tidak ada: enum di skema, rujukan tidak sah di isian yang tidak menentukan arah dibersihkan dan dicatat,
 *    di isian yang menentukan arah tetap ditolak, dan kode galat menyimpan nama isian serta nomornya.
 * 3. Daftar bagian: isi_packing disusun dari foto packing lebih dulu tanpa klaim; barang utama dan bagian terpisah yang
 *    tertinggal ditambahkan kode sebagai belum pasti; bagian yang tidak terlihat tetapi tidak disebut klaim diberitahukan.
 * Semua tiruan, tanpa jaringan dan tanpa database.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import type { FunctionCall } from "@google/genai";
import { hitungArah, kalimatKlaim, kalimatTertinggal } from "../src/lib/agen/arah";
import { skemaJsonPembela, skemaJsonPenguji, validasiPembela, validasiPenguji, type MasukanArgumen } from "../src/lib/agen/argumen";
import type { JawabanModel, KlienModel, PermintaanModel } from "../src/lib/agen/klien-model";
import { buatKlienTiruan, nilaiTiruan, pengamatanTiruan } from "../src/lib/agen/klien-tiruan";
import { konfigurasiDariEnv } from "../src/lib/agen/konfigurasi";
import { deklarasiAlat, jalankanKoordinator, type DataKasusAgen, type PortAgen } from "../src/lib/agen/koordinator";
import {
  INSTRUKSI_BACA_FOTO_SAJA,
  INSTRUKSI_PEMBACA_FOTO,
  jenisBacaan,
  KODE_RUJUKAN_DIBERSIHKAN,
  NAMA_BARANG_UTAMA,
  nomorDikirim,
  skemaJsonBacaFoto,
  skemaJsonPengamatanFoto,
  susunPermintaanFoto,
  validasiHasilFoto,
  type PerbandinganFoto,
} from "../src/lib/agen/periksa-foto";
import { ringkasGalat } from "../src/lib/agen/rapikan-jawaban";
import { fotoPembandingKurang, kalimatTanpaPembanding, modeBaca } from "../src/lib/foto-dibaca";
import { teksFotoPembandingKurang } from "../src/lib/pesan-ai";
import type { JenisFoto, KategoriRetur } from "../src/lib/types";
import {
  ANGGARAN_UJI_ULANG_KEDUA,
  BERKAS_BEKU_ULANG_KEDUA,
  FOLDER_HASIL_ULANG_KEDUA,
  hashBekuAkhir,
  JUDUL_UJI_ULANG_KEDUA,
  KASUS_UJI_ULANG_KEDUA,
  VARIAN_ULANG,
  VARIAN_ULANG_KEDUA,
} from "../scripts/uji-kasus/beku";

const baca = (p: string) => readFileSync(p, "utf8");
const F = (nomor: number, jenis: JenisFoto) => ({ nomor, jenis });
const PACKING_RETUR = [F(1, "packing"), F(2, "barang_retur"), F(3, "label_resi")];
const TANPA_RETUR = [F(1, "packing"), F(2, "label_resi")];
const TANPA_PACKING = [F(1, "barang_retur"), F(2, "label_resi")];
const dgnData = (foto: { nomor: number; jenis: JenisFoto }[]) => foto.map((f) => ({ ...f, tipeKonten: "image/jpeg" as const, data: "AAAA" }));
const properti = (q: PermintaanModel) => Object.keys((q.config.responseJsonSchema as { properties: object }).properties).sort();

// ---------- 1. Tanpa foto pembanding ----------

describe("1a. Permintaan dan skema kecil tanpa foto pembanding", () => {
  it("mode baca dari jenis foto: label resi tidak menggantikan foto packing", () => {
    assert.equal(modeBaca(["packing", "barang_retur"]), "banding");
    assert.equal(modeBaca(["packing", "label_resi"]), "tanpa_retur");
    assert.equal(modeBaca(["label_resi", "barang_retur"]), "tanpa_packing");
    assert.equal(modeBaca(["klaim_pembeli"]), "tanpa_keduanya");
    assert.equal(jenisBacaan("tidak-lengkap", ["packing", "barang_retur"]), "lengkap");
    assert.equal(jenisBacaan("tidak-lengkap", ["packing"]), "bacaan");
    assert.equal(jenisBacaan("jumlah-dana-salah", ["packing"]), "bacaan_jumlah");
    assert.equal(jenisBacaan("jumlah-dana-salah", ["barang_retur"]), "bacaan");
  });
  it("kasus tanpa foto retur: instruksi kecil dan skema hanya bacaan per foto, tanpa klaim", () => {
    const q = susunPermintaanFoto({ model: "m", kategori: "tidak-lengkap", fokus: ["x"], foto: dgnData(TANPA_RETUR), klaimSeller: "tutup tidak ada" });
    assert.equal(q.config.systemInstruction, INSTRUKSI_BACA_FOTO_SAJA);
    assert.deepEqual(properti(q), ["foto", "foto_tambahan"]);
    const teks = String(q.contents[0].parts![0].text);
    assert.match(teks, /Tidak ada foto barang retur, jadi foto tidak dibandingkan\./);
    assert.ok(!/Klaim seller/.test(teks));
    // "kondisi" boleh muncul lewat catatan bidang penutup privasi; yang tidak boleh diminta adalah isian perbandingan.
    for (const kata of ["pencarian", "identitas", "bagian_awal", "isi_packing", "disebut_klaim"]) assert.ok(!INSTRUKSI_BACA_FOTO_SAJA.includes(kata), kata);
  });
  it("kasus tanpa foto packing: skema kecil yang sama", () => {
    const q = susunPermintaanFoto({ model: "m", kategori: "berbeda-dipakai", fokus: ["x"], foto: dgnData(TANPA_PACKING) });
    assert.deepEqual(properti(q), ["foto", "foto_tambahan"]);
    assert.match(String(q.contents[0].parts![0].text), /Tidak ada foto packing, jadi foto tidak dibandingkan\./);
  });
  it("jumlah atau dana salah tanpa foto retur: bacaan dan jumlah di foto packing (kategori ini tidak butuh foto retur)", () => {
    const q = susunPermintaanFoto({ model: "m", kategori: "jumlah-dana-salah", fokus: ["x"], foto: dgnData(TANPA_RETUR) });
    assert.deepEqual(properti(q), ["foto", "foto_tambahan", "jumlah_packing"]);
  });
  it("dengan foto packing dan foto retur: permintaan lengkap seperti biasa", () => {
    const q = susunPermintaanFoto({ model: "m", kategori: "tidak-lengkap", fokus: ["x"], foto: dgnData(PACKING_RETUR) });
    assert.equal(q.config.systemInstruction, INSTRUKSI_PEMBACA_FOTO);
    assert.ok(properti(q).includes("pencarian") && properti(q).includes("isi_packing"));
  });
});

// Koordinator dengan klien tiruan aplikasi (tanpa jaringan).
function dataKasus(kategori: KategoriRetur, foto: { nomor: number; jenis: JenisFoto }[], klaim: string | null = null): DataKasusAgen {
  return {
    kategori,
    produk: "Barang",
    varian: null,
    jumlah: 2,
    harga: null,
    alasanPembeli: "Kurang cocok",
    tuntutan: "Pengembalian dana",
    klaimSeller: klaim,
    chat: [],
    bukti: foto.map((f) => ({ ...f, judul: f.jenis, bisaDibaca: true })),
  };
}
function port(klien: KlienModel, data: DataKasusAgen) {
  const langkah: { id: string; alat: string; status: string; hasil?: string }[] = [];
  const permintaan: PermintaanModel[] = [];
  const p: PortAgen = {
    klien: { kirim: (q, s) => (permintaan.push(q), klien.kirim(q, s)) },
    konfigurasi: konfigurasiDariEnv({ GEMINI_MODEL_AGEN: "agen", GEMINI_MODEL_FOTO: "utama" }),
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
      return nomor.map((n) => ({ nomor: n, jenis: data.bukti.find((b) => b.nomor === n)!.jenis, tipeKonten: "image/jpeg", data: "AAAA" }));
    },
    async jatah() {},
    async tidur() {},
    sekarang: () => 0,
    acak: () => 0,
  };
  return { port: p, langkah, permintaan };
}
const tiruan = (d: DataKasusAgen) => buatKlienTiruan({ kategori: d.kategori, produk: d.produk, jumlah: d.jumlah, bukti: d.bukti }, { jedaMs: 0 });

describe("1b. Arah belum pasti dengan alasan yang jelas; pemeriksaan tetap selesai", () => {
  it("kasus tanpa foto retur: arah belum pasti, alasan menyebut foto barang retur, satu panggilan foto", async () => {
    const d = dataKasus("tidak-lengkap", TANPA_RETUR, "Tutup tidak ada");
    const t = port(tiruan(d), d);
    const h = await jalankanKoordinator(d, t.port);
    assert.equal(h.arah, "belum_pasti");
    assert.equal(h.kekuatan, "Perlu bukti");
    assert.match(h.alasan, /Belum ada foto barang retur untuk dibandingkan dengan foto packing, jadi arah temuan dihitung belum pasti/);
    assert.deepEqual(h.perbandingan, []);
    assert.equal(t.permintaan.filter((q) => q.config.responseJsonSchema).length, 1);
    assert.match(t.langkah.find((l) => l.alat === "periksa_foto")!.hasil!, /hanya dibaca satu per satu tanpa perbandingan/);
  });
  it("kasus tanpa foto packing: arah belum pasti, alasan menyebut foto packing", async () => {
    const d = dataKasus("berbeda-dipakai", TANPA_PACKING);
    const t = port(tiruan(d), d);
    const h = await jalankanKoordinator(d, t.port);
    assert.equal(h.arah, "belum_pasti");
    assert.match(h.alasan, /Belum ada foto packing sebagai pembanding foto barang retur/);
  });
  it("tanpa keduanya: alasan menyebut kedua foto", () => {
    assert.match(kalimatTanpaPembanding("tidak-lengkap", ["klaim_pembeli"])!, /Belum ada foto packing dan foto barang retur/);
  });
  it("jumlah atau dana salah tanpa foto retur: arah tetap dihitung dari jumlah di foto packing", async () => {
    const d = dataKasus("jumlah-dana-salah", TANPA_RETUR);
    const t = port(tiruan(d), d);
    const h = await jalankanKoordinator(d, t.port);
    assert.equal(h.arah, "mendukung");
    assert.ok(!/Belum ada foto/.test(h.alasan));
    assert.equal(h.pengamatan.jumlah[0].bukti_retur, "-");
  });
  it("Pembela dan Penguji menerima pemeriksaan tanpa perbandingan dan tetap menghasilkan saran", async () => {
    const m: MasukanArgumen = {
      kategori: "tidak-lengkap",
      produk: "x",
      jumlahPesanan: 1,
      alasanPembeli: "x",
      tuntutan: "x",
      klaimSeller: null,
      chat: [],
      bukti: TANPA_RETUR.map((f) => ({ ...f, judul: f.jenis })),
      temuan: TANPA_RETUR.map((f) => ({ nomor: f.nomor, kualitas: "jelas" as const, terlihat: "x", tidakPasti: "x" })),
      perbandingan: [],
      syarat: [],
      arah: "belum_pasti",
      kekuatanKoordinator: "Perlu bukti",
      identitas: null,
    };
    const pembela = validasiPembela({ ada_argumen: false, argumen: [], catatan: "Belum ada foto retur." }, m);
    assert.ok(pembela.ok);
    const penguji = validasiPenguji({ bantahan: [], risiko: "Belum ada foto barang retur, jadi banding berisiko." }, m, pembela.data);
    assert.ok(penguji.ok);
  });
});

describe("1c. Pemberitahuan sebelum Periksa bukti", () => {
  it("foto retur belum ada (kategori yang membutuhkannya): kemungkinan Belum pasti dan memakai satu jatah", () => {
    const t = teksFotoPembandingKurang(fotoPembandingKurang("tidak-lengkap", ["packing"]), "tidak-lengkap", 2)!;
    assert.match(t, /^Foto barang retur belum ada\./);
    assert.match(t, /kemungkinan Belum pasti/);
    assert.match(t, /tetap memakai satu dari 2 jatah pemeriksaan hari ini/);
    assert.match(t, /Anda tetap boleh melanjutkan/);
  });
  it("kategori jumlah atau dana salah tidak diberi tahu soal foto retur", () => {
    assert.equal(teksFotoPembandingKurang(fotoPembandingKurang("jumlah-dana-salah", ["packing"]), "jumlah-dana-salah", 2), null);
    assert.match(teksFotoPembandingKurang(fotoPembandingKurang("jumlah-dana-salah", ["barang_retur"]), "jumlah-dana-salah", 2)!, /jumlah barang saat dikemas/);
  });
  it("foto packing belum ada, atau keduanya belum ada", () => {
    assert.match(teksFotoPembandingKurang(fotoPembandingKurang("berbeda-dipakai", ["barang_retur"]), "berbeda-dipakai", 2)!, /^Foto packing belum ada\./);
    assert.match(teksFotoPembandingKurang(fotoPembandingKurang("tidak-lengkap", ["label_resi"]), "tidak-lengkap", 2)!, /^Foto packing dan foto barang retur belum ada\./);
    assert.equal(teksFotoPembandingKurang(fotoPembandingKurang("tidak-lengkap", ["packing", "barang_retur"]), "tidak-lengkap", 2), null);
  });
  it("Ruang sidang menampilkan pemberitahuan dan tombol tetap bisa dipakai", () => {
    const s = baca("src/components/ruang-sidang/pemeriksaan-ai.tsx");
    assert.match(s, /data-foto-pembanding-kurang/);
    assert.match(s, /const bisa = jumlahFoto > 0 && setuju && !sedang;/);
  });
});

// ---------- 2. Nomor bukti ----------

const NOMOR = nomorDikirim(PACKING_RETUR);
type Skema = { properties: Record<string, { items: { properties: Record<string, { enum?: string[] }> } }> };
const enumDi = (s: unknown, daftar: string, isian: string) => (s as Skema).properties[daftar].items.properties[isian].enum;

describe("2a. Nomor bukti dibatasi di skema, skema tetap sederhana", () => {
  it("pembaca foto lengkap: enum per peran", () => {
    const s = skemaJsonPengamatanFoto(NOMOR);
    assert.deepEqual(enumDi(s, "foto", "bukti"), ["B1", "B2", "B3"]);
    assert.deepEqual(enumDi(s, "isi_packing", "bukti"), ["B1"]);
    assert.deepEqual(enumDi(s, "bagian_awal", "bukti_awal"), ["B1", "B3"]);
    for (const [d, i] of [["pencarian", "bukti_retur"], ["kondisi", "bukti_retur"], ["identitas", "bukti_retur"], ["perbedaan_barang", "bukti_retur"], ["jumlah", "bukti_retur"]]) {
      assert.deepEqual(enumDi(s, d, i), ["B2"], `${d}.${i}`);
    }
  });
  it("skema kecil dan tanpa nomor (untuk dokumen beku): enum hanya bila nomor diberikan", () => {
    const s = skemaJsonBacaFoto("bacaan_jumlah", nomorDikirim(TANPA_RETUR));
    assert.deepEqual(enumDi(s, "foto", "bukti"), ["B1", "B2"]);
    assert.deepEqual(enumDi(s, "jumlah_packing", "bukti_awal"), ["B1"]);
    assert.equal(enumDi(skemaJsonPengamatanFoto(), "foto", "bukti"), undefined);
  });
  it("skema tidak menjadi rumit: tanpa batas panjang, jumlah, atau pola; enum paling banyak 6 nomor", () => {
    const teks = JSON.stringify(skemaJsonPengamatanFoto(NOMOR));
    for (const kunci of ["minItems", "maxItems", "minLength", "maxLength", "pattern", "minimum", "maximum"]) assert.ok(!teks.includes(`"${kunci}"`), kunci);
    const semuaEnum = [...teks.matchAll(/"enum":\[([^\]]*)\]/g)].map((m) => m[1].split(",").length);
    assert.ok(semuaEnum.every((n) => n <= 11));
    // Ukuran skema tetap dekat dengan skema tanpa enum (pertambahan kecil, bukan berlipat).
    assert.ok(teks.length < JSON.stringify(skemaJsonPengamatanFoto()).length * 1.3);
  });
  it("Koordinator, Pembela, dan Penguji: enum nomor bukti kasus", () => {
    const alat = deklarasiAlat("tidak-lengkap", ["B1", "B2"]);
    const nilai = alat.find((a) => a.name === "nilai_syarat")!.parametersJsonSchema as Skema & { properties: { syarat: { items: { properties: { bukti: { items: { enum: string[] } } } } } } };
    assert.deepEqual(nilai.properties.syarat.items.properties.bukti.items.enum, ["B1", "B2"]);
    const pembela = skemaJsonPembela(["B1", "B2"]) as unknown as { properties: { argumen: { items: { properties: { bukti: { items: { enum: string[] } } } } } } };
    assert.deepEqual(pembela.properties.argumen.items.properties.bukti.items.enum, ["B1", "B2"]);
    const penguji = skemaJsonPenguji(["B1"]) as unknown as { properties: { bantahan: { items: { properties: { bukti: { items: { enum: string[] } } } } } } };
    assert.deepEqual(penguji.properties.bantahan.items.properties.bukti.items.enum, ["B1"]);
  });
});

function jawabanLengkap(o: { isiPacking?: { nama: string; jenis: "barang_utama" | "bagian_terpisah" }[]; klaim?: string[]; tidakTerlihat?: string[] } = {}) {
  const bagian = ["Badan", "Tutup", "Sedotan"];
  const isi = o.isiPacking ?? [
    { nama: "Badan", jenis: "barang_utama" as const },
    { nama: "Tutup", jenis: "bagian_terpisah" as const },
    { nama: "Sedotan", jenis: "bagian_terpisah" as const },
  ];
  return {
    foto: [
      { bukti: "B1", kualitas: "jelas", terlihat: "barang lengkap", tidak_pasti: "-" },
      { bukti: "B2", kualitas: "jelas", terlihat: "barang retur", tidak_pasti: "-" },
      { bukti: "B3", kualitas: "jelas", terlihat: "label", tidak_pasti: "-" },
    ],
    isi_packing: isi.map((i) => ({ bukti: "B1", ...i })),
    bagian_awal: bagian.map((nama) => ({ nama, bukti_awal: "B1", ciri: `${nama} di foto packing`, disebut_klaim: (o.klaim ?? []).includes(nama) })),
    pencarian: bagian.map((nama) =>
      (o.tidakTerlihat ?? []).includes(nama)
        ? { nama, bukti_retur: "B2", status: "tempatnya_terlihat_kosong", yang_tampak: "tempatnya kosong", cek_sudut: "sudah dicek" }
        : { nama, bukti_retur: "B2", status: "terlihat", yang_tampak: "ada", cek_sudut: "-" },
    ),
    jumlah: [{ barang: "Barang", bukti_awal: "B1", bukti_retur: "B2", jumlah_dapat_dihitung: true, jumlah_awal: 1, jumlah_retur: 1, keterangan: "-" }],
    kondisi: [{ bagian: "Badan", bukti_retur: "B2", status: "terlihat_sama", keterangan: "utuh" }],
    identitas: [{ bukti_awal: "B1", bukti_retur: "B2", status: "barang_sama", ciri_awal: "biru", ciri_retur: "biru" }],
    perbedaan_barang: [],
    foto_tambahan: [],
  };
}
const opsiLengkap = (klaim: string | null = null) => ({ kategori: "tidak-lengkap" as const, foto: PACKING_RETUR, klaimSeller: klaim });
const validasi = (j: unknown, klaim: string | null = null) => validasiHasilFoto({ teks: JSON.stringify(j) }, opsiLengkap(klaim));

describe("2b dan 2c. Rujukan tidak sah", () => {
  it("baris foto dengan nomor yang tidak dikirim dibersihkan dan dicatat (tidak menentukan arah)", () => {
    const j = jawabanLengkap();
    j.foto.push({ bukti: "B9", kualitas: "jelas", terlihat: "x", tidak_pasti: "x" });
    const v = validasi(j);
    assert.ok(v.ok, v.ok ? "" : JSON.stringify(v.kode));
    assert.deepEqual(v.dibersihkan, [{ kode: KODE_RUJUKAN_DIBERSIHKAN, bagian: "foto.bukti B9" }]);
    assert.deepEqual(v.data.pengamatan.foto.map((f) => f.bukti), ["B1", "B2", "B3"]);
  });
  it("bukti_awal bagian yang salah dikosongkan; nama bagian dan pencariannya tetap dipakai", () => {
    const j = jawabanLengkap();
    j.bagian_awal[1].bukti_awal = "B2";
    const v = validasi(j);
    assert.ok(v.ok);
    assert.deepEqual(v.dibersihkan, [{ kode: KODE_RUJUKAN_DIBERSIHKAN, bagian: "bagian_awal.bukti_awal B2" }]);
    const tutup = v.data.perbandingan.find((p) => p.hal === "Tutup")!;
    assert.equal(tutup.bukti_awal, null);
    assert.equal(tutup.hasil, "sama");
  });
  it("nomor yang tidak ada di isian yang menentukan arah tetap ditolak, dengan nama isian dan nomornya", () => {
    const j = jawabanLengkap();
    j.pencarian[0].bukti_retur = "B9";
    const v = validasi(j);
    assert.ok(!v.ok);
    assert.ok(v.kode.some((g) => g.kode === "bukti_tidak_ada" && g.bagian === "pencarian.bukti_retur B9"));
    const j2 = jawabanLengkap();
    j2.identitas[0].bukti_awal = "B2";
    const v2 = validasi(j2);
    assert.ok(!v2.ok && v2.kode.some((g) => g.kode === "bukan_foto_awal" && g.bagian === "identitas.bukti_awal B2"));
    const j3 = jawabanLengkap();
    j3.isi_packing[0].bukti = "B3";
    const v3 = validasi(j3);
    assert.ok(!v3.ok && v3.kode.some((g) => g.kode === "bukan_foto_packing" && g.bagian === "isi_packing.bukti B3"));
  });
  it("kode galat hanya nama isian dan nomor, tanpa isi jawaban model", () => {
    const j = jawabanLengkap();
    j.kondisi[0].bukti_retur = "B7";
    j.kondisi[0].keterangan = "TEKS MODEL YANG PANJANG DAN TIDAK BOLEH TERSIMPAN";
    const v = validasi(j);
    assert.ok(!v.ok);
    const r = ringkasGalat(v.kode);
    assert.equal(r, "bukti_tidak_ada(kondisi.bukti_retur B7)");
  });
  it("skema kecil: jumlah_packing menentukan arah (ditolak), baris foto tidak (dibersihkan)", () => {
    const j = {
      foto: [
        { bukti: "B1", kualitas: "jelas", terlihat: "dua", tidak_pasti: "-" },
        { bukti: "B2", kualitas: "jelas", terlihat: "label", tidak_pasti: "-" },
        { bukti: "B5", kualitas: "jelas", terlihat: "x", tidak_pasti: "-" },
      ],
      jumlah_packing: [{ barang: "Barang", bukti_awal: "B2", jumlah_dapat_dihitung: true, jumlah_awal: 2, keterangan: "-" }],
      foto_tambahan: [],
    };
    const v = validasiHasilFoto({ teks: JSON.stringify(j) }, { kategori: "jumlah-dana-salah", foto: TANPA_RETUR, jumlahPesanan: 2 });
    assert.ok(!v.ok && v.kode.some((g) => g.bagian === "jumlah_packing.bukti_awal B2"));
    j.jumlah_packing[0].bukti_awal = "B1";
    const v2 = validasiHasilFoto({ teks: JSON.stringify(j) }, { kategori: "jumlah-dana-salah", foto: TANPA_RETUR, jumlahPesanan: 2 });
    assert.ok(v2.ok && v2.dibersihkan.some((g) => g.bagian === "foto.bukti B5"));
  });
  it("Koordinator: nomor syarat yang tidak ada dibersihkan dan dicatat; syarat terpenuhi tanpa bukti sah tetap ditolak", async () => {
    const d = dataKasus("tidak-lengkap", PACKING_RETUR);
    const dasar = tiruan(d);
    let ke = 0;
    const klien: KlienModel = {
      async kirim(q, s) {
        const boleh = q.config.toolConfig?.functionCallingConfig?.allowedFunctionNames ?? [];
        if (boleh.includes("nilai_syarat") && !boleh.includes("ambil_pesanan")) {
          ke++;
          const n = nilaiTiruan("tidak-lengkap");
          n.syarat[0] = { ...n.syarat[0], status: "kurang", bukti: ["B9"] as never[] };
          const fc: FunctionCall[] = [{ id: "n", name: "nilai_syarat", args: n }];
          return { konten: { role: "model", parts: [{ functionCall: fc[0] }] }, teks: undefined, panggilanFungsi: fc, pemakaian: { masuk: 0, keluar: 0, pikir: 0 }, modelDipakai: q.model, alasanSelesai: "STOP" } as JawabanModel;
        }
        return dasar.kirim(q, s);
      },
    };
    const t = port(klien, d);
    const h = await jalankanKoordinator(d, t.port);
    assert.equal(ke, 1);
    assert.deepEqual(h.syarat[0].bukti, []);
    assert.match(t.langkah.find((l) => l.alat === "nilai_syarat")!.hasil!, /Rujukan bukti tidak sah dibersihkan sistem \(kode: rujukan_dibersihkan\(syarat\.bukti B9\)\)/);
  });
  it("Pembela dan Penguji: nomor yang tidak ada dibersihkan dan dicatat", () => {
    const m: MasukanArgumen = {
      kategori: "tidak-lengkap",
      produk: "x",
      jumlahPesanan: 1,
      alasanPembeli: "x",
      tuntutan: "x",
      klaimSeller: null,
      chat: [],
      bukti: PACKING_RETUR.map((f) => ({ ...f, judul: f.jenis })),
      temuan: PACKING_RETUR.map((f) => ({ nomor: f.nomor, kualitas: "jelas" as const, terlihat: "x", tidakPasti: "x" })),
      perbandingan: [],
      syarat: [],
      arah: "belum_pasti",
      kekuatanKoordinator: "Perlu bukti",
      identitas: null,
    };
    const p = validasiPembela({ ada_argumen: true, argumen: [{ isi: "Foto retur B2 memperlihatkan isi paket.", bukti: ["B2", "B9"] }], catatan: "x" }, m);
    assert.ok(p.ok, p.ok ? "" : JSON.stringify(p.kode));
    assert.deepEqual(p.data.argumen[0].bukti, [2]);
    assert.deepEqual(p.dibersihkan, [{ kode: "rujukan_dibersihkan", bagian: "P1.bukti B9" }]);
    const u = validasiPenguji(
      { bantahan: [{ kode: "P1", celah: "Sisi bawah paket tidak terlihat jelas di foto retur.", status: "lemah", alasan: "Belum cukup.", bukti: ["B2", "B8"], syarat_kurang: [] }], risiko: "x" },
      m,
      p.data,
    );
    assert.ok(u.ok, u.ok ? "" : JSON.stringify(u.kode));
    assert.deepEqual(u.data.bantahan[0].bukti, [2]);
    assert.deepEqual(u.dibersihkan, [{ kode: "rujukan_dibersihkan", bagian: "P1.bukti B8" }]);
  });
});

// ---------- 3. Daftar bagian ----------

describe("3a. Daftar bagian dari foto packing lebih dulu, tanpa klaim", () => {
  it("instruksi: isi_packing (barang utama dan bagian terpisah) disusun lebih dulu tanpa melihat klaim, lalu klaim ditandai", () => {
    const i = INSTRUKSI_PEMBACA_FOTO;
    assert.match(i, /isi_packing, LEBIH DULU dan tanpa melihat klaim seller: barang utama \(jenis barang_utama\)/);
    assert.match(i, /Daftarkan di bagian_awal SEMUA isi_packing dari langkah 1 dengan nama yang sama persis/);
    assert.match(i, /Setelah daftar lengkap, baru tandai klaim/);
    assert.ok(i.indexOf("isi_packing, LEBIH DULU") < i.indexOf("baru tandai klaim"));
    assert.match(i, /pengait, engsel, atau tombol, bukan bagian tersendiri/);
  });
  it("isi_packing wajib di skema Google, opsional untuk pengamatan lama", () => {
    const s = skemaJsonPengamatanFoto() as { required: string[] };
    assert.ok(s.required.includes("isi_packing"));
    const lama = jawabanLengkap() as Record<string, unknown>;
    delete lama.isi_packing;
    const v = validasi(lama);
    assert.ok(v.ok);
    assert.ok(!v.data.perbandingan.some((p) => p.ditambahSistem));
  });
});

describe("3b. Barang utama dan bagian terpisah yang tertinggal ditambahkan sebagai belum pasti", () => {
  it("bagian terpisah dari foto packing yang tidak ada di daftar: belum pasti, dicatat, satu jawaban saja", () => {
    const j = jawabanLengkap();
    j.bagian_awal = j.bagian_awal.filter((b) => b.nama !== "Sedotan");
    j.pencarian = j.pencarian.filter((c) => c.nama !== "Sedotan");
    const v = validasi(j);
    assert.ok(v.ok, v.ok ? "" : JSON.stringify(v.kode));
    const tambah = v.data.perbandingan.filter((p) => p.ditambahSistem);
    assert.deepEqual(tambah.map((p) => [p.hal, p.hasil, p.bukti_awal, p.bukti_retur]), [["Sedotan", "tidak_pasti", "B1", null]]);
    assert.equal(hitungArah("tidak-lengkap", v.data.perbandingan), "belum_pasti");
    assert.match(kalimatTertinggal(v.data.perbandingan)!, /ditambahkan sistem sebagai belum pasti: Sedotan/);
  });
  it("barang utama tidak ada di isi_packing: Barang utama ditambahkan pada foto packing pertama", () => {
    const j = jawabanLengkap({ isiPacking: [{ nama: "Tutup", jenis: "bagian_terpisah" }] });
    const v = validasi(j);
    assert.ok(v.ok);
    const tambah = v.data.perbandingan.filter((p) => p.ditambahSistem);
    assert.deepEqual(tambah.map((p) => [p.hal, p.bukti_awal]), [[NAMA_BARANG_UTAMA, "B1"]]);
  });
  it("barang utama di isi_packing tetapi tidak di daftar: ditambahkan dengan namanya", () => {
    const j = jawabanLengkap();
    j.bagian_awal = j.bagian_awal.filter((b) => b.nama !== "Badan");
    j.pencarian = j.pencarian.filter((c) => c.nama !== "Badan");
    j.kondisi = [];
    const v = validasi(j);
    assert.ok(v.ok, v.ok ? "" : JSON.stringify(v.kode));
    assert.deepEqual(v.data.perbandingan.filter((p) => p.ditambahSistem).map((p) => p.hal), ["Badan"]);
  });
  it("bagian yang diklaim jelas ada: tetap bertentangan walau ada bagian tertinggal (tertinggal disebut di catatan)", () => {
    const j = jawabanLengkap({ klaim: ["Tutup"] });
    j.bagian_awal = j.bagian_awal.filter((b) => b.nama !== "Sedotan");
    j.pencarian = j.pencarian.filter((c) => c.nama !== "Sedotan");
    const v = validasi(j, "Tutup tidak ada");
    assert.ok(v.ok);
    assert.equal(hitungArah("tidak-lengkap", v.data.perbandingan), "bertentangan");
    assert.match(kalimatKlaim("tidak-lengkap", v.data.perbandingan, "bertentangan")!, /Bagian lain yang belum pasti di foto retur: Sedotan/);
  });
  it("Koordinator menulis bagian tertinggal di alasan dan langkah", async () => {
    const d = dataKasus("tidak-lengkap", PACKING_RETUR);
    const dasar = tiruan(d);
    const klien: KlienModel = {
      async kirim(q, s) {
        if (!q.config.responseJsonSchema) return dasar.kirim(q, s);
        const j = pengamatanTiruan({ kategori: d.kategori, produk: d.produk, jumlah: d.jumlah, bukti: d.bukti }) as { isi_packing: { bukti: string; nama: string; jenis: string }[] };
        j.isi_packing.push({ bukti: "B1", nama: "Kantong kecil", jenis: "bagian_terpisah" });
        const teks = JSON.stringify(j);
        return { konten: { role: "model", parts: [{ text: teks }] }, teks, panggilanFungsi: [], pemakaian: { masuk: 0, keluar: 0, pikir: 0 }, modelDipakai: q.model, alasanSelesai: "STOP" };
      },
    };
    const t = port(klien, d);
    const h = await jalankanKoordinator(d, t.port);
    assert.match(h.alasan, /ditambahkan sistem sebagai belum pasti: Kantong kecil/);
    assert.match(t.langkah.find((l) => l.alat === "periksa_foto")!.hasil!, /Kantong kecil/);
    assert.equal(t.permintaan.filter((q) => q.config.responseJsonSchema).length, 1);
  });
});

describe("3c. Bagian yang tidak terlihat tetapi tidak disebut klaim tetap terdeteksi dan diberitahukan", () => {
  it("klaim menyebut tutup padahal yang tidak terlihat sedotan: mendukung, klaim tidak cocok", () => {
    const v = validasi(jawabanLengkap({ klaim: ["Tutup"], tidakTerlihat: ["Sedotan"] }), "Tutup tidak ada di paket retur");
    assert.ok(v.ok, v.ok ? "" : JSON.stringify(v.kode));
    const sedotan = v.data.perbandingan.find((p) => p.hal === "Sedotan")!;
    assert.equal(sedotan.hasil, "berbeda");
    assert.equal(hitungArah("tidak-lengkap", v.data.perbandingan), "mendukung");
    const t = kalimatKlaim("tidak-lengkap", v.data.perbandingan, "mendukung")!;
    assert.match(t, /Klaim Anda menyebut Tutup, tetapi yang berbeda di foto adalah: Sedotan tidak terlihat di foto retur/);
    assert.match(t, /tidak cocok dengan foto/);
  });
  it("klaim menyebut tutup, tutup dan sedotan sama-sama tidak terlihat: sedotan tetap disebutkan", () => {
    const v = validasi(jawabanLengkap({ klaim: ["Tutup"], tidakTerlihat: ["Tutup", "Sedotan"] }), "Tutup tidak ada");
    assert.ok(v.ok);
    assert.match(kalimatKlaim("tidak-lengkap", v.data.perbandingan, "mendukung")!, /tidak disebut di klaim Anda: Sedotan/);
  });
  it("klaim kosong dan sedotan tidak terlihat: aturan lama (mendukung) dan bagian itu disebutkan", () => {
    const v = validasi(jawabanLengkap({ tidakTerlihat: ["Sedotan"] }));
    assert.ok(v.ok);
    assert.equal(hitungArah("tidak-lengkap", v.data.perbandingan), "mendukung");
    assert.equal(kalimatKlaim("tidak-lengkap", v.data.perbandingan, "mendukung"), "Bagian yang tidak terlihat di foto retur: Sedotan.");
  });
  it("kalimat tidak memakai kata hilang", () => {
    const p: PerbandinganFoto[] = [{ jenis: "kelengkapan", hal: "Sedotan", hasil: "berbeda", bukti_awal: "B1", bukti_retur: "B2", keterangan: "-" }];
    assert.ok(!/hilang/i.test(kalimatKlaim("tidak-lengkap", p, "mendukung")!));
  });
});

describe("3d. Tanpa aturan khusus produk atau kasus", () => {
  it("kode arah, pembaca foto, kelompok foto, dan Koordinator tidak menyebut botol, sedotan, atau kode kasus", () => {
    for (const f of ["src/lib/agen/arah.ts", "src/lib/agen/periksa-foto.ts", "src/lib/foto-dibaca.ts", "src/lib/agen/koordinator.ts", "src/lib/pesan-ai.ts"]) {
      const s = baca(f);
      assert.ok(!/\bbotol\b|\bsedotan\b|\bK0\d\b|\bK10\b/i.test(s), f);
    }
  });
});

// ---------- 5. Uji ulang kedua ----------

describe("5. Uji ulang kedua setelah perbaikan (konfigurasi)", () => {
  it("K10, K04, lalu K01; 0 hydrogen, 8 gemini-3.6-flash, 20 flash-lite; berkas dan folder sendiri", () => {
    assert.deepEqual([...KASUS_UJI_ULANG_KEDUA], ["K10", "K04", "K01"]);
    assert.deepEqual({ ...ANGGARAN_UJI_ULANG_KEDUA }, { foto: 0, cadangan: 8, agen: 20 });
    assert.match(JUDUL_UJI_ULANG_KEDUA, /^Uji ulang kedua setelah perbaikan/);
    assert.ok(BERKAS_BEKU_ULANG_KEDUA.includes("uji-ulang-kedua") && FOLDER_HASIL_ULANG_KEDUA.includes("uji-ulang-kedua"));
    assert.match(VARIAN_ULANG_KEDUA.catatan!, /hydrogen sama dengan pemakaian hari ini/);
    const berkas = "tests/data/kasus-uji-tiruan/kasus-uji.json";
    assert.notEqual(hashBekuAkhir({}, berkas, ".", VARIAN_ULANG_KEDUA), hashBekuAkhir({}, berkas, ".", VARIAN_ULANG));
  });
  it("skrip memakai mode --uji-ulang-kedua", () => {
    const s = baca("scripts/uji-kasus/jalankan.mts");
    assert.match(s, /"uji-ulang-kedua": \{ type: "boolean" \}/);
    assert.match(s, /VARIAN_ULANG_KEDUA/);
  });
});
