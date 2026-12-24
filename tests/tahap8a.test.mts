/**
 * Tahap 8A: kasus contoh dengan foto dan hasil AI asli. Tanpa jaringan dan tanpa database.
 * - Label kasus dan berkas: kasus contoh asli berbeda dari simulasi; pemanggilan lama (satu argumen) tidak berubah.
 * - Skema database uji hanya di luar produksi, dengan nama yang dicek ketat.
 * - Berkas yang disusun (foto statis, src/data/kasus-asli.ts, SQL data dan SQL mundur) sama persis dengan yang disusun
 *   ulang dari salinan hasil uji yang dipatok sha256, jadi tidak ada yang diubah tangan.
 * - SQL data hanya INSERT dengan guard; SQL mundur hanya menghapus tiga kasus contoh asli.
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { CATATAN_TIM_CADANGAN, KASUS_ASLI, kasusAsliDariSlug } from "../src/data/kasus-asli";
import { skemaUjiDariEnv } from "../src/db/klien";
import {
  catatanBerkas,
  CATATAN_BERKAS_CONTOH,
  CATATAN_BERKAS_CONTOH_ASLI,
  CATATAN_BERKAS_PENGGUNA,
  labelKasus,
  LABEL_KASUS_CONTOH,
  LABEL_KASUS_CONTOH_ASLI,
  LABEL_KASUS_PENGGUNA,
} from "../src/lib/label-kasus";
import { BERKAS_CUPLIKAN, BERKAS_DATA, BERKAS_SQL_ISI, BERKAS_SQL_MUNDUR, isiBerkasCuplikan, isiBerkasData, susunSemua, ukuranWebp } from "../scripts/db-contoh-asli.mjs";
import { CUPLIKAN_BERANDA } from "../src/data/cuplikan-beranda";
import { pisahIsiBantahan } from "../src/lib/isi-bantahan";
import { KEPALA_SQL_ISI, KEPALA_SQL_MUNDUR, sqlIsi, sqlMundur } from "../scripts/contoh-asli/susun";

const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
/** Nilai kolom tersusun: polos, atau dibungkus dengan tipenya ({ j, v }). */
const nilai = (x: unknown) => (x && typeof x === "object" && "v" in x ? (x as { v: unknown }).v : x);

describe("label kasus contoh asli", () => {
  it("pemanggilan lama tetap sama; asli punya label sendiri", () => {
    assert.equal(labelKasus(true), LABEL_KASUS_CONTOH);
    assert.equal(labelKasus(false), LABEL_KASUS_PENGGUNA);
    assert.equal(labelKasus(true, "simulasi"), LABEL_KASUS_CONTOH);
    assert.equal(labelKasus(true, "asli"), LABEL_KASUS_CONTOH_ASLI);
    assert.equal(labelKasus(false, "asli"), LABEL_KASUS_PENGGUNA);
    assert.equal(catatanBerkas(true), CATATAN_BERKAS_CONTOH);
    assert.equal(catatanBerkas(false), CATATAN_BERKAS_PENGGUNA);
    assert.equal(catatanBerkas(true, "asli"), CATATAN_BERKAS_CONTOH_ASLI);
    assert.ok(!/simulasi/i.test(LABEL_KASUS_CONTOH_ASLI) && !/simulasi/i.test(CATATAN_BERKAS_CONTOH_ASLI));
  });
});

describe("migrasi 0007", () => {
  it("terdaftar sesudah 0006 dan isinya sama dengan yang diuji ROLLBACK", () => {
    const jurnal = JSON.parse(readFileSync("drizzle/meta/_journal.json", "utf8")) as { entries: { idx: number; tag: string }[] };
    assert.deepEqual(jurnal.entries.slice(6).map((e) => e.tag), ["0006_tahap7b_log_lanjutan", "0007_contoh_hasil_asli"]);
    assert.equal(sha(readFileSync("drizzle/0007_contoh_hasil_asli.sql")), "6a1f43f47bd9139c7b0b972b469461f4308c29c2be7889e3855e18ce49cd3095");
  });
});

