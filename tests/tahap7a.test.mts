// Tahap 7A: kasus asli tanpa data pribadi. Semua tiruan, tanpa jaringan dan tanpa database sungguhan.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import {
  deteksiKontak,
  isianKasusDisamarkan,
  kalimatDisamarkan,
  peringatanKontak,
  samarkanKontak,
  TEKS_DISAMARKAN,
} from "../src/lib/samarkan";
import { susunDataPesanan, type DataKasusAgen } from "../src/lib/agen/koordinator";
import { INSTRUKSI_PEMBACA_FOTO } from "../src/lib/agen/periksa-foto";
import { CATATAN_BIDANG_TUTUP } from "../src/lib/agen/bidang-tutup";
import {
  CATATAN_BERKAS_CONTOH,
  CATATAN_BERKAS_PENGGUNA,
  CATATAN_FOTO_RESI,
  catatanBerkas,
  LABEL_KASUS_CONTOH,
  LABEL_KASUS_PENGGUNA,
  labelKasus,
  TEKS_PERNYATAAN_DATA,
} from "../src/lib/label-kasus";
import { TEKS_PERSETUJUAN_AI } from "../src/lib/pesan-ai";
import {
  batasiKotak,
  bolehLanjut,
  gambarHasil,
  geserKotak,
  keRectPiksel,
  kotakDariSeret,
  modeUntukJenis,
  ubahUkuranKotak,
  UKURAN_MIN,
  type KonteksGambar,
  type Kotak,
} from "../src/components/unggah/tutup-foto";
import { hapusKasusPengguna, type DbPembersihan } from "../src/db/pembersihan";

const baca = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

// ---------- Penyamaran telepon dan email ----------

