import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pembersihanKecilAktif } from "../src/lib/jadwal-bersih";
import { alasanGagal, gabungLangkahUlang, keteranganPercobaan, nomorPercobaan } from "../src/lib/langkah-ulang";
import { susunCatatanRiwayat, type BarisLangkah } from "../src/lib/riwayat";
import type { LangkahAgen, StatusLangkah } from "../src/lib/types";

const baca = (p: string) => readFileSync(p, "utf8");

describe("7D 1: pembersihan kecil dilewati hanya di mode AI tiruan", () => {
  it("produksi selalu menjalankannya, juga bila SANGGAH_AI_TIRUAN=1 terisi", () => {
    assert.equal(pembersihanKecilAktif({ NODE_ENV: "production" }), true);
    assert.equal(pembersihanKecilAktif({ NODE_ENV: "production", SANGGAH_AI_TIRUAN: "1" }), true);
  });
  it("mode biasa (dev tanpa tiruan) tetap menjalankannya; dev dengan tiruan melewatinya", () => {
    assert.equal(pembersihanKecilAktif({ NODE_ENV: "development" }), true);
    assert.equal(pembersihanKecilAktif({ NODE_ENV: "development", SANGGAH_AI_TIRUAN: "0" }), true);
    assert.equal(pembersihanKecilAktif({ NODE_ENV: "development", SANGGAH_AI_TIRUAN: "1" }), false);
    // Uji kasus asli di server dev lokal: tanpa pembersihan kecil; di produksi variabel ini diabaikan.
    assert.equal(pembersihanKecilAktif({ NODE_ENV: "development", SANGGAH_UJI_LOKAL: "1" }), false);
    assert.equal(pembersihanKecilAktif({ NODE_ENV: "production", SANGGAH_UJI_LOKAL: "1" }), true);
  });
  it("buatKasus memakai penjaga itu; cron dan pembersihan manual tidak memakainya", () => {
    assert.match(baca("src/lib/server/aksi-kasus.ts"), /if \(pembersihanKecilAktif\(\)\) after\(bersihkanKecil\);/);
    assert.equal((baca("src/lib/server/aksi-kasus.ts").match(/after\(bersihkanKecil\)/g) ?? []).length, 1);
    assert.doesNotMatch(baca("src/app/api/bersihkan/route.ts"), /pembersihanKecilAktif|modeAiTiruan/);
  });
  it("uji:tampilan memeriksa data pengunjung (hanya baca) sebelum dan sesudah uji", () => {
    const j = baca("scripts/uji-tampilan/jalankan.mjs");
    assert.ok(j.indexOf("buatPenjagaData(PROYEK)") < j.indexOf("// ---- Kasus uji ----"));
    assert.match(j, /data pengunjung utuh/);
    assert.doesNotMatch(baca("scripts/uji-tampilan/jaga-data.mjs"), /\b(DELETE|UPDATE|INSERT|TRUNCATE)\b/);
  });
});

const L = (urutan: number, judul: string, status: StatusLangkah, hasil: string | null, alat: string | null): LangkahAgen => ({
  urutan,
  judul,
  status,
  hasil,
  alat,
  waktu: null,
});

