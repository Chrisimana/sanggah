/**
 * Uji tiruan sisa tahap 7B: log pembersihan (migrasi 0006), batas lanjutan, penjelasan foto jelas vs terpotong,
 * dan mode AI tiruan yang tidak bisa aktif di produksi. Tanpa Google dan tanpa database.
 *   npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { modeAiTiruan } from "../src/lib/agen/klien-tiruan";
import { gabungPencarian, type PengamatanFoto } from "../src/lib/agen/periksa-foto";
import { catatPembersihanDengan, nilaiLogPembersihan, type TulisLogPembersihan } from "../src/lib/jadwal-bersih";
import { bisaLanjutkanArgumen, bisaLanjutkanPemeriksaan } from "../src/lib/status-pemeriksaan";

const baca = (p: string) => readFileSync(p, "utf8");

// ---------- 1. Log pembersihan ----------

describe("7B sisa 1: log pembersihan hanya ditambah dan tidak menggagalkan pembersihan", () => {
  const MIGRASI = baca("drizzle/0006_tahap7b_log_lanjutan.sql");
  const tanpaKomentar = MIGRASI.replace(/^--.*$/gm, "");

  it("migrasi 0006 terdaftar di jurnal dan migrasi lama tidak disentuh", () => {
    const jurnal = JSON.parse(baca("drizzle/meta/_journal.json")) as { entries: { idx: number; tag: string }[] };
    assert.deepEqual(
      // Migrasi sesudahnya (0007 dan seterusnya) boleh ditambah; tujuh migrasi pertama tidak berubah.
      jurnal.entries.slice(0, 7).map((e) => e.tag),
      ["0000_skema_awal", "0001_log_hanya_tambah", "0002_agen_foto_kuota", "0003_argumen_penguji", "0004_keputusan_argumen", "0005_kasus_asli", "0006_tahap7b_log_lanjutan"],
    );
  });
  it("hanya membuat log_pembersihan dan menambah lanjutan_dari di pemeriksaan; tanpa DROP atau perubahan tabel lain", () => {
    assert.doesNotMatch(tanpaKomentar, /\bDROP\b/i);
    assert.doesNotMatch(tanpaKomentar, /tolak_ubah_baris/);
    const tabelDiubah = [...tanpaKomentar.matchAll(/ALTER TABLE "([a-z_]+)"/g)].map((m) => m[1]);
    assert.deepEqual([...new Set(tabelDiubah)], ["pemeriksaan"]);
    const dibuat = [...tanpaKomentar.matchAll(/CREATE TABLE "([a-z_]+)"/g)].map((m) => m[1]);
    assert.deepEqual(dibuat, ["log_pembersihan"]);
    // Kolom baru di pemeriksaan boleh NULL tanpa default: versi lama tetap bisa menambah baris.
    assert.match(tanpaKomentar, /ALTER TABLE "pemeriksaan" ADD COLUMN "lanjutan_dari" uuid;/);
    assert.doesNotMatch(tanpaKomentar, /pemeriksaan_lanjutan_cek/);
  });
  it("log_pembersihan tanpa kolom kasus_id, sesi_id, atau nomor pesanan", () => {
    const blok = /CREATE TABLE "log_pembersihan" \(([\s\S]*?)\n\);/.exec(tanpaKomentar)?.[1] ?? "";
    const kolom = [...blok.matchAll(/^\s*"([a-z_]+)"/gm)].map((m) => m[1]);
    assert.deepEqual(kolom, ["id", "dijalankan_pada", "sumber", "jadwal", "kasus", "objek_foto", "kode_galat"]);
  });
  it("UPDATE, DELETE, dan TRUNCATE ditolak trigger dengan fungsi baru", () => {
    assert.match(tanpaKomentar, /CREATE FUNCTION tolak_ubah_hapus_log_pembersihan\(\)/);
    assert.match(tanpaKomentar, /BEFORE UPDATE OR DELETE ON "log_pembersihan"\s+FOR EACH ROW/);
    assert.match(tanpaKomentar, /BEFORE TRUNCATE ON "log_pembersihan"\s+FOR EACH STATEMENT/);
  });
  it("nilai baris disesuaikan dengan CHECK: kode galat aman, jadwal hanya ekspresi cron, angka tanpa galat", () => {
    assert.deepEqual(nilaiLogPembersihan({ sumber: "cron", jadwal: "0 4 * * *", kasus: 3, objekFoto: 7 }), {
      sumber: "cron",
      jadwal: "0 4 * * *",
      kasus: 3,
      objekFoto: 7,
      kodeGalat: null,
    });
    const g = nilaiLogPembersihan({ sumber: "manual", jadwal: "<script>", galat: "Gagal Storage!" });
    assert.equal(g.kodeGalat, "gagal_storage_");
    assert.equal(g.jadwal, null);
    assert.equal(g.kasus, null);
    assert.match(nilaiLogPembersihan({ sumber: "manual", galat: "x".repeat(200) }).kodeGalat!, /^[a-z0-9_]{1,60}$/);
  });
  it("gagal menulis log tidak melempar galat (pembersihan tetap selesai)", async () => {
    const tulis: TulisLogPembersihan = async () => {
      throw new Error("tabel belum ada");
    };
    assert.equal(await catatPembersihanDengan({ sumber: "cron", kasus: 1, objekFoto: 2 }, tulis), false);
  });
  it("putaran sah ditulis tanpa batas; penolakan kunci ditulis dengan batas sekali per jam", async () => {
    const tercatat: { kode: string | null; batasi: boolean }[] = [];
    const tulis: TulisLogPembersihan = async (v, batasi) => {
      tercatat.push({ kode: v.kodeGalat, batasi });
    };
    await catatPembersihanDengan({ sumber: "cron", kasus: 0, objekFoto: 0 }, tulis);
    await catatPembersihanDengan({ sumber: "manual", galat: "ditolak_kunci_salah" }, tulis);
    await catatPembersihanDengan({ sumber: "cron", galat: "gagal_storage" }, tulis);
    assert.deepEqual(tercatat, [
      { kode: null, batasi: false },
      { kode: "ditolak_kunci_salah", batasi: true },
      { kode: "gagal_storage", batasi: false },
    ]);
  });
  it("route dan pembersihan kecil memakai pencatat yang sama; penulis DB membatasi penolakan per jam", () => {
    const route = baca("src/app/api/bersihkan/route.ts");
    assert.equal((route.match(/await catatPembersihan\(/g) ?? []).length, 3);
    assert.match(baca("src/lib/server/aksi-kasus.ts"), /await catatPembersihan\(\{ sumber: "kasus_baru"/);
    const db = baca("src/lib/server/log-pembersihan.ts");
    assert.match(db, /WHERE NOT EXISTS/);
    assert.match(db, /JEDA_LOG_TOLAK_MENIT/);
  });
});

// ---------- 3. Satu lanjutan pemeriksaan dan satu lanjutan uji argumen ----------

describe("7B sisa 3: paling banyak satu lanjutan pemeriksaan dan satu lanjutan uji argumen", () => {
  const asal = { sumber: "ai", status: "gagal", statusArgumen: "belum", pengamatanFoto: { foto: [] }, modelFoto: "m", lanjutan: 0, lanjutanDari: null as string | null };
  it("pemeriksaan awal yang gagal setelah foto terbaca bisa dilanjutkan sekali", () => {
    assert.equal(bisaLanjutkanPemeriksaan(asal), true);
    assert.equal(bisaLanjutkanPemeriksaan({ ...asal, lanjutan: 1 }), false, "sesudah dilanjutkan, asal ditandai lanjutan 1");
  });
  it("baris lanjutan yang selesai lalu uji argumennya gagal: Lanjutkan uji argumen tetap tersedia sekali", () => {
    const lanjutan = { ...asal, status: "selesai", statusArgumen: "gagal", lanjutanDari: "id-asal" };
    assert.equal(bisaLanjutkanArgumen(lanjutan), true);
    assert.equal(bisaLanjutkanArgumen({ ...lanjutan, lanjutan: 1 }), false);
  });
  it("tombol uji argumen di tampilan dan penjaga server memakai aturan yang sama", () => {
    assert.match(baca("src/lib/server/kasus-repo.ts"), /bisaLanjutkanArgumen: bisaLanjutkanArgumen\(p\)/);
    assert.match(baca("src/components/ruang-sidang/pemeriksaan-ai.tsx"), /const bisaLanjut = !!p\.bisaLanjutkanArgumen && !kasus\.contoh;/);
    assert.match(baca("src/lib/server/pemeriksaan-ai.ts"), /if \(!bisaLanjutkanArgumen\(p\)\) throw/);
    assert.equal(bisaLanjutkanArgumen({ sumber: "ai", status: "selesai", statusArgumen: "selesai", lanjutan: 0 }), false);
    assert.equal(bisaLanjutkanArgumen({ sumber: "simulasi", status: "selesai", statusArgumen: "gagal", lanjutan: 0 }), false);
  });
  it("baris lanjutan yang gagal lagi tidak bisa dilanjutkan sebagai pemeriksaan (tanpa rantai)", () => {
    assert.equal(bisaLanjutkanPemeriksaan({ ...asal, lanjutanDari: "id-asal" }), false);
  });
  it("server: baris lanjutan menunjuk asalnya lewat lanjutan_dari dan kolom lanjutan tetap 0", () => {
    const src = baca("src/lib/server/pemeriksaan-ai.ts");
    const sebelum = src.slice(0, src.indexOf("Melanjutkan pemeriksaan yang gagal"));
    const sisip = sebelum.slice(sebelum.lastIndexOf(".insert(pemeriksaan)"));
    assert.ok(sisip.length > 0 && sisip.length < 1_500, "blok insert baris lanjutan ditemukan");
    assert.match(sisip, /lanjutanDari: p\.id/);
    assert.doesNotMatch(sisip, /lanjutan: 1/);
    assert.match(src, /if \(p\.lanjutanDari !== null\)/);
    // Foto tidak dibaca ulang, dan kuota model tetap dihitung (jatahPermintaan di luar mode tiruan).
    assert.match(src, /bacaFotoTersimpan: tersimpan/);
    assert.match(src, /tiruan \? Promise\.resolve\(\) : jatahPermintaan\(/);
  });
  it("skema: indeks unik lanjutan_dari menjaga satu lanjutan per pemeriksaan di database", () => {
    const m = baca("drizzle/0006_tahap7b_log_lanjutan.sql");
    assert.match(m, /CREATE UNIQUE INDEX "pemeriksaan_lanjutan_dari_uq" ON "pemeriksaan" USING btree \("lanjutan_dari"\) WHERE "pemeriksaan"\."lanjutan_dari" IS NOT NULL/);
  });
});

// ---------- 5. Foto jelas vs terpotong ----------

describe("7B sisa 5: penjelasan menyebut foto yang jelas dan foto yang terpotong", () => {
  const cari = (bukti_retur: string, status: PengamatanFoto["pencarian"][number]["status"], yang_tampak: string) => ({
    nama: "Tutup botol",
    bukti_retur,
    status,
    yang_tampak,
    cek_sudut: "-",
  });
  it("kosong jelas di B2, terpotong di B3: tidak ada, dan keduanya disebut", () => {
    const h = gabungPencarian(
      "Tutup botol",
      [cari("B2", "tempatnya_terlihat_kosong", "mulut botol terbuka"), cari("B3", "tidak_dapat_dipastikan", "bagian atas terpotong")],
      "B1",
      ["B2", "B3"],
    );
    assert.equal(h.hasil, "berbeda");
    assert.match(h.keterangan, /Foto yang jelas menunjukkan tempatnya kosong: B2 \(mulut botol terbuka\)/);
    assert.match(h.keterangan, /Foto yang terpotong atau tidak jelas: B3 \(bagian atas terpotong\); foto ini tidak membatalkan foto yang jelas/);
  });
  it("tanpa foto terpotong, penjelasan tidak menyebut foto terpotong", () => {
    const h = gabungPencarian("Tutup botol", [cari("B2", "tempatnya_terlihat_kosong", "mulut botol terbuka")], "B1", ["B2"]);
    assert.doesNotMatch(h.keterangan, /terpotong/);
  });
});

// ---------- Mode tiruan tidak bisa aktif di produksi ----------

describe("7B sisa: mode AI tiruan tidak pernah aktif di produksi", () => {
  it("NODE_ENV production selalu mematikan mode tiruan, apa pun isi SANGGAH_AI_TIRUAN", () => {
    for (const v of ["1", "true", " 1", "yes", undefined]) {
      assert.equal(modeAiTiruan({ NODE_ENV: "production", SANGGAH_AI_TIRUAN: v }), false, String(v));
    }
  });
  it("semua jalur tiruan di server lewat modeAiTiruan", () => {
    const src = baca("src/lib/server/pemeriksaan-ai.ts") + baca("src/lib/server/kasus-repo.ts");
    assert.doesNotMatch(src, /SANGGAH_AI_TIRUAN/);
    assert.match(src, /if \(modeAiTiruan\(\)\) return buatKlienTiruan\(data, tiruan\);/);
    assert.equal((src.match(/buatKlienTiruan\(/g) ?? []).length, 1);
  });
});