describe("penyamaran telepon dan email", () => {
  const disamarkan = [
    "0812-3456-7890",
    "081234567890",
    "0812 3456 789",
    "+62 812 3456 7890",
    "+6281234567890",
    "6281234567890",
    "0812.3456.7890",
    "(021) 555-1234",
    "021 5551234",
    "+62 21 5551234",
    "budi.santoso@mail.co.id",
    "Pembeli_99@contoh.com",
  ];
  for (const s of disamarkan) {
    it(`menyamarkan "${s}"`, () => {
      const h = samarkanKontak(`Hubungi ${s} ya.`);
      assert.equal(h.teks, `Hubungi ${TEKS_DISAMARKAN} ya.`);
      assert.equal(h.jumlah, 1);
    });
  }

  const tetap = [
    "Harga Rp150.000, dana Rp 1.250.000",
    "Dikirim 20/12/2026, retur 2026-12-21 pukul 14.30",
    "Nomor pesanan 241220ABCD1234",
    "Resi SPXID0123456789 sudah sampai",
    "Jumlah 3 pcs, ukuran 42",
    "Kode 08123456789012345 terlalu panjang",
    "Tahun 2026, 12 barang",
  ];
  for (const s of tetap) {
    it(`tidak mengubah "${s}"`, () => {
      assert.deepEqual(samarkanKontak(s), { teks: s, jumlah: 0 });
      assert.deepEqual(deteksiKontak(s), { telepon: false, email: false });
      assert.equal(peringatanKontak(s), null);
    });
  }

  it("menghitung beberapa bagian sekaligus dan tidak pernah menolak", () => {
    const h = samarkanKontak("WA 081234567890 atau email a@b.id, kantor (022) 1234-567");
    assert.equal(h.jumlah, 3);
    assert.doesNotMatch(h.teks, /\d{6,}|@/);
  });
  it("peringatan browser menyebut jenis yang terdeteksi", () => {
    assert.match(peringatanKontak("hub 081234567890")!, /nomor telepon\./);
    assert.match(peringatanKontak("a@b.id")!, /alamat email\./);
    assert.match(peringatanKontak("081234567890 a@b.id")!, /nomor telepon dan alamat email/);
    assert.match(peringatanKontak("a@b.id")!, /\[disamarkan\]/);
  });
  it("isian yang disamarkan dilaporkan ke seller; kasus contoh tidak", () => {
    const kasus = {
      contoh: false,
      pesanan: { produk: "Sepatu", varian: null, tuntutan: `Hubungi ${TEKS_DISAMARKAN}` } as never,
      alasanPembeli: "Tidak lengkap",
      klaimSeller: null,
      chat: [
        { dari: "Pembeli" as const, isi: `email ${TEKS_DISAMARKAN}`, waktu: null },
        { dari: "Seller" as const, isi: `wa ${TEKS_DISAMARKAN}`, waktu: null },
      ],
    };
    assert.deepEqual(isianKasusDisamarkan(kasus), ["tuntutan pembeli", "chat"]);
    assert.deepEqual(isianKasusDisamarkan({ ...kasus, contoh: true }), []);
    assert.match(kalimatDisamarkan(["chat"]), /^Nomor telepon atau email di chat sudah diganti menjadi \[disamarkan\]/);
  });
  it("server menyamarkan teks bebas dan chat sebelum validasi panjang, nomor pesanan tidak", () => {
    const aksi = baca("src/lib/server/aksi-kasus.ts");
    assert.match(aksi, /nomorPesanan: teksPolos\(/);
    for (const kolom of ["produk: teks(", "varian: opsional(", "alasanPembeli: teks(", "tuntutan: teks(", "klaimSeller: opsional(", "isi: teks("]) {
      assert.ok(aksi.includes(kolom), kolom);
    }
    assert.match(aksi, /samarkanKontak/);
  });
});

// ---------- Data ke AI ----------

function dataKasus(ubah: Partial<DataKasusAgen> = {}): DataKasusAgen {
  return {
    kategori: "tidak-lengkap",
    produk: "Botol minum",
    varian: "Biru",
    jumlah: 2,
    harga: 100_000,
    alasanPembeli: "Barang tidak lengkap",
    tuntutan: "Pengembalian dana",
    klaimSeller: null,
    chat: [{ dari: "pembeli", isi: "Tutupnya tidak ada." }],
    bukti: [{ nomor: 1, jenis: "packing", judul: "Foto packing", bisaDibaca: true }],
    ...ubah,
  };
}

describe("data yang dikirim ke AI", () => {
  it("tanpa nomor pesanan, judul berulang, dan tanggal", () => {
    const d = JSON.stringify(susunDataPesanan(dataKasus()));
    for (const kunci of ["nomor_pesanan", "nomorPesanan", "judul_kasus", "dikirim", "retur_diajukan", "paket_retur_diterima", "tanggal"]) {
      assert.ok(!d.includes(kunci), kunci);
    }
    assert.ok(!("judul" in susunDataPesanan(dataKasus())));
  });
  it("harga hanya untuk kategori jumlah barang atau dana yang salah", () => {
    assert.equal("harga" in susunDataPesanan(dataKasus()), false);
    assert.equal("harga" in susunDataPesanan(dataKasus({ kategori: "berbeda-dipakai" })), false);
    assert.equal(susunDataPesanan(dataKasus({ kategori: "jumlah-dana-salah" })).harga, 100_000);
    assert.equal("harga" in susunDataPesanan(dataKasus({ kategori: "jumlah-dana-salah", harga: null })), false);
  });
  it("chat dikirim tanpa waktu", () => {
    assert.deepEqual(susunDataPesanan(dataKasus()).chat, [{ dari: "pembeli", isi: "Tutupnya tidak ada." }]);
  });
  it("pemuat data agen tidak membaca nomor pesanan atau tanggal", () => {
    const s = baca("src/lib/server/pemeriksaan-ai.ts");
    const muat = s.slice(s.indexOf("async function muatDataAgen"), s.indexOf("async function muatDataAgen") + 2500);
    assert.doesNotMatch(muat, /nomorPesanan|tanggalDikirim|returDiajukan|paketReturDiterima/);
  });
  it("agen diberi tahu bidang hitam adalah penutup privasi", () => {
    assert.match(CATATAN_BIDANG_TUTUP, /hitam/i);
    assert.match(CATATAN_BIDANG_TUTUP, /privasi/i);
    assert.match(CATATAN_BIDANG_TUTUP, /resi/i);
    assert.ok(INSTRUKSI_PEMBACA_FOTO.includes(CATATAN_BIDANG_TUTUP));
    for (const p of ["src/lib/agen/koordinator.ts", "src/lib/agen/argumen.ts"]) assert.match(baca(p), /CATATAN_BIDANG_TUTUP/, p);
  });
});

// ---------- Label, persetujuan, dan pernyataan ----------

describe("label kasus dan teks persetujuan", () => {
  it("simulasi hanya untuk kasus contoh", () => {
    assert.equal(labelKasus(true), LABEL_KASUS_CONTOH);
    assert.equal(labelKasus(false), LABEL_KASUS_PENGGUNA);
    assert.match(LABEL_KASUS_CONTOH, /simulasi/i);
    assert.doesNotMatch(LABEL_KASUS_PENGGUNA, /simulasi/i);
    assert.equal(catatanBerkas(true), CATATAN_BERKAS_CONTOH);
    assert.equal(catatanBerkas(false), CATATAN_BERKAS_PENGGUNA);
    assert.match(CATATAN_BERKAS_PENGGUNA, /^Bukan dokumen resmi Shopee\./);
    assert.doesNotMatch(CATATAN_BERKAS_PENGGUNA, /simulasi/i);
  });
  it("teks persetujuan sesuai keputusan pemilik", () => {
    assert.equal(
      TEKS_PERSETUJUAN_AI,
      "Foto yang sudah ditutup dan isi kasus, kecuali nomor pesanan dan tanggal, dikirim ke layanan AI Google dan dapat dipakai untuk mengembangkan produk mereka. Jangan sertakan data pribadi pembeli.",
    );
  });
  it("pernyataan data dan catatan foto resi", () => {
    assert.match(TEKS_PERNYATAAN_DATA, /nama, alamat, nomor telepon, email/);
    assert.equal(CATATAN_FOTO_RESI, "Lampirkan foto resi lengkap langsung di Shopee.");
    assert.match(baca("src/app/kasus/[id]/berkas/page.tsx"), /CATATAN_FOTO_RESI/);
  });
  it("tidak ada lagi teks lama atau pita simulasi", () => {
    for (const p of ["src/components/unggah/pengunggah-foto.tsx", "src/app/kasus/baru/formulir-kasus.tsx", "src/app/layout.tsx"]) {
      const s = baca(p);
      assert.doesNotMatch(s, /data asli pembeli/, p);
      assert.doesNotMatch(s, /PitaSimulasi|konfirmasiSimulasi/, p);
    }
  });
  it("pengunggah tidak memakai nama berkas asli dan hanya satu berkas", () => {
    const s = baca("src/components/unggah/pengunggah-foto.tsx");
    assert.doesNotMatch(s, /\.name\b/);
    assert.doesNotMatch(s, /\bmultiple\b/);
    assert.match(s, /PenutupFoto/);
  });
});

// ---------- Alat penutup: geometri ----------

const k = (x: number, y: number, w: number, h: number): Kotak => ({ id: "a", x, y, w, h });

describe("geometri penutup foto", () => {
  it("label resi memakai mode buka, jenis lain mode tutup", () => {
    assert.equal(modeUntukJenis("label_resi"), "buka");
    for (const j of ["packing", "klaim_pembeli", "barang_retur"]) assert.equal(modeUntukJenis(j), "tutup");
  });
  it("kotak selalu di dalam foto dan tidak lebih kecil dari batas", () => {
    assert.deepEqual(batasiKotak(k(-0.2, 0.95, 0.5, 0.2)), { id: "a", x: 0, y: 0.8, w: 0.5, h: 0.2 });
    const kecil = batasiKotak(k(0.5, 0.5, 0, 0.001));
    assert.equal(kecil.w, UKURAN_MIN);
    assert.equal(kecil.h, UKURAN_MIN);
    assert.deepEqual(geserKotak(k(0.8, 0.8, 0.3, 0.1), 0.5, 0.5), { id: "a", x: 0.7, y: 0.9, w: 0.3, h: 0.1 });
  });
  it("ubah ukuran menjaga sudut kiri atas dan tetap di dalam foto", () => {
    const u = ubahUkuranKotak(k(0.6, 0.6, 0.2, 0.2), 0.5, -0.5);
    assert.equal(u.x, 0.6);
    assert.equal(u.y, 0.6);
    assert.ok(Math.abs(u.w - 0.4) < 1e-9);
    assert.equal(u.h, UKURAN_MIN);
  });
  it("seret ke arah mana pun menghasilkan kotak yang sama", () => {
    assert.deepEqual(kotakDariSeret("a", 0.7, 0.6, 0.2, 0.1), kotakDariSeret("a", 0.2, 0.1, 0.7, 0.6));
  });
  it("penutup dibulatkan ke luar, bukaan ke dalam", () => {
    const kk = k(0.105, 0.105, 0.3, 0.3);
    assert.deepEqual(keRectPiksel(kk, 100, 100, "luar"), { x: 10, y: 10, w: 31, h: 31 });
    assert.deepEqual(keRectPiksel(kk, 100, 100, "dalam"), { x: 11, y: 11, w: 29, h: 29 });
  });
  it("label resi tanpa bukaan tidak boleh diunggah, dengan alasan", () => {
    const r = bolehLanjut("buka", []);
    assert.equal(r.ok, false);
    assert.match((r as { alasan: string }).alasan, /nomor resi/);
    assert.equal(bolehLanjut("buka", [k(0.1, 0.1, 0.2, 0.1)]).ok, true);
    assert.equal(bolehLanjut("tutup", []).ok, true);
  });
});

// ---------- Alat penutup: piksel ----------

/** Kanvas tiruan RGBA. drawImage menyalin piksel dari kanvas tiruan lain berukuran sama. */
class KanvasTiruan implements KonteksGambar {
  data: Uint8ClampedArray;
  fillStyle: string | CanvasGradient | CanvasPattern = "#000000";
  constructor(
    readonly w: number,
    readonly h: number,
    isi?: (x: number, y: number) => number,
  ) {
    this.data = new Uint8ClampedArray(w * h * 4);
    if (isi) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) this.set(x, y, isi(x, y));
  }
  set(x: number, y: number, v: number) {
    const i = (y * this.w + x) * 4;
    this.data[i] = this.data[i + 1] = this.data[i + 2] = v;
    this.data[i + 3] = 255;
  }
  get(x: number, y: number) {
    return this.data[(y * this.w + x) * 4];
  }
  fillRect(x: number, y: number, w: number, h: number) {
    assert.equal(this.fillStyle, "#000000");
    for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) this.set(xx, yy, 0);
  }
  drawImage(sumber: CanvasImageSource, ...p: number[]) {
    const s = sumber as unknown as KanvasTiruan;
    const [sx, sy, sw, sh] = p.length === 8 ? p : [0, 0, this.w, this.h];
    for (let yy = sy; yy < sy + sh; yy++) for (let xx = sx; xx < sx + sw; xx++) this.set(xx, yy, s.get(xx, yy));
  }
}