describe("7D 2: langkah yang diulang tampil sebagai satu langkah dengan keterangan percobaan", () => {
  const dasar = [
    L(1, "Menyusun rencana pemeriksaan", "Selesai", "Rencana", "susun_rencana"),
    L(2, "Membaca dan membandingkan foto", "Selesai", "Hasil baca", "periksa_foto"),
    L(3, "Menilai syarat bukti", "Selesai", "0 dari 3", "nilai_syarat"),
  ];
  it("Penguji gagal karena sibuk lalu selesai: satu langkah, keterangan sesuai contoh pemilik", () => {
    const t = gabungLangkahUlang([
      ...dasar,
      L(4, "Menyusun argumen seller (Pembela)", "Selesai", "Tidak ada argumen.", "susun_argumen"),
      L(5, "Menguji argumen (Penguji)", "Gagal", "Penguji belum bisa dijalankan karena layanan AI sedang sibuk.", "uji_argumen"),
      L(6, "Menguji argumen (Penguji)", "Selesai", "Tidak ada argumen untuk diuji.", "uji_argumen"),
    ]);
    assert.equal(t.length, 5);
    const p = t[4];
    assert.equal(p.status, "Selesai");
    assert.equal(p.hasil, "Tidak ada argumen untuk diuji.");
    assert.equal(p.percobaan, 2);
    assert.equal(p.keteranganPercobaan, "Selesai pada percobaan ke-2. Percobaan pertama gagal karena layanan sibuk.");
    assert.deepEqual(t.map((x) => x.urutan), [1, 2, 3, 4, 5]);
  });
  it("Pembela gagal, Penguji tidak dijalankan, lalu keduanya selesai: placeholder dibuang, posisi tetap", () => {
    const t = gabungLangkahUlang([
      ...dasar,
      L(4, "Menyusun argumen seller (Pembela)", "Gagal", "Jawaban Pembela tidak lolos pemeriksaan (kode: format(argumen)).", "susun_argumen"),
      L(5, "Menguji argumen (Penguji)", "Menunggu", "Penguji", "uji_argumen"),
      L(6, "Menyusun argumen seller (Pembela)", "Selesai", "Tidak ada argumen.", "susun_argumen"),
      L(7, "Menguji argumen (Penguji)", "Selesai", "Tidak ada argumen untuk diuji.", "uji_argumen"),
    ]);
    assert.deepEqual(t.map((x) => x.judul).slice(3), ["Menyusun argumen seller (Pembela)", "Menguji argumen (Penguji)"]);
    assert.equal(t[3].keteranganPercobaan, "Selesai pada percobaan ke-2. Percobaan pertama gagal karena jawabannya tidak lolos pemeriksaan.");
    assert.equal(t[4].percobaan, undefined, "Penguji hanya dijalankan sekali");
    assert.equal(t[4].status, "Selesai");
  });
  it("gagal dua kali: Gagal pada percobaan ke-2, percobaan pertama juga gagal", () => {
    assert.equal(
      keteranganPercobaan([
        { status: "Gagal", hasil: "Jawaban Pembela tidak lolos pemeriksaan." },
        { status: "Gagal", hasil: "Jawaban Pembela tidak lolos pemeriksaan." },
      ]),
      "Gagal pada percobaan ke-2. Percobaan pertama juga gagal karena jawabannya tidak lolos pemeriksaan.",
    );
  });
  it("langkah yang tidak pernah dijalankan tetap satu baris; langkah tanpa alat (contoh) tidak digabung", () => {
    const t = gabungLangkahUlang([L(1, "A", "Selesai", null, null), L(2, "A", "Selesai", null, null), L(3, "Menguji", "Menunggu", "Penguji", "uji_argumen")]);
    assert.equal(t.length, 3);
    assert.equal(t[2].status, "Menunggu");
  });
  it("Merevisi rencana (susun_rencana) tidak digabung dengan rencana awal", () => {
    const t = gabungLangkahUlang([L(1, "Menyusun rencana pemeriksaan", "Selesai", "R1", "susun_rencana"), L(2, "Merevisi rencana", "Selesai", "R2", "susun_rencana")]);
    assert.equal(t.length, 2);
  });
  it("alasan gagal dari teks langkah lama dan baru", () => {
    assert.equal(alasanGagal("Berhenti: layanan AI sibuk."), "layanan sibuk");
    assert.equal(alasanGagal("Penguji belum bisa dijalankan."), "galat layanan AI");
    assert.equal(alasanGagal("Waktu tidak cukup untuk Penguji."), "waktu tidak cukup");
    assert.equal(alasanGagal("Jatah permintaan habis sebelum Pembela."), "jatah permintaan habis");
    assert.equal(alasanGagal("Penguji belum bisa dijalankan karena kuota harian layanan AI habis."), "kuota harian layanan AI habis");
    assert.equal(alasanGagal(null), null);
  });
  it("teks kegagalan baru menyebut layanan sibuk (Pembela/Penguji dan pembaca foto)", () => {
    assert.match(baca("src/lib/agen/argumen.ts"), /belum bisa dijalankan karena layanan AI sedang sibuk/);
    assert.match(baca("src/lib/agen/koordinator.ts"), /Foto belum bisa dibaca karena layanan AI sedang sibuk/);
  });
  it("Ruang sidang (selesai dan progres) memakai penggabung; data langkah membawa nama alat", () => {
    const src = baca("src/components/ruang-sidang/pemeriksaan-ai.tsx");
    assert.match(src, /gabungLangkahUlang\(langkah\)\.map/);
    assert.match(src, /alat: l\.alat \?\? null/);
    assert.match(baca("src/lib/server/kasus-repo.ts"), /alat: l\.alat,/);
  });
});

