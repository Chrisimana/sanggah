// Tahap 7B bagian 1: jadwal pembersihan, alasan penolakan cron, dan catatan hasil tanpa data kasus. Tanpa jaringan.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { barisCatatanPembersihan, jamDariCron, umurTerlamaJam, UMUR_HAPUS_MAKS_JAM } from "../src/lib/jadwal-bersih";
import { alasanTolakCron, kunciCronSah } from "../src/lib/kunci-cron";

const baca = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const RAHASIA = "r".repeat(40);

describe("umur terlama kasus menurut jadwal cron (Hobby: jalan kapan saja dalam jamnya, tidak diulang)", () => {
  it("jadwal lama (satu kali sehari, 20.00 UTC) melanggar batas 48 jam", () => {
    assert.equal(umurTerlamaJam([20]), 49);
    assert.equal(umurTerlamaJam([20], 1), Infinity);
    assert.ok(umurTerlamaJam([20]) > UMUR_HAPUS_MAKS_JAM);
  });

  it("jadwal baru (04, 12, 20 UTC) tetap di bawah 48 jam, juga bila satu putaran terlewat", () => {
    assert.equal(umurTerlamaJam([4, 12, 20]), 33);
    assert.equal(umurTerlamaJam([4, 12, 20], 1), 41);
  });

  it("jarak tak rata dihitung dari celah terjauh, melewati tengah malam", () => {
    assert.equal(umurTerlamaJam([1, 2]), 24 + 23 + 1);
    assert.equal(umurTerlamaJam([]), Infinity);
  });

  it("membaca jam dari cron harian sederhana saja", () => {
    assert.equal(jamDariCron("0 20 * * *"), 20);
    assert.equal(jamDariCron("15 4 * * *"), 4);
    assert.equal(jamDariCron("0 * * * *"), null);
    assert.equal(jamDariCron("0 25 * * *"), null);
  });

  it("vercel.json memakai tiga jadwal harian ke /api/bersihkan", () => {
    const v = JSON.parse(baca("vercel.json"));
    assert.deepEqual(
      v.crons.map((c: { path: string; schedule: string }) => [c.path, jamDariCron(c.schedule)]),
      [["/api/bersihkan", 4], ["/api/bersihkan", 12], ["/api/bersihkan", 20]],
    );
  });
});

describe("alasan penolakan cron", () => {
  it("membedakan rahasia kosong, header kosong, format salah, dan kunci salah", () => {
    assert.equal(alasanTolakCron(undefined, `Bearer ${RAHASIA}`), "rahasia_belum_diisi");
    assert.equal(alasanTolakCron("pendek", "Bearer pendek"), "rahasia_belum_diisi");
    assert.equal(alasanTolakCron(RAHASIA, null), "header_tidak_ada");
    assert.equal(alasanTolakCron(RAHASIA, RAHASIA), "format_salah");
    assert.equal(alasanTolakCron(RAHASIA, "Bearer salah"), "kunci_salah");
    assert.equal(alasanTolakCron(RAHASIA, `Bearer ${RAHASIA}`), null);
    assert.equal(kunciCronSah(RAHASIA, `Bearer ${RAHASIA}`), true);
  });

  it("route mencatat alasan penolakan dan hasil setiap putaran tanpa isi header", () => {
    const r = baca("src/app/api/bersihkan/route.ts");
    assert.match(r, /galat: `ditolak_\$\{alasan\}`/);
    assert.match(r, /kasus: hasil\.kasus, objekFoto: hasil\.objekFoto/);
    assert.match(r, /x-vercel-cron-schedule/);
    assert.doesNotMatch(r, /console\.\w+\([^)]*authorization/i);
  });
});

describe("catatan hasil pembersihan", () => {
  it("berisi waktu, sumber, jadwal, dan jumlah; tanpa data kasus", () => {
    const b = barisCatatanPembersihan({ waktu: new Date("2026-12-24T20:00:05Z"), sumber: "cron", jadwal: "0 20 * * *", kasus: 3, objekFoto: 7 });
    assert.equal(b, '[sanggah] pembersihan {"waktu":"2026-12-24T20:00:05.000Z","sumber":"cron","jadwal":"0 20 * * *","kasus":3,"objekFoto":7}');
    const isi = JSON.parse(b.replace("[sanggah] pembersihan ", ""));
    assert.deepEqual(Object.keys(isi).sort(), ["jadwal", "kasus", "objekFoto", "sumber", "waktu"]);
  });

  it("galat dicatat sebagai kode singkat tanpa jumlah", () => {
    const b = barisCatatanPembersihan({ waktu: new Date(0), sumber: "manual", galat: "ditolak_kunci_salah" });
    assert.deepEqual(JSON.parse(b.replace("[sanggah] pembersihan ", "")), { waktu: "1970-01-01T00:00:00.000Z", sumber: "manual", galat: "ditolak_kunci_salah" });
  });

  it("pembersihan kecil saat kasus dibuat juga mencatat hasilnya", () => {
    assert.match(baca("src/lib/server/aksi-kasus.ts"), /sumber: "kasus_baru", kasus: h\.kasus, objekFoto: h\.objekFoto/);
  });
});