describe("piksel hasil penutup", () => {
  const W = 40;
  const H = 30;
  const sumber = new KanvasTiruan(W, H, () => 200);

  it("mode tutup: piksel di dalam penutup hitam, di luar tetap", () => {
    const c = new KanvasTiruan(W, H);
    const penutup = k(0.25, 0.2, 0.5, 0.3);
    gambarHasil(c, sumber as never, "tutup", [penutup], W, H);
    const r = keRectPiksel(penutup, W, H, "luar");
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const dalam = x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
        assert.equal(c.get(x, y), dalam ? 0 : 200, `${x},${y}`);
      }
  });
  it("mode buka: hanya bukaan yang terlihat, sisanya hitam", () => {
    const c = new KanvasTiruan(W, H);
    const bukaan = [k(0.1, 0.1, 0.3, 0.2), k(0.6, 0.7, 0.2, 0.2)];
    gambarHasil(c, sumber as never, "buka", bukaan, W, H);
    const rect = bukaan.map((b) => keRectPiksel(b, W, H, "dalam"));
    let terbuka = 0;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const dalam = rect.some((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h);
        assert.equal(c.get(x, y), dalam ? 200 : 0, `${x},${y}`);
        if (dalam) terbuka++;
      }
    assert.ok(terbuka > 0);
  });
  it("mode buka tanpa bukaan: seluruh foto hitam", () => {
    const c = new KanvasTiruan(W, H, () => 255);
    gambarHasil(c, sumber as never, "buka", [], W, H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) assert.equal(c.get(x, y), 0);
  });
});