describe("7D 2: Riwayat mencatat setiap percobaan dengan nomor", () => {
  const w = (m: number) => new Date(Date.UTC(2026, 11, 24, 4, m));
  const b = (id: string, urutan: number, alat: string, status: string, hasil: string): BarisLangkah => ({
    id,
    pemeriksaanId: "p1",
    sumber: "ai",
    alat,
    urutan,
    judul: alat === "uji_argumen" ? "Menguji argumen (Penguji)" : "Menyusun argumen seller (Pembela)",
    status,
    hasil,
    mulai: w(urutan),
    selesai: w(urutan),
  });
  it("dua percobaan Penguji: dua catatan, percobaan ke-1 dan ke-2; langkah sekali jalan tanpa nomor", () => {
    const langkah = [b("a", 6, "susun_argumen", "selesai", "OK."), b("x", 7, "uji_argumen", "gagal", "Sibuk."), b("y", 8, "uji_argumen", "selesai", "OK.")];
    assert.deepEqual([...nomorPercobaan(langkah)], [["x", 1], ["y", 2]]);
    const c = susunCatatanRiwayat([], langkah).map((x) => x.aksi);
    assert.equal(c.length, 3);
    assert.ok(c.some((t) => t.startsWith("Langkah 2, Menguji argumen (Penguji) (percobaan ke-1): gagal.")));
    assert.ok(c.some((t) => t.startsWith("Langkah 2, Menguji argumen (Penguji) (percobaan ke-2): selesai.")));
    assert.ok(c.some((t) => t.startsWith("Langkah 1, Menyusun argumen seller (Pembela): selesai.")));
  });
  it("log agen menempel ke percobaan yang berjalan saat log ditulis, bukan ke percobaan gagal sebelumnya", () => {
    const langkah = [b("g", 6, "susun_argumen", "gagal", "Tidak lolos."), b("s", 8, "susun_argumen", "selesai", "Tidak ada argumen.")];
    const log = [{ id: 1, waktu: w(9), pelaku: "agen" as const, sesiId: "s1", pemeriksaanId: "p1", aksi: "Pembela: dua catatan tambahan." }];
    const c = susunCatatanRiwayat(log, langkah).map((x) => x.aksi);
    const ke1 = c.find((t) => t.includes("(percobaan ke-1)"))!;
    const ke2 = c.find((t) => t.includes("(percobaan ke-2)"))!;
    assert.ok(!ke1.includes("dua catatan tambahan"));
    assert.ok(ke2.includes("dua catatan tambahan"));
  });
});

describe("7D 2: nomor langkah Riwayat sama dengan Ruang sidang", () => {
  it("nomorLangkahTampil mengikuti gabungLangkahUlang, termasuk placeholder yang belum dijalankan", async () => {
    const { nomorLangkahTampil, gabungLangkahUlang } = await import("../src/lib/langkah-ulang");
    const r = (id: string, urutan: number, alat: string | null, status: string) => ({ id, pemeriksaanId: "p1", alat, urutan, judul: id, status, hasil: null });
    const baris = [
      r("a", 1, "susun_rencana", "Selesai"),
      r("b", 2, "susun_argumen", "Gagal"),
      r("c", 3, "uji_argumen", "Menunggu"),
      r("d", 4, "susun_argumen", "Selesai"),
      r("e", 5, "uji_argumen", "Selesai"),
    ];
    const n = nomorLangkahTampil(baris);
    assert.deepEqual([...n], [["a", 1], ["b", 2], ["c", 3], ["d", 2], ["e", 3]]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const tampil = gabungLangkahUlang(baris as any);
    assert.deepEqual(tampil.map((t) => [t.alat, t.urutan]), [["susun_rencana", 1], ["susun_argumen", 2], ["uji_argumen", 3]]);
  });
});
