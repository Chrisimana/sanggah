/**
 * Tes tahap 6A: kasus contoh mengikuti alur dan aturan agen asli. Data contoh dilewatkan ke validator
 * Pembela dan Penguji yang sama dengan jawaban model, tanpa jaringan.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { JENIS_ILUSTRASI, JUDUL_LANGKAH_CONTOH, kasusContoh } from "../src/data/kasus-contoh";
import { JUDUL_ALAT } from "../src/lib/agen/koordinator";
import { validasiPembela, validasiPenguji, type MasukanArgumen } from "../src/lib/agen/argumen";
import { SARAN_AKHIR, terapkanAturanPacking } from "../src/lib/agen/syarat";
import { memakaiIstilahKekuatan } from "../src/lib/catatan-pembela";
import type { KasusContoh } from "../src/lib/types";
import { namaBukti, sudahTermuat } from "../src/lib/nama-bukti";
import { ringkasCelah, teksTombolSetujui } from "../src/lib/keputusan";
import { sqlHasilContoh } from "../src/db/kasus-contoh-sql";

const nomor = (id: string) => Number(id.slice(1));

function masukan(k: KasusContoh): MasukanArgumen {
  return {
    kategori: k.kategori,
    produk: k.pesanan.produk,
    jumlahPesanan: k.pesanan.jumlah,
    alasanPembeli: k.alasanPembeli,
    tuntutan: k.pesanan.tuntutan,
    klaimSeller: k.klaimSeller,
    chat: k.chat.map((c) => ({ dari: c.dari === "Pembeli" ? "pembeli" : "seller", isi: c.isi })),
    bukti: k.bukti.map((b) => ({ nomor: nomor(b.id), jenis: JENIS_ILUSTRASI[b.ilustrasi], judul: b.judul })),
    temuan: k.bukti.map((b) => ({
      nomor: nomor(b.id),
      kualitas: b.kualitas === "Buram" ? "kurang_jelas" : "jelas",
      terlihat: b.keterangan,
      tidakPasti: "-",
    })),
    perbandingan: k.perbandingan.map((p) => ({
      jenis: p.jenis,
      hal: p.hal,
      hasil: p.hasil,
      awal: p.buktiAwal ? nomor(p.buktiAwal) : null,
      retur: p.buktiRetur ? nomor(p.buktiRetur) : null,
      keterangan: p.keterangan,
    })),
    syarat: k.syarat.map((s) => ({ ...s, bukti: s.bukti.map(nomor) })),
    arah: k.arah,
    kekuatanKoordinator: k.kekuatanKoordinator,
  };
}

const HARAPAN: Record<string, { arah: string; koordinator: string; akhir: string }> = {
  "sim-0412": { arah: "mendukung", koordinator: "Kuat", akhir: "Kuat" },
  "sim-0587": { arah: "mendukung", koordinator: "Perlu bukti", akhir: "Perlu bukti" },
  "sim-0633": { arah: "bertentangan", koordinator: "Lemah", akhir: "Lemah" },
};

for (const k of kasusContoh) {
  test(`${k.id}: argumen Pembela lolos validator agen asli`, () => {
    const m = masukan(k);
    const v = validasiPembela(
      { ada_argumen: k.pembela.length > 0, argumen: k.pembela.map((a) => ({ isi: a.isi, bukti: a.bukti })), catatan: k.catatanPembela },
      m,
    );
    assert.ok(v.ok, v.ok ? "" : v.galat.join(" | "));
    assert.deepEqual(v.data.argumen.map((a) => a.kode), k.pembela.map((a) => a.kode));
  });

  test(`${k.id}: bantahan Penguji lolos validator agen asli tanpa diturunkan sistem`, () => {
    const m = masukan(k);
    const pembela = { argumen: k.pembela.map((a) => ({ kode: a.kode, isi: a.isi, bukti: a.bukti.map(nomor) })), catatan: k.catatanPembela };
    const v = validasiPenguji(
      {
        bantahan: k.bantahan.map((b) => ({
          kode: b.kode,
          celah: b.celah,
          status: b.status,
          alasan: b.penilaian,
          bukti: b.bukti,
          syarat_kurang: b.syaratKurang,
        })),
        risiko: k.risiko,
      },
      m,
      pembela,
    );
    assert.ok(v.ok, v.ok ? "" : v.galat.join(" | "));
    for (const b of v.data.bantahan) assert.equal(b.diturunkan, false, `${b.kode} diturunkan sistem`);
  });

  test(`${k.id}: arah, kekuatan, dan saran dihitung kode sesuai harapan`, () => {
    const h = HARAPAN[k.id];
    assert.equal(k.arah, h.arah);
    assert.equal(k.kekuatanKoordinator, h.koordinator);
    assert.equal(k.kekuatan, h.akhir);
    assert.ok(SARAN_AKHIR[k.kekuatan]);
    assert.match(k.alasan, /^Arah temuan /);
    assert.match(k.alasan, /Status syarat: /);
  });

  test(`${k.id}: tujuh langkah agen asli berurutan, selesai, dengan judul alat yang sama`, () => {
    const alat = k.rencana.map((l) => l.alat);
    assert.deepEqual(alat, ["susun_rencana", "ambil_pesanan", "cari_kebijakan", "periksa_foto", "nilai_syarat", "susun_argumen", "uji_argumen"]);
    for (const l of k.rencana) {
      assert.equal(l.judul, JUDUL_ALAT[l.alat]);
      assert.equal(l.status, "Selesai");
      assert.ok(l.hasil.length > 0);
      assert.ok(l.detikSelesai > l.detikMulai);
    }
    assert.match(k.rencana[3].hasil, /simulasi/);
  });

  test(`${k.id}: setiap argumen punya bantahan dengan celah, penilaian, dan status`, () => {
    const pembela = k.argumen.filter((a) => a.pihak === "Pembela");
    assert.ok(pembela.length > 0);
    for (const a of pembela) {
      const b = k.argumen.find((x) => x.pihak === "Penguji" && x.id === a.id);
      assert.ok(b, `${a.id} tanpa bantahan`);
      assert.ok(b.celah && b.celah.length > 20);
      assert.ok(b.isi.length > 20);
      assert.ok(b.statusUji);
    }
  });

  test(`${k.id}: klaim seller terisi, data bukti konsisten, dan catatan tanpa istilah kekuatan`, () => {
    assert.ok(k.klaimSeller.trim().length > 0 && k.klaimSeller.length <= 200);
    assert.equal(memakaiIstilahKekuatan(k.catatanPembela), false);
    const ada = new Set(k.bukti.map((b) => b.id));
    const rujukan = [
      ...k.syarat.flatMap((s) => s.bukti),
      ...k.argumen.flatMap((a) => a.bukti),
      ...k.perbandingan.flatMap((p) => [p.buktiAwal, p.buktiRetur].filter((x) => x !== null)),
    ];
    for (const b of rujukan) assert.ok(ada.has(b), `${b} tidak ada`);
    for (const s of k.syarat) if (s.status === "Kurang") assert.equal(s.bukti.length, 0, `${s.idSyarat} Kurang memuat bukti`);
    const jenis = new Map(k.bukti.map((b) => [nomor(b.id), JENIS_ILUSTRASI[b.ilustrasi]] as const));
    const packing = terapkanAturanPacking(k.kategori, k.syarat.map((s) => ({ ...s, bukti: s.bukti.map(nomor) })), jenis);
    assert.deepEqual(packing.diubah, [], "foto packing memenuhi syarat paket retur");
    const semua = JSON.stringify(k);
    assert.doesNotMatch(semua, /\bhilang\b|tidak dikembalikan|menipu|bohong|curang/i);
  });
}

test("judul langkah contoh sama dengan JUDUL_ALAT agen asli", () => {
  assert.deepEqual(JUDUL_LANGKAH_CONTOH, JUDUL_ALAT);
});

// ---------- Tampilan tahap 6A ----------

test("namaBukti tidak mengulang jenis yang sudah ada di judul", () => {
  assert.equal(namaBukti("packing", "Foto packing saat dikirim"), "Foto packing saat dikirim");
  assert.equal(namaBukti("packing", "Foto packing"), "Foto packing");
  assert.equal(namaBukti("packing", "  foto PACKING  "), "foto PACKING");
  assert.equal(namaBukti("barang_retur", "Isi paket dijajarkan"), "Barang retur: Isi paket dijajarkan");
  assert.equal(namaBukti("label_resi", ""), "Label resi");
  assert.equal(sudahTermuat("Foto packing saat dikirim", "Foto packing saat dikirim."), true);
  assert.equal(sudahTermuat("Foto packing", "Botol lengkap dengan tutup."), false);
});

test("tombol setujui tanpa argumen tidak menulis 0 argumen", () => {
  assert.equal(teksTombolSetujui(false, 0), "Tetap setujui tanpa argumen");
  assert.equal(teksTombolSetujui(true, 0), "Setujui tanpa argumen");
  assert.equal(teksTombolSetujui(false, 2), "Tetap setujui dengan 2 argumen");
});

test("ringkasCelah memakai kalimat pertama dan memotong yang terlalu panjang", () => {
  assert.deepEqual(ringkasCelah("Kalimat satu. Kalimat dua?"), { ringkas: "Kalimat satu.", terpotong: true });
  assert.deepEqual(ringkasCelah("Hanya satu kalimat."), { ringkas: "Hanya satu kalimat.", terpotong: false });
  const panjang = ringkasCelah("kata ".repeat(60).trim());
  assert.ok(panjang.terpotong && panjang.ringkas.endsWith("…") && panjang.ringkas.length <= 161);
});

test("SQL kasus contoh hanya menambah, aman dijalankan ulang, dan meng-escape teks", () => {
  for (const k of kasusContoh) {
    const s = sqlHasilContoh(k, "sekarang");
    assert.doesNotMatch(s, /\b(DELETE|DROP|TRUNCATE|ALTER)\b/i);
    assert.equal((s.match(/\bUPDATE\b/g) ?? []).length, 1);
    assert.match(s, /UPDATE kasus SET klaim_seller = [^]*? AND klaim_seller IS NULL/);
    assert.doesNotMatch(s, /\b(keputusan|keputusan_argumen)\b/);
    assert.match(s, /NOT EXISTS \(\s*SELECT 1 FROM pemeriksaan x/);
    assert.equal((s.match(/INSERT INTO argumen \(/g) ?? []).length, k.argumen.length);
    assert.equal((s.match(/INSERT INTO hasil_syarat \(/g) ?? []).length, k.syarat.length);
    assert.ok(sqlHasilContoh(k, "data").includes(`'${k.mulai}'::timestamptz`));
  }
  const kutip = sqlHasilContoh({ ...kasusContoh[0], klaimSeller: "Tutup 'botol' ; DROP TABLE x" }, "sekarang");
  assert.match(kutip, /'Tutup ''botol'' ; DROP TABLE x'/);
});