// ---------- Hapus kasus ----------

const dialek = new PgDialect();
const teks = (q: SQL) => dialek.sqlToQuery(q).sql.replace(/\s+/g, " ").trim();

function tiruanHapus(opsi: { milik: boolean; berjalan?: boolean; kunci?: string[]; galatS3?: boolean }) {
  const jejak: string[] = [];
  const kueri: string[] = [];
  const exec = async (q: SQL) => {
    const s = teks(q);
    kueri.push(s);
    if (s.includes("FOR UPDATE")) return { rows: opsi.milik ? [{ id: "k1" }] : [] };
    if (s.includes('FROM "pemeriksaan"')) return { rows: opsi.berjalan ? [{ ada: 1 }] : [] };
    if (s.includes("kunci_objek")) return { rows: (opsi.kunci ?? []).map((a) => ({ a, b: null })) };
    if (s.startsWith("DELETE")) {
      jejak.push("hapus baris");
      return { rows: [] };
    }
    throw new Error(`kueri tak terduga: ${s}`);
  };
  const db: DbPembersihan = {
    execute: exec as DbPembersihan["execute"],
    async transaction(f) {
      try {
        return await f({ execute: exec as DbPembersihan["execute"] });
      } catch (e) {
        jejak.push("rollback");
        throw e;
      }
    },
  };
  const s3 = {
    async send(c: { input: { Delete?: { Objects?: { Key?: string }[] } } }) {
      jejak.push(`hapus objek ${c.input.Delete?.Objects?.length ?? 0}`);
      return opsi.galatS3 ? { Errors: [{ Key: "x" }] } : {};
    },
  };
  const jalankan = () => hapusKasusPengguna({ db, s3: s3 as never, bucket: "sanggah-bukti", kasusId: "k1", sesiId: "s1" });
  return { jalankan, jejak, kueri };
}

