/** Tes tahap 6C: riwayat tanpa catatan ganda, simulasi lama kasus contoh disembunyikan, teks rencana, dan SQL 6C. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { susunCatatanRiwayat, type BarisLangkah, type BarisLog } from "../src/lib/riwayat";
import { TEKS_RENCANA_CONTOH } from "../src/data/kasus-contoh";

const w = (m: number) => new Date(Date.UTC(2026, 11, 23, 3, m));
const langkah = (id: string, pem: string, alat: string, urutan: number, hasil: string): BarisLangkah => ({
  id,
  pemeriksaanId: pem,
  sumber: "ai",
  alat,
  urutan,
  judul: alat,
  status: "selesai",
  hasil,
  mulai: w(urutan),
  selesai: w(urutan),
});
const log = (id: number, pem: string | null, aksi: string, pelaku: BarisLog["pelaku"] = "agen"): BarisLog => ({
  id,
  waktu: w(10 + id),
  pelaku,
  sesiId: "s",
  pemeriksaanId: pem,
  aksi,
});

test("log agen digabung ke langkah yang sama; kalimat baru ditambahkan sekali", () => {
  const c = susunCatatanRiwayat(
    [
      log(1, "p1", "Pemeriksaan foto dan syarat selesai. Kekuatan dari Koordinator: Kuat."),
      log(2, "p1", "Penguji menguji argumen. Kekuatan akhir: Perlu bukti."),
      log(3, "p1", "Foto B4 disahkan.", "sistem"),
    ],
    [langkah("l4", "p1", "nilai_syarat", 4, "Dua syarat terpenuhi."), langkah("l6", "p1", "uji_argumen", 6, "A1 bertahan.")],
  );
  assert.equal(c.length, 3);
  const nilai = c.find((x) => x.id === "langkah-l4")!;
  assert.match(nilai.aksi, /Dua syarat terpenuhi\. Kekuatan dari Koordinator: Kuat\.$/);
  assert.match(c.find((x) => x.id === "langkah-l6")!.aksi, /Kekuatan akhir: Perlu bukti\.$/);
  assert.ok(c.some((x) => x.aksi === "Foto B4 disahkan."));
  assert.ok(!c.some((x) => x.aksi.startsWith("Pemeriksaan foto dan syarat selesai")));
});

test("kalimat kekuatan yang sama artinya tidak ditulis dua kali", () => {
  const c = susunCatatanRiwayat(
    [log(1, "p1", "Penguji menguji argumen. Kekuatan akhir: Kuat."), log(2, "p1", "Pemeriksaan foto dan syarat selesai. Kekuatan dari Koordinator: Kuat.")],
    [
      langkah("l7", "p1", "uji_argumen", 7, "P1 Bertahan. Kekuatan akhir dihitung sistem: Kuat."),
      langkah("l5", "p1", "nilai_syarat", 5, "3 dari 3 syarat terpenuhi. Kekuatan dihitung sistem: Kuat."),
    ],
  );
  assert.match(c.find((x) => x.id === "langkah-l7")!.aksi, /dihitung sistem: Kuat\.$/);
  assert.match(c.find((x) => x.id === "langkah-l5")!.aksi, /dihitung sistem: Kuat\.$/);
});

test("log tanpa pasangan langkah tetap tampil", () => {
  const c = susunCatatanRiwayat([log(1, "p2", "Pembela menyusun 2 argumen.")], []);
  assert.equal(c.length, 1);
});

test("pemeriksaan yang disembunyikan tidak tampil sama sekali", () => {
  const c = susunCatatanRiwayat(
    [log(1, "lama", "Pemeriksaan foto dan syarat selesai. Kekuatan dari Koordinator: Lemah."), log(2, null, "Kasus dibuat.", "seller")],
    [langkah("a", "lama", "nilai_syarat", 4, "x"), langkah("b", "baru", "nilai_syarat", 4, "y")],
    new Set(["lama"]),
  );
  assert.deepEqual(c.map((x) => x.id).sort(), ["langkah-b", "log-2"]);
});

test("rencana kasus contoh menyebut keenam langkah, termasuk Pembela dan Penguji", () => {
  const n = [...TEKS_RENCANA_CONTOH.matchAll(/(\d)\)/g)].map((m) => Number(m[1]));
  assert.deepEqual(n, [1, 2, 3, 4, 5, 6]);
  assert.match(TEKS_RENCANA_CONTOH, /Pembela/);
  assert.match(TEKS_RENCANA_CONTOH, /Penguji/);
});

test("SQL tahap 6C hanya satu UPDATE dengan penjaga teks lama", () => {
  const sql = readFileSync("scripts/sql/tahap6c-rencana-contoh.sql", "utf8");
  const perintah = sql.split("\n").filter((b) => b.trim() && !b.startsWith("--")).join("\n");
  assert.equal((perintah.match(/\bUPDATE\b/g) ?? []).length, 1);
  assert.ok(!/\b(INSERT|DELETE|DROP|TRUNCATE|ALTER)\b/i.test(perintah));
  assert.ok(perintah.includes(TEKS_RENCANA_CONTOH.replaceAll("'", "''")));
  assert.match(perintah, /l\.hasil = 'Rencana: 1\) .* 4\) Menilai syarat bukti\.'/);
  assert.match(perintah, /k\.contoh = true/);
  assert.match(perintah, /p\.sesi_id IS NULL/);
});
