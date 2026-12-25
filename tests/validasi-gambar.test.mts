// Tahap 9: jenis foto dibaca dari isi berkas, bukan nama atau tipe yang diklaim; metadata ditolak di mana pun.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { MAKS_BYTE_FOTO, periksaGambar } from "../src/lib/validasi-gambar";

const seg = (penanda: number, isi: number[]) => [0xff, penanda, (isi.length + 2) >> 8, (isi.length + 2) & 0xff, ...isi];
const sof = (lebar: number, tinggi: number) => seg(0xc0, [8, tinggi >> 8, tinggi & 0xff, lebar >> 8, lebar & 0xff, 1, 1, 0x11, 0]);
const jpeg = (...bagian: number[][]) => new Uint8Array([0xff, 0xd8, ...bagian.flat(), 0xff, 0xda, 0, 2, 0xff, 0xd9]);
const JFIF = seg(0xe0, [0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
const EXIF = seg(0xe1, [0x45, 0x78, 0x69, 0x66, 0, 0, 1, 2, 3, 4]);

describe("periksaGambar", () => {
  it("menerima JPEG bersih dan membaca ukurannya", () => {
    assert.deepEqual(periksaGambar(jpeg(JFIF, sof(1200, 900)), "image/jpeg"), { ok: true, lebar: 1200, tinggi: 900 });
  });
  it("menolak HTML atau PNG yang mengaku JPEG/WebP", () => {
    const html = new TextEncoder().encode("<html><script>alert(1)</script></html>".padEnd(200, " "));
    assert.equal(periksaGambar(html, "image/jpeg").ok, false);
    assert.equal(periksaGambar(html, "image/webp").ok, false);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(40).fill(0)]);
    assert.equal(periksaGambar(png, "image/jpeg").ok, false);
    assert.equal(periksaGambar(jpeg(JFIF, sof(10, 10)), "image/png").ok, false);
    assert.equal(periksaGambar(jpeg(JFIF, sof(10, 10)), "text/html").ok, false);
  });
  it("menolak EXIF/XMP sebelum SOF, SESUDAH SOF, dan IPTC (APP13)", () => {
    assert.match(String((periksaGambar(jpeg(EXIF, sof(10, 10)), "image/jpeg") as { alasan: string }).alasan), /metadata/);
    assert.match(String((periksaGambar(jpeg(JFIF, sof(10, 10), EXIF), "image/jpeg") as { alasan: string }).alasan), /metadata/);
    assert.equal(periksaGambar(jpeg(JFIF, sof(10, 10), seg(0xed, [1, 2, 3])), "image/jpeg").ok, false);
  });
  it("menolak sisi lebih dari 1600 px, ukuran nol, berkas kosong, dan lebih dari 2 MB", () => {
    assert.equal(periksaGambar(jpeg(JFIF, sof(1601, 900)), "image/jpeg").ok, false);
    assert.equal(periksaGambar(jpeg(JFIF, sof(0, 900)), "image/jpeg").ok, false);
    assert.equal(periksaGambar(new Uint8Array(), "image/jpeg").ok, false);
    const besar = new Uint8Array(MAKS_BYTE_FOTO + 1);
    besar.set(jpeg(JFIF, sof(10, 10)));
    assert.equal(periksaGambar(besar, "image/jpeg").ok, false);
  });
  it("menolak JPEG terpotong atau SOF rusak", () => {
    const b = jpeg(JFIF, sof(10, 10));
    assert.equal(periksaGambar(b.subarray(0, 12), "image/jpeg").ok, false);
    assert.equal(periksaGambar(jpeg(JFIF, seg(0xc0, [8, 0])), "image/jpeg").ok, false);
  });
  it("menerima WebP kasus contoh asli di public dan menolak WebP dengan EXIF", () => {
    const w = new Uint8Array(readFileSync("public/kasus-asli/tutup-botol-hilang-b1.webp"));
    const h = periksaGambar(w, "image/webp");
    assert.equal(h.ok, true);
    const exif = new Uint8Array([...new TextEncoder().encode("EXIF"), 4, 0, 0, 0, 1, 2, 3, 4]);
    const gabung = new Uint8Array(w.length + exif.length);
    gabung.set(w);
    gabung.set(exif, w.length);
    // Perbarui panjang RIFF agar struktur tetap sah.
    new DataView(gabung.buffer).setUint32(4, gabung.length - 8, true);
    assert.equal(periksaGambar(gabung, "image/webp").ok, false);
  });
});