describe("hapus kasus ini sekarang (tiruan)", () => {
  it("menghapus foto lebih dulu, lalu baris kasus", async () => {
    const t = tiruanHapus({ milik: true, kunci: ["bukti/k1/a", "bukti/k1/b"] });
    assert.equal(await t.jalankan(), "dihapus");
    assert.deepEqual(t.jejak, ["hapus objek 2", "hapus baris"]);
  });
  it("kasus orang lain, contoh, atau kedaluwarsa: tidak_ada, tanpa menghapus apa pun", async () => {
    const t = tiruanHapus({ milik: false, kunci: ["x"] });
    assert.equal(await t.jalankan(), "tidak_ada");
    assert.deepEqual(t.jejak, []);
    const kunci = t.kueri[0];
    assert.match(kunci, /"kasus"\."sesi_id" = \$\d/);
    assert.match(kunci, /"kasus"\."contoh" = false/);
    assert.match(kunci, /"kasus"\."kedaluwarsa_pada" > now\(\)/);
  });
  it("pemeriksaan atau uji argumen berjalan: ditolak tanpa menghapus", async () => {
    const t = tiruanHapus({ milik: true, berjalan: true, kunci: ["x"] });
    assert.equal(await t.jalankan(), "berjalan");
    assert.deepEqual(t.jejak, []);
    const q = t.kueri.find((s) => s.includes('FROM "pemeriksaan"'))!;
    assert.match(q, /status_argumen" = 'berjalan'/);
    assert.match(q, /diperbarui_pada" > now\(\) - make_interval/);
  });
  it("galat bucket membatalkan transaksi; baris tidak dihapus", async () => {
    const t = tiruanHapus({ milik: true, kunci: ["x"], galatS3: true });
    await assert.rejects(t.jalankan(), /gagal dihapus/);
    assert.equal(t.jejak.includes("hapus baris"), false);
    assert.equal(t.jejak.at(-1), "rollback");
  });
  it("route memeriksa Origin dan sesi", () => {
    const r = baca("src/app/api/kasus/[id]/route.ts");
    assert.match(r, /originSah\(req\)/);
    assert.match(r, /ambilSesiId\(\)/);
    assert.match(r, /status: 409/);
  });
});

// ---------- Pembersihan kecil dan migrasi ----------

describe("pembersihan kecil dan migrasi 0005", () => {
  it("kasus baru memicu pembersihan kecil lewat after() dengan batas kecil", () => {
    const aksi = baca("src/lib/server/aksi-kasus.ts");
    assert.match(aksi, /after\(bersihkanKecil\)/);
    assert.match(aksi, /BATAS_BERSIH_KECIL = \{ batch: 5, putaran: 1 \}/);
  });
  it("migrasi 0005 hanya mengganti kasus_pemilik_cek dan menambah kolom", () => {
    const m = baca("drizzle/0005_kasus_asli.sql");
    const drop = m.match(/DROP CONSTRAINT "[^"]+"/g) ?? [];
    assert.deepEqual(drop, ['DROP CONSTRAINT "kasus_pemilik_cek"']);
    assert.match(m, /ADD COLUMN "pernyataan_data_pada"/);
    assert.match(m, /"konfirmasi_simulasi_pada" IS NOT NULL OR "kasus"\."pernyataan_data_pada" IS NOT NULL/);
    assert.doesNotMatch(m, /\b(DROP TABLE|DROP TRIGGER|TRUNCATE|DELETE)\b/i);
  });
});

// ---------- Teks alat penutup (perbaikan tampilan) ----------
import { kalimatJumlah, LABEL_TAMBAH, PETUNJUK_SINGKAT } from "../src/components/unggah/tutup-foto";

describe("teks alat penutup", () => {
  it("petunjuk satu kalimat per mode", () => {
    assert.equal(PETUNJUK_SINGKAT.buka, "Tarik kotak di atas nomor resi untuk membukanya. Bagian lain akan hitam di hasil akhir.");
    assert.match(PETUNJUK_SINGKAT.tutup, /^Tarik kotak di atas nama, alamat, nomor telepon, barcode, atau wajah untuk menutupnya\./);
  });
  it("label tombol tambah", () => {
    assert.deepEqual(LABEL_TAMBAH, { buka: "Buka bagian lain", tutup: "Tambah penutup" });
  });
  it("status berisi jumlah dan langkah berikutnya", () => {
    assert.equal(kalimatJumlah("buka", 1), "1 bagian terbuka. Tarik lagi untuk membuka bagian lain.");
    assert.equal(kalimatJumlah("buka", 0), "Seluruh foto tertutup. Tarik kotak di atas nomor resi.");
    assert.equal(kalimatJumlah("tutup", 2), "2 bagian tertutup. Tarik lagi untuk menutup bagian lain.");
    assert.equal(kalimatJumlah("tutup", 0), "Belum ada bagian yang ditutup.");
  });
});
