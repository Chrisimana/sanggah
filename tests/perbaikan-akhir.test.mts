// Perbaikan setelah tahap 7A: pembersih kasus uji, lint, ringkasan privasi, teks bantuan, dan tata letak dialog
// penutup di ponsel. Tanpa jaringan dan tanpa database.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { bacaSisa, buatPembersih, idKasusDariUrl, pasangPenghentian, tulisSisa } from "../scripts/uji-tampilan/pembersih.mjs";
import { TEKS_PERSETUJUAN_AI, teksBatasAi } from "../src/lib/pesan-ai";

const baca = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const ID1 = "11111111-2222-4333-8444-555555555555";
const ID2 = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

describe("pembersih kasus uji", () => {
  it("mengambil ID kasus dari URL langkah foto dan menolak yang tidak sah", () => {
    assert.equal(idKasusDariUrl(`http://localhost:3000/kasus/baru?kasus=${ID1}`), ID1);
    assert.equal(idKasusDariUrl("http://localhost:3000/kasus/baru?kasus=bukan-id"), null);
    assert.equal(idKasusDariUrl("http://localhost:3000/kasus/baru"), null);
    assert.equal(idKasusDariUrl("bukan url"), null);
  });

  it("menghapus semua kasus yang tercatat, sekali saja", async () => {
    const dihapus: string[] = [];
    const p = buatPembersih({ hapus: async (id) => (dihapus.push(id), "dihapus"), cetak: () => {} });
    p.catat(ID1);
    p.catat(ID2);
    p.catat(ID1);
    const h = await p.bersihkan();
    assert.deepEqual(dihapus, [ID1, ID2]);
    assert.deepEqual(h.gagal, []);
    assert.deepEqual(p.sisa(), []);
    await p.bersihkan();
    assert.equal(dihapus.length, 2);
  });

  it("kasus yang sudah dihapus lewat tombol tidak dihapus lagi", async () => {
    const dihapus: string[] = [];
    const p = buatPembersih({ hapus: async (id) => (dihapus.push(id), "dihapus"), cetak: () => {} });
    p.catat(ID1);
    p.lepas(ID1);
    await p.bersihkan();
    assert.deepEqual(dihapus, []);
  });

  it("mencetak ID bila penghapusan gagal dan tetap mencoba kasus lain", async () => {
    const cetakan: string[] = [];
    const dihapus: string[] = [];
    const p = buatPembersih({
      hapus: async (id) => {
        if (id === ID1) throw new Error("HTTP 500");
        dihapus.push(id);
        return "dihapus";
      },
      cetak: (t) => cetakan.push(t),
    });
    p.catat(ID1);
    p.catat(ID2);
    const h = await p.bersihkan();
    assert.deepEqual(h.gagal, [ID1]);
    assert.deepEqual(dihapus, [ID2]);
    assert.equal(cetakan.length, 1);
    assert.match(cetakan[0], new RegExp(ID1));
    assert.deepEqual(p.sisa(), [ID1]);
  });

  it("panggilan bersamaan (finally dan Ctrl+C) tidak menghapus dua kali", async () => {
    let n = 0;
    const p = buatPembersih({ hapus: async () => (n++, await new Promise((r) => setTimeout(r, 10)), "dihapus"), cetak: () => {} });
    p.catat(ID1);
    await Promise.all([p.bersihkan(), p.bersihkan()]);
    assert.equal(n, 1);
  });

  it("menolak ID yang tidak sah saat dicatat", () => {
    const p = buatPembersih({ hapus: async () => "dihapus" });
    assert.throws(() => p.catat("x"));
  });

  it("SIGINT dan SIGTERM menjalankan pembersihan lalu keluar dengan kode 130", async () => {
    for (const sinyal of ["SIGINT", "SIGTERM"]) {
      const proses = new EventEmitter();
      let dibersihkan = 0;
      const kode = await new Promise<number>((selesai) => {
        pasangPenghentian(proses, async () => void dibersihkan++, selesai);
        proses.emit(sinyal, sinyal);
        proses.emit(sinyal, sinyal);
      });
      assert.equal(kode, 130);
      assert.equal(dibersihkan, 1);
    }
  });

  it("berkas sisa: dicatat begitu kasus terbuat, dikosongkan setelah terhapus", async () => {
    const berkas = join(mkdtempSync(join(tmpdir(), "uji-sisa-")), "sisa.json");
    const p = buatPembersih({ hapus: async () => "dihapus", cetak: () => {}, simpan: (d) => tulisSisa(berkas, d) });
    p.catat(ID1);
    assert.deepEqual(bacaSisa(berkas), [{ id: ID1 }]);
    p.catat(ID1, { cookie: { name: "sanggah_sesi", value: "x" } });
    assert.deepEqual(bacaSisa(berkas), [{ id: ID1, cookie: { name: "sanggah_sesi", value: "x" } }]);
    await p.bersihkan();
    assert.equal(existsSync(berkas), false);
  });

  it("berkas sisa: penghapusan yang gagal tetap tercatat untuk putaran berikutnya", async () => {
    const berkas = join(mkdtempSync(join(tmpdir(), "uji-sisa-")), "sisa.json");
    const p = buatPembersih({ hapus: async () => Promise.reject(new Error("HTTP 500")), cetak: () => {}, simpan: (d) => tulisSisa(berkas, d) });
    p.catat(ID2);
    await p.bersihkan();
    assert.deepEqual(bacaSisa(berkas).map((e) => e.id), [ID2]);
  });

  it("berkas sisa yang rusak atau berisi ID tidak sah dianggap kosong", () => {
    const dir = mkdtempSync(join(tmpdir(), "uji-sisa-"));
    const rusak = join(dir, "rusak.json");
    writeFileSync(rusak, "{bukan json");
    assert.deepEqual(bacaSisa(rusak), []);
    const asing = join(dir, "asing.json");
    writeFileSync(asing, JSON.stringify([{ id: "x" }, { id: ID1 }]));
    assert.deepEqual(bacaSisa(asing), [{ id: ID1 }]);
    assert.deepEqual(bacaSisa(join(dir, "tidak-ada.json")), []);
  });

  it("skrip uji tampilan mencatat ID sebelum langkah lain dan membersihkan di finally", () => {
    const s = baca("scripts/uji-tampilan/jalankan.mjs");
    const catat = s.indexOf("pembersih.catat(kasusId)");
    assert.ok(catat > 0);
    assert.ok(catat < s.indexOf("const tautan"), "ID dicatat sebelum langkah uji berikutnya");
    assert.match(s, /finally \{\s+const \{ terhapus, gagal \} = await pembersih\.bersihkan\(\);/);
    assert.match(s, /pasangPenghentian\(process,/);
    assert.match(s, /const sisaLama = bacaSisa\(BERKAS_SISA\);/);
    assert.ok(s.indexOf("bacaSisa(BERKAS_SISA)") < s.indexOf("nomorPesanan"), "sisa lama dihapus sebelum kasus baru dibuat");
    assert.match(baca("package.json"), /"uji:tampilan": "node scripts\/uji-tampilan\/jalankan\.mjs"/);
  });
});

describe("lint", () => {
  it(".github/modernize diabaikan, aturan untuk kode proyek tidak dimatikan", () => {
    const s = baca("eslint.config.mjs");
    assert.match(s, /"\.github\/modernize\/\*\*"/);
    assert.doesNotMatch(s, /rules\s*:/);
  });
});

describe("ringkasan privasi", () => {
  const s = baca("src/app/privasi/page.tsx");
  const ringkasan = s.slice(s.indexOf("data-ringkasan-privasi"), s.indexOf("</dl>"));

  it("memisahkan yang tidak keluar dari perangkat, yang tidak dikirim ke Google, dan nomor telepon/email", () => {
    const j1 = ringkasan.indexOf('judul="Tidak pernah keluar dari perangkat Anda"');
    const j2 = ringkasan.indexOf('judul="Disimpan di Sanggah, tidak dikirim ke Google"');
    const j3 = ringkasan.indexOf('judul="Nomor telepon dan email"');
    assert.ok(j1 > 0 && j2 > j1 && j3 > j2, "urutan tiga kelompok");
    const p1 = ringkasan.slice(j1, j2);
    const p2 = ringkasan.slice(j2, j3);
    const p3 = ringkasan.slice(j3, ringkasan.indexOf("judul=", j3 + 10)).replace(/\s+/g, " ");
    assert.match(p1, /foto asli/i);
    assert.match(p1, /nama berkas/);
    assert.doesNotMatch(p1, /nomor pesanan|telepon/);
    assert.match(p2, /nomor pesanan/i);
    assert.match(p2, /tanggal/);
    assert.match(p3, /sampai ke server/i);
    assert.match(p3, /\[disamarkan\]/);
    assert.match(p3, /sebelum masuk database/);
    assert.match(p3, /sebelum dikirim ke Google/);
  });

  it("tidak lagi memakai kelompok gabungan 'Yang tidak dikirim'", () => {
    assert.doesNotMatch(s, /Yang tidak dikirim/);
  });
});

describe("teks bantuan sesuai kode", () => {
  it("formulir: penyamaran sebelum masuk database, nomor pesanan tidak diubah, dihapus paling lambat 48 jam", () => {
    const s = baca("src/app/kasus/baru/formulir-kasus.tsx").replace(/\s+/g, " ");
    assert.match(s, /diganti \[disamarkan\] sebelum masuk database; nomor pesanan tidak diubah/);
    assert.match(s, /dihapus paling lambat 48 jam/);
    assert.doesNotMatch(s, /disamarkan saat disimpan/);
  });

  it("halaman kasus baru tidak lagi menyebut kasus 'tersimpan selama 24 jam'", () => {
    const s = baca("src/app/kasus/baru/page.tsx");
    assert.match(s, /bisa dibuka selama 24 jam, lalu dihapus paling lambat 48 jam/);
    assert.doesNotMatch(s, /tersimpan selama 24 jam/);
  });

  it("pengunggah: metadata 'seperti lokasi' dan nomor resi sebagai petunjuk", () => {
    const s = baca("src/components/unggah/pengunggah-foto.tsx");
    assert.match(s, /tanpa metadata seperti lokasi/);
    assert.match(s, /buka bagian nomor resi saja/);
    assert.doesNotMatch(s, /Anda hanya membuka bagian nomor resi/);
  });

  it("batas pemeriksaan AI di Ruang sidang mengikuti konfigurasi server, tidak ditulis mati", () => {
    const s = baca("src/components/ruang-sidang/pemeriksaan-ai.tsx");
    assert.doesNotMatch(s, /Batas 2 pemeriksaan/);
    assert.match(s, /\{kasus\.batasPeriksaHarian\}/);
    assert.match(baca("src/lib/server/kasus-repo.ts"), /batasPeriksaHarian: batasPemeriksaanDariEnv\(process\.env\)\.perSesi/);
    assert.match(teksBatasAi({ perSesi: 1, global: 50 }), /1/);
  });
});

describe("teks persetujuan AI (izin pemilik)", () => {
  it("menyebut foto yang sudah ditutup dan bahwa nomor pesanan serta tanggal tidak dikirim", () => {
    assert.equal(
      TEKS_PERSETUJUAN_AI,
      "Foto yang sudah ditutup dan isi kasus, kecuali nomor pesanan dan tanggal, dikirim ke layanan AI Google dan dapat dipakai untuk mengembangkan produk mereka. Jangan sertakan data pribadi pembeli.",
    );
  });

  it("centang tidak tercentang dari awal dan wajib untuk tombol Periksa bukti", () => {
    const s = baca("src/components/ruang-sidang/pemeriksaan-ai.tsx");
    assert.match(s, /const \[setuju, setSetuju\] = useState\(false\);/);
    assert.match(s, /const bisa = jumlahFoto > 0 && setuju && !sedang;/);
    assert.match(s, /disabled=\{!bisa\}/);
    assert.doesNotMatch(s, /defaultChecked/);
  });

  it("server tetap menolak pemeriksaan tanpa persetujuan", () => {
    assert.match(baca("src/app/api/kasus/[id]/periksa/route.ts"), /z\.object\(\{ persetujuan: z\.literal\(true\) \}\)/);
    assert.match(baca("src/lib/server/pemeriksaan-ai.ts"), /if \(!persetujuan\) throw new GalatPengguna/);
  });

  it("teks lama tidak dikutip lagi di kode atau tes", () => {
    const lama = "Foto dan isi kasus dikirim ke layanan AI Google";
    for (const p of ["src/lib/pesan-ai.ts", "tests/tahap7a.test.mts", "src/components/ruang-sidang/pemeriksaan-ai.tsx"]) {
      assert.ok(!baca(p).includes(lama), p);
    }
  });

  // CLAUDE.md adalah catatan lokal yang diabaikan Git, jadi tidak ada di clone repositori.
  const adaClaudeMd = existsSync(new URL("../CLAUDE.md", import.meta.url));
  it(
    "teks lama tidak dikutip lagi di CLAUDE.md",
    { skip: adaClaudeMd ? false : "CLAUDE.md tidak ada (berkas lokal yang diabaikan Git, tidak ikut di clone)" },
    () => {
      assert.ok(!baca("CLAUDE.md").includes("Foto dan isi kasus dikirim ke layanan AI Google"));
    },
  );
});

describe("dialog penutup di ponsel", () => {
  const css = baca("src/app/globals.css");
  const s = baca("src/components/unggah/penutup-foto.tsx");

  it("varian layar ringkas, lapang, dan mendatar saling melengkapi", () => {
    assert.match(css, /@custom-variant ringkas \(@media not all and \(min-width: 40rem\) and \(min-height: 32rem\)\);/);
    assert.match(css, /@custom-variant lapang \(@media \(width >= 40rem\) and \(height >= 32rem\)\);/);
    assert.match(css, /@custom-variant mendatar \(@media \(orientation: landscape\) and \(height < 32rem\)\);/);
  });

  it("di ponsel dialog setinggi layar terlihat (dvh) dengan area aman, foto mengisi sisa ruang", () => {
    assert.match(s, /ringkas:h-dvh/);
    assert.match(s, /env\(safe-area-inset-top\)/);
    assert.match(s, /env\(safe-area-inset-bottom\)/);
    assert.match(s, /ringkas:flex-1 ringkas:items-center ringkas:justify-center ringkas:\[container-type:size\]/);
    assert.match(s, /ringkas:w-\[min\(100cqw,calc\(100cqh\*var\(--rasio\)\)\)\]/);
  });

  it("di layar ringkas hanya foto yang menyusut; teks dan tombol tidak (tidak saling menimpa)", () => {
    assert.match(s, /const KOLOM_KANAN = "ringkas:shrink-0 mendatar:col-start-2";/);
    const kanan = (s.match(/KOLOM_KANAN\)/g) ?? []).length;
    assert.ok(kanan >= 8, `semua elemen non-foto memakai KOLOM_KANAN (${kanan})`);
  });

  it("halaman di belakang dikunci selama dialog terbuka dan dipulihkan sesudahnya", () => {
    assert.match(s, /html\.style\.overflow = "hidden";/);
    assert.match(s, /html\.style\.overflow = semula;/);
    assert.match(s, /overscroll-contain/);
  });

  it("area foto menolak gulir sentuh (touch-none), sisanya tidak", () => {
    assert.match(s, /className="absolute inset-0 cursor-crosshair touch-none"/);
    assert.equal((s.match(/touch-none/g) ?? []).length, 1);
  });
});
