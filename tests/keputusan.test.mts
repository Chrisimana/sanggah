/**
 * Tes tiruan tahap 5: aturan keputusan, status kasus, penyusun teks banding, dan catatan Pembela. Tanpa jaringan.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  argumenDipakai,
  ringkasanMasalah,
  susunTeksBanding,
  syaratBelumTerpenuhi,
} from "../src/lib/berkas-banding";
import { catatanPembelaTampil, memakaiIstilahKekuatan } from "../src/lib/catatan-pembela";
import {
  dipakaiBawaan,
  hitungStatusKasus,
  kalimatTinjau,
  lipatKeputusan,
  sebabTinjau,
  teksSellerUntukDisimpan,
  type BarisKeputusanRingkas,
} from "../src/lib/keputusan";

let n = 0;
const baris = (aksi: BarisKeputusanRingkas["aksi"], kekuatanSeller: BarisKeputusanRingkas["kekuatanSeller"] = null) => ({
  id: `k${++n}`,
  pemeriksaanId: "p1",
  aksi,
  kekuatanSeller,
  dibuatPada: new Date(Date.UTC(2026, 11, 23, 0, n)),
});

test("Ubah penilaian lalu Setujui tanpa Batalkan: Setujui aktif, penilaian seller tetap tercatat", () => {
  const r = lipatKeputusan([baris("ubah", "kuat"), baris("setujui")]);
  assert.equal(r.aktif?.aksi, "setujui");
  assert.equal(r.penilaianSeller, "kuat");
});

test("Setujui lalu Tolak: keputusan terakhir yang aktif, baris lama tetap ada", () => {
  const semua = [baris("setujui"), baris("tolak")];
  const r = lipatKeputusan(semua);
  assert.equal(r.aktif?.aksi, "tolak");
  assert.equal(semua.length, 2);
});

test("Batal mengosongkan keputusan dan penilaian seller", () => {
  const r = lipatKeputusan([baris("ubah", "lemah"), baris("setujui"), baris("batal")]);
  assert.equal(r.aktif, null);
  assert.equal(r.penilaianSeller, null);
  const lagi = lipatKeputusan([baris("ubah", "lemah"), baris("batal"), baris("tolak")]);
  assert.equal(lagi.aktif?.aksi, "tolak");
  assert.equal(lagi.penilaianSeller, null);
});

test("Penilaian seller memakai Ubah penilaian terakhir", () => {
  const r = lipatKeputusan([baris("ubah", "lemah"), baris("ubah", "kuat")]);
  assert.equal(r.penilaianSeller, "kuat");
});

const selesai = { status: "selesai", statusArgumen: "selesai" };

test("Status kasus: pemeriksaan ulang gagal tidak mengubah persetujuan", () => {
  const s = hitungStatusKasus({
    terbaru: { status: "gagal", statusArgumen: "belum" },
    acuan: selesai,
    aktif: { aksi: "setujui" },
    persetujuanUsang: false,
  });
  assert.equal(s, "Disetujui seller");
});

test("Status kasus: pemeriksaan ulang berjalan, lalu selesai menjadi perlu ditinjau lagi", () => {
  assert.equal(
    hitungStatusKasus({ terbaru: { status: "berjalan", statusArgumen: "belum" }, acuan: selesai, aktif: { aksi: "setujui" }, persetujuanUsang: false }),
    "Pemeriksaan berjalan",
  );
  assert.equal(
    hitungStatusKasus({ terbaru: selesai, acuan: selesai, aktif: null, persetujuanUsang: true }),
    "Perlu ditinjau lagi",
  );
});

test("Status kasus lain", () => {
  assert.equal(hitungStatusKasus({ terbaru: null, acuan: null, aktif: null, persetujuanUsang: false }), "Menunggu pemeriksaan");
  assert.equal(
    hitungStatusKasus({ terbaru: { status: "gagal", statusArgumen: "belum" }, acuan: null, aktif: null, persetujuanUsang: false }),
    "Pemeriksaan gagal",
  );
  assert.equal(hitungStatusKasus({ terbaru: selesai, acuan: selesai, aktif: null, persetujuanUsang: false }), "Menunggu keputusan");
  assert.equal(hitungStatusKasus({ terbaru: selesai, acuan: selesai, aktif: { aksi: "ubah" }, persetujuanUsang: false }), "Diubah seller");
  assert.equal(hitungStatusKasus({ terbaru: selesai, acuan: selesai, aktif: { aksi: "tolak" }, persetujuanUsang: false }), "Ditolak seller");
  assert.equal(
    hitungStatusKasus({ terbaru: selesai, acuan: { status: "selesai", statusArgumen: "berjalan" }, aktif: null, persetujuanUsang: false }),
    "Pemeriksaan berjalan",
  );
});

test("Sebab dan kalimat perlu ditinjau lagi", () => {
  assert.deepEqual(sebabTinjau({ fotoBaru: [], pemeriksaanBaruSelesai: false, hasilAgenBaru: false }), []);
  const s = sebabTinjau({ fotoBaru: [4], pemeriksaanBaruSelesai: true, hasilAgenBaru: false });
  assert.deepEqual(s, ["pemeriksaan_baru", "foto_baru"]);
  const k = kalimatTinjau(s, ["B4"]);
  assert.match(k, /pemeriksaan AI baru yang selesai/);
  assert.match(k, /foto baru B4/);
});

test("Teks seller: sama dengan teks AI disimpan NULL, kosong dan terlalu panjang ditolak", () => {
  assert.deepEqual(teksSellerUntukDisimpan("Teks AI.", "  Teks AI.  "), { ok: true, teks: null });
  assert.deepEqual(teksSellerUntukDisimpan("Teks AI.", "Teks seller."), { ok: true, teks: "Teks seller." });
  assert.deepEqual(teksSellerUntukDisimpan("Teks AI.", "   "), { ok: false, pesan: "kosong" });
  assert.deepEqual(teksSellerUntukDisimpan("Teks AI.", "a".repeat(401)), { ok: false, pesan: "terlalu_panjang" });
  assert.equal(teksSellerUntukDisimpan("Teks AI.", "a".repeat(400)).ok, true);
});

test("Argumen gugur tidak dicentang dari awal", () => {
  assert.equal(dipakaiBawaan("gugur"), false);
  assert.equal(dipakaiBawaan("lemah"), true);
  assert.equal(dipakaiBawaan("bertahan"), true);
  assert.equal(dipakaiBawaan(null), true);
});

const masukan = {
  nomorPesanan: "SIM-UJI-1",
  produk: "Botol minum",
  varian: "750 ml",
  jumlah: 2,
  kategori: "Barang retur tidak lengkap",
  alasanPembeli: "Isi paket kurang satu",
  tuntutan: "Pengembalian dana penuh",
  klaimSeller: "Kedua botol sudah dikemas",
  argumen: [
    { kode: "P1", teks: "Foto packing B1 menunjukkan dua botol", bukti: ["B1" as const, "B2" as const] },
    { kode: "P2", teks: "Label resi terbaca jelas.", bukti: [] },
  ],
  bukti: [
    { id: "B1" as const, jenis: "packing" as const, judul: "Foto packing" },
    { id: "B2" as const, jenis: "barang_retur" as const, judul: "Isi paket retur" },
  ],
};

test("Teks banding disusun kode dari argumen terpilih", () => {
  const t = susunTeksBanding(masukan);
  assert.match(t, /^Banding pengembalian untuk pesanan SIM-UJI-1: Botol minum \(750 ml\), 2 barang\./);
  assert.match(t, /1\. Foto packing B1 menunjukkan dua botol\. \(bukti B1, B2\)/);
  assert.match(t, /2\. Label resi terbaca jelas\.$/m);
  assert.match(t, /Pernyataan saya: Kedua botol sudah dikemas\./);
  assert.match(t, /- B1: Foto packing$/m);
  assert.match(t, /- B2: Barang retur, Isi paket retur$/m);
  // Alasan yang diakhiri titik tidak menghasilkan titik ganda sesudah tanda kutip.
  const t2 = susunTeksBanding({ ...masukan, alasanPembeli: "Isi paket kurang satu." });
  assert.match(t2, /alasan "Isi paket kurang satu"\. Tuntutan/);
  // Tanda internal tidak pernah masuk teks yang disalin.
  assert.doesNotMatch(t, /Diubah seller|Penguji|celah|Simulasi|SIMULASI/i);
});

test("Teks banding tanpa argumen tetap berisi data dan foto", () => {
  const t = susunTeksBanding({ ...masukan, argumen: [], klaimSeller: null });
  assert.match(t, /Saya melampirkan foto bukti berikut untuk ditinjau\./);
  assert.doesNotMatch(t, /Pernyataan saya/);
});

test("Argumen dipakai memakai teks seller bila ada, urut, dan menandai yang diubah", () => {
  const r = argumenDipakai([
    { kode: "P2", urutan: 2, dipakai: true, teksAi: "AI dua", teksSeller: null },
    { kode: "P1", urutan: 1, dipakai: true, teksAi: "AI satu", teksSeller: "Seller satu" },
    { kode: "P3", urutan: 3, dipakai: false, teksAi: "AI tiga", teksSeller: null },
  ]);
  assert.deepEqual(
    r.map((a) => [a.kode, a.teks, a.diubah]),
    [
      ["P1", "Seller satu", true],
      ["P2", "AI dua", false],
    ],
  );
});

test("Ringkasan masalah dan peringatan syarat", () => {
  const syarat = [{ status: "Terpenuhi" as const }, { status: "Kurang" as const }, { status: "Tidak jelas" as const }];
  const r = ringkasanMasalah({ kategori: "K", alasanPembeli: "A", tuntutan: "T", klaimSeller: null, syarat });
  assert.match(r, /1 dari 3 syarat bukti Shopee terpenuhi/);
  assert.doesNotMatch(r, /\b(kuat|lemah|layak)\b/i);
  assert.equal(syaratBelumTerpenuhi(syarat).length, 2);
});

test("Catatan Pembela dengan istilah kekuatan diganti kalimat netral; yang lain tetap", () => {
  assert.equal(memakaiIstilahKekuatan("Argumen kuat karena B1 jelas."), true);
  assert.equal(memakaiIstilahKekuatan("Kasus ini layak diajukan."), true);
  assert.equal(memakaiIstilahKekuatan("Perlu bukti tambahan."), true);
  assert.equal(memakaiIstilahKekuatan("B1 dan B2 terbaca; resi tidak terlihat."), false);
  // "kuatnya" atau "melemahkan" bukan istilah penilaian; tidak diganti.
  assert.equal(memakaiIstilahKekuatan("Bukti ini melemahkan klaim."), false);
  const r = catatanPembelaTampil("Argumen kuat.", 2);
  assert.equal(r.diganti, true);
  assert.match(r.teks, /2 argumen/);
  assert.doesNotMatch(r.teks, /\bkuat\b|\blemah\b/i);
  const tetap = catatanPembelaTampil("Memakai B1 dan B2.", 1);
  assert.deepEqual(tetap, { teks: "Memakai B1 dan B2.", diganti: false });
});
