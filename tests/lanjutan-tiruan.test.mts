import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { aksiTiruan, modeAiTiruan, skenarioDariProduk } from "../src/lib/agen/klien-tiruan";

describe("skenario tiruan lanjutan uji argumen", () => {
  it("penanda di nama produk dibaca; penanda tak dikenal = berhasil", () => {
    assert.equal(skenarioDariProduk("Botol [tiruan:pembela-gagal]"), "pembela-gagal");
    assert.equal(skenarioDariProduk("Botol [tiruan:pembela-gagal-lagi]"), "pembela-gagal-lagi");
    assert.equal(skenarioDariProduk("Botol [tiruan:penguji-gagal]"), "penguji-gagal");
    assert.equal(skenarioDariProduk("Botol [tiruan:sibuk-lagi]"), "sibuk-lagi");
    assert.equal(skenarioDariProduk("Botol [tiruan:sibuk]"), "sibuk");
    assert.equal(skenarioDariProduk("Botol [tiruan:hapus-semua]"), "berhasil");
  });

  it("pemeriksaan baru: semua skenario lanjutan gagal sibuk SETELAH foto terbaca", () => {
    for (const s of ["sibuk-setelah-foto", "sibuk-lagi", "pembela-gagal", "pembela-gagal-lagi", "penguji-gagal"] as const) {
      assert.equal(aksiTiruan(s, "baru", "agen", false), "jawab", s);
      assert.equal(aksiTiruan(s, "baru", "foto", false), "jawab", s);
      assert.equal(aksiTiruan(s, "baru", "agen", true), "sibuk", s);
    }
  });

  it("Lanjutkan pemeriksaan: syarat dinilai, lalu Pembela atau Penguji gagal sesuai skenario", () => {
    assert.equal(aksiTiruan("pembela-gagal", "lanjutan", "agen", false), "jawab");
    assert.equal(aksiTiruan("pembela-gagal", "lanjutan", "pembela", false), "tidak_sah");
    assert.equal(aksiTiruan("penguji-gagal", "lanjutan", "pembela", false), "jawab");
    assert.equal(aksiTiruan("penguji-gagal", "lanjutan", "penguji", false), "sibuk");
    assert.equal(aksiTiruan("sibuk-lagi", "lanjutan", "agen", false), "sibuk");
    assert.equal(aksiTiruan("sibuk-setelah-foto", "lanjutan", "pembela", false), "jawab");
  });

  it("Lanjutkan uji argumen: berhasil, kecuali pembela-gagal-lagi", () => {
    assert.equal(aksiTiruan("pembela-gagal", "argumen", "pembela", false), "jawab");
    assert.equal(aksiTiruan("penguji-gagal", "argumen", "penguji", false), "jawab");
    assert.equal(aksiTiruan("pembela-gagal-lagi", "argumen", "pembela", false), "tidak_sah");
  });

  it("server memberi tahu jenis pekerjaan; mode tiruan tetap mati di produksi", () => {
    const src = readFileSync("src/lib/server/pemeriksaan-ai.ts", "utf8");
    assert.match(src, /pekerjaan: tersimpan \? "lanjutan" : "baru"/);
    assert.match(src, /pekerjaan: "argumen", produk/);
    assert.equal(modeAiTiruan({ NODE_ENV: "production", SANGGAH_AI_TIRUAN: "1" }), false);
  });
});