describe("skema database uji", () => {
  it("hanya di luar produksi dan dengan nama uji_...", () => {
    assert.equal(skemaUjiDariEnv({}), null);
    assert.equal(skemaUjiDariEnv({ SANGGAH_DB_SKEMA_UJI: "uji_contoh_asli_x1", NODE_ENV: "development" }), "uji_contoh_asli_x1");
    assert.equal(skemaUjiDariEnv({ SANGGAH_DB_SKEMA_UJI: "uji_contoh_asli_x1", NODE_ENV: "production" }), null);
    for (const salah of ["public", "uji_", 'uji_a"; DROP', "UJI_A", "uji_a-b"]) {
      assert.throws(() => skemaUjiDariEnv({ SANGGAH_DB_SKEMA_UJI: salah, NODE_ENV: "development" }));
    }
  });
});

describe("kasus contoh asli: berkas tersusun", () => {
  const kasus = susunSemua();

  it("tiga kasus dengan slug dan judul yang disetujui, tanpa kode K", () => {
    assert.deepEqual(
      KASUS_ASLI.map((k) => [k.slug, k.judul]),
      [
        ["tutup-botol-hilang", "Tutup dan sedotan botol tidak kembali"],
        ["tutup-botol-terlepas", "Tutup botol terlepas, tetapi ada"],
        ["botol-berbeda", "Botol yang kembali bukan yang dikirim"],
      ],
    );
    assert.ok(KASUS_ASLI.every((k) => k.catatanTim === CATATAN_TIM_CADANGAN));
    assert.equal(kasusAsliDariSlug("tidak-ada"), null);
    const semua = readFileSync(BERKAS_SQL_ISI, "utf8") + readFileSync(BERKAS_DATA, "utf8");
    assert.ok(!/\bK0[148]\b/.test(semua), "kode kasus uji tidak boleh ikut ke data");
  });

  it("foto statis sama dengan daftar (sha256 dan ukuran) dan berupa WebP", () => {
    for (const k of KASUS_ASLI) {
      for (const f of k.foto) {
        const isi = readFileSync(`public${f.berkas}`);
        assert.equal(isi.byteLength, f.ukuran, f.berkas);
        assert.equal(sha(isi), f.sha256, f.berkas);
        assert.equal(isi.subarray(0, 4).toString("latin1"), "RIFF");
        assert.equal(isi.subarray(8, 12).toString("latin1"), "WEBP");
      }
    }
  });

  it("berkas data dan SQL sama persis dengan susunan ulang dari salinan hasil uji", () => {
    assert.equal(readFileSync(BERKAS_DATA, "utf8"), isiBerkasData(kasus));
    assert.equal(readFileSync(BERKAS_SQL_ISI, "utf8"), `${KEPALA_SQL_ISI}\nBEGIN;\n\n${sqlIsi(kasus)}\nCOMMIT;\n`);
    assert.equal(readFileSync(BERKAS_SQL_MUNDUR, "utf8"), `${KEPALA_SQL_MUNDUR}\nBEGIN;\n${sqlMundur(kasus)}COMMIT;\n`);
  });

  it("SQL data hanya INSERT dengan guard; SQL mundur hanya menghapus kasus contoh asli", () => {
    const isi = sqlIsi(kasus);
    assert.match(isi, /RAISE EXCEPTION 'Kasus contoh asli sudah ada/);
    const perintah = isi
      .split(/;\s*\n/)
      .map((s) => s.replace(/^\s*--.*$/gm, "").trim())
      .filter(Boolean)
      .map((s) => s.split(/\s+/)[0].toUpperCase());
    assert.ok(perintah.every((p) => p === "INSERT" || p === "DO" || p === "END"), [...new Set(perintah)].join(","));
    assert.ok(!/\b(UPDATE|DELETE|DROP|TRUNCATE|ALTER)\b/.test(isi.replace(/'(?:[^']|'')*'/g, "''")));
    assert.equal(
      sqlMundur(kasus).trim(),
      "DELETE FROM kasus WHERE contoh AND jenis_contoh = 'asli' AND slug IN ('tutup-botol-hilang', 'tutup-botol-terlepas', 'botol-berbeda');",
    );
  });

  it("pemeriksaan asli tanpa sesi, selesai, bertanda hasil contoh asli; foto tanpa kunci bucket", () => {
    for (const k of kasus) {
      const p = k.baris.filter((b) => b.tabel === "pemeriksaan");
      assert.equal(p.length, 1);
      assert.equal(nilai(p[0].kolom.sesi_id), null);
      assert.equal(nilai(p[0].kolom.hasil_contoh_asli), true);
      assert.equal(nilai(p[0].kolom.status), "selesai");
      assert.equal(nilai(p[0].kolom.status_argumen), "selesai");
      for (const b of k.baris.filter((x) => x.tabel === "bukti")) {
        assert.equal(nilai(b.kolom.kunci_objek), null);
        assert.match(String(nilai(b.kolom.berkas_statis)), /^\/kasus-asli\/[a-z0-9-]{1,40}\.webp$/);
      }
    }
  });
});

describe("8B: cuplikan beranda dan teks contoh", () => {
  const kasus = susunSemua();
  it("cuplikan beranda sama persis dengan susunan ulang dari sumber", () => {
    assert.equal(readFileSync(BERKAS_CUPLIKAN, "utf8"), isiBerkasCuplikan(kasus));
  });
  it("teks Pembela dan Penguji sama dengan baris argumen sumber, tanpa disunting", () => {
    const k = kasus.find((x) => x.sumber.slug === CUPLIKAN_BERANDA.slug)!;
    const argumen = k.baris.filter((b) => b.tabel === "argumen").map((b) => b.kolom);
    const isi = (pihak: string) => argumen.find((a) => nilai(a.pihak) === pihak && nilai(a.kode) === "P1")!.isi;
    assert.equal(CUPLIKAN_BERANDA.pembela.isi, nilai(isi("pembela")));
    assert.equal(CUPLIKAN_BERANDA.penguji.isi, nilai(isi("penguji")));
    const b = pisahIsiBantahan(CUPLIKAN_BERANDA.penguji.isi);
    assert.ok(b.celah && b.penilaian && b.celah.length > 20 && b.penilaian.length > 20);
    assert.equal(CUPLIKAN_BERANDA.judul, "Tutup dan sedotan botol tidak kembali");
  });
  it("foto sebelum dan sesudah: packing dan barang retur, ukuran sesuai berkas", () => {
    assert.equal(CUPLIKAN_BERANDA.fotoSebelum.jenis, "packing");
    assert.equal(CUPLIKAN_BERANDA.fotoSesudah.jenis, "barang_retur");
    for (const f of [CUPLIKAN_BERANDA.fotoSebelum, CUPLIKAN_BERANDA.fotoSesudah]) {
      const u = ukuranWebp(readFileSync(`public${f.berkas}`));
      assert.deepEqual([u.lebar, u.tinggi], [f.lebar, f.tinggi]);
    }
  });
  it("teks yang menyebut semua kasus contoh sebagai data simulasi sudah diganti", () => {
    for (const f of ["src/components/situs/footer.tsx", "src/app/kasus/page.tsx", "src/app/privasi/page.tsx", "src/lib/situs.ts", "src/lib/pesan-ai.ts"]) {
      const t = readFileSync(f, "utf8");
      assert.doesNotMatch(t, /Kasus contoh (memakai|adalah) data simulasi|Hasilnya simulasi tetap|Kasus contoh tidak memakai AI\./, f);
    }
    assert.match(readFileSync("src/components/situs/footer.tsx", "utf8"), /Kasus contoh asli memakai foto dan jawaban AI sungguhan/);
  });
});
