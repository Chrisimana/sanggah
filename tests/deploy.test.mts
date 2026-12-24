// Tahap 6B: kesiapan deploy. Semua tiruan, tanpa jaringan dan tanpa database sungguhan.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { kunciCronSah } from "../src/lib/kunci-cron";
import { jamDariCron, umurTerlamaJam, UMUR_HAPUS_MAKS_JAM } from "../src/lib/jadwal-bersih";
import { periksaVariabel, VARIABEL_WAJIB } from "../src/lib/cek-env";
import { susunOriginCors } from "../src/storage/cors";
import { alamatSitus } from "../src/lib/situs";
import { bersihkanKasusKedaluwarsa, hitungKasusKedaluwarsa, type DbPembersihan } from "../src/db/pembersihan";
import { konfigurasiDariEnv } from "../src/lib/agen/konfigurasi";
import { teksBatasAi } from "../src/lib/pesan-ai";

const RAHASIA = "r".repeat(20) + "ahasia-uji-cron-1234567890";

describe("kunci cron", () => {
  it("menolak tanpa header, kunci salah, dan format lain", () => {
    assert.equal(kunciCronSah(RAHASIA, null), false);
    assert.equal(kunciCronSah(RAHASIA, ""), false);
    assert.equal(kunciCronSah(RAHASIA, "Bearer salah"), false);
    assert.equal(kunciCronSah(RAHASIA, `Bearer ${RAHASIA}x`), false);
    assert.equal(kunciCronSah(RAHASIA, RAHASIA), false);
    assert.equal(kunciCronSah(RAHASIA, `Basic ${RAHASIA}`), false);
  });
  it("menolak semua permintaan bila CRON_SECRET kosong atau kurang dari 32 karakter", () => {
    assert.equal(kunciCronSah(undefined, "Bearer "), false);
    assert.equal(kunciCronSah("", "Bearer "), false);
    assert.equal(kunciCronSah("pendek", "Bearer pendek"), false);
  });
  it("menerima kunci yang benar", () => {
    assert.equal(kunciCronSah(RAHASIA, `Bearer ${RAHASIA}`), true);
  });
});

describe("cek variabel lingkungan", () => {
  it("menyebut nama variabel yang kosong tanpa mencetak nilai apa pun", () => {
    const env = { DATABASE_URL: "postgres://rahasia-db", GEMINI_API_KEY: "kunci-rahasia-gemini", CRON_SECRET: "abc123" };
    const pesan = periksaVariabel(env).join("\n");
    assert.match(pesan, /STORAGE_BUCKET/);
    assert.match(pesan, /CRON_SECRET terlalu pendek/);
    assert.doesNotMatch(pesan, /DATABASE_URL \(/);
    for (const nilai of Object.values(env)) assert.equal(pesan.includes(nilai), false);
  });
  it("tidak ada pesan bila semua wajib terisi", () => {
    const env = Object.fromEntries(VARIABEL_WAJIB.map((v) => [v.nama, v.nama === "CRON_SECRET" ? RAHASIA : "ada"]));
    assert.deepEqual(periksaVariabel(env), []);
  });
  it("memperingatkan rahasia berawalan NEXT_PUBLIC_ tanpa nilainya", () => {
    const pesan = periksaVariabel({ NEXT_PUBLIC_GEMINI_API_KEY: "bocor-123" }).join("\n");
    assert.match(pesan, /NEXT_PUBLIC_GEMINI_API_KEY/);
    assert.equal(pesan.includes("bocor-123"), false);
  });
});

describe("CORS bucket", () => {
  it("mempertahankan localhost:3000 dan menambah alamat produksi", () => {
    assert.deepEqual(susunOriginCors(["https://sanggah.vercel.app"]), {
      ok: true,
      origin: ["http://localhost:3000", "https://sanggah.vercel.app"],
    });
    const r = susunOriginCors(["https://a.vercel.app/", "https://a.vercel.app", "https://b.example.id", "--terapkan"]);
    assert.deepEqual(r, { ok: true, origin: ["http://localhost:3000", "https://a.vercel.app", "https://b.example.id"] });
  });
  it("menolak tanda bintang, http, path, dan argumen kosong", () => {
    for (const a of [[], ["*"], ["https://*.vercel.app"], ["http://sanggah.vercel.app"], ["https://a.vercel.app/kasus"], ["bukan alamat"], ["https://a.vercel.app?x=1"]]) {
      assert.equal(susunOriginCors(a).ok, false, JSON.stringify(a));
    }
  });
});

describe("alamat situs untuk pratinjau tautan", () => {
  it("SITUS_URL, lalu alamat produksi Vercel, lalu localhost", () => {
    assert.equal(alamatSitus({ SITUS_URL: "https://sanggah.id" }).origin, "https://sanggah.id");
    assert.equal(alamatSitus({ VERCEL_PROJECT_PRODUCTION_URL: "sanggah.vercel.app" }).origin, "https://sanggah.vercel.app");
    assert.equal(alamatSitus({ SITUS_URL: "bukan url", VERCEL_PROJECT_PRODUCTION_URL: "x.vercel.app" }).origin, "https://x.vercel.app");
    assert.equal(alamatSitus({}).origin, "http://localhost:3000");
  });
});

// ---------- Pembersihan dengan database dan bucket tiruan ----------

const dialek = new PgDialect();
const teks = (q: SQL) => dialek.sqlToQuery(q).sql.replace(/\s+/g, " ").trim();

function tiruan(opsi: { kasus: string[]; kunci: Record<string, string[]>; galatS3?: boolean }) {
  const ada = new Set(opsi.kasus);
  const jejak: string[] = [];
  const kueri: string[] = [];
  let terkunci: string[] = [];
  const tx = {
    async execute(q: SQL) {
      const s = teks(q);
      kueri.push(s);
      if (s.includes("FOR UPDATE SKIP LOCKED")) {
        terkunci = [...ada].slice(0, 50);
        jejak.push(`pilih ${terkunci.length}`);
        return { rows: terkunci.map((id) => ({ id })) };
      }
      if (s.startsWith("SELECT") && s.includes("kunci_objek")) {
        return { rows: terkunci.flatMap((id) => (opsi.kunci[id] ?? []).map((a) => ({ a, b: null }))) };
      }
      if (s.startsWith("DELETE")) {
        const hapus = terkunci.filter((id) => ada.has(id));
        jejak.push(`hapus baris ${hapus.length}`);
        return { rows: hapus.map((id) => ({ id })), hapus };
      }
      throw new Error(`kueri tak terduga: ${s}`);
    },
  };
  const db: DbPembersihan = {
    execute: tx.execute as DbPembersihan["execute"],
    async transaction(f) {
      // Transaksi tiruan: penghapusan baris baru berlaku bila fungsi selesai tanpa galat.
      const sebelum = new Set(ada);
      try {
        const n = await f({
          execute: (async (q: SQL) => {
            const r = (await tx.execute(q)) as { rows: Record<string, unknown>[]; hapus?: string[] };
            r.hapus?.forEach((id) => ada.delete(id));
            return r;
          }) as DbPembersihan["execute"],
        });
        return n;
      } catch (e) {
        ada.clear();
        sebelum.forEach((id) => ada.add(id));
        jejak.push("rollback");
        throw e;
      }
    },
  };
  const s3 = {
    async send(c: { input: { Delete?: { Objects?: { Key?: string }[] } } }) {
      const n = c.input.Delete?.Objects?.length ?? 0;
      jejak.push(`hapus objek ${n}`);
      return opsi.galatS3 ? { Errors: [{ Key: "x", Code: "InternalError" }] } : {};
    },
  };
  return { db, s3: s3 as never, jejak, kueri, ada };
}

describe("pembersihan kasus kedaluwarsa (tiruan)", () => {
  it("menghapus foto lebih dulu, lalu baris kasus", async () => {
    const t = tiruan({ kasus: ["k1", "k2"], kunci: { k1: ["bukti/k1/a.jpg", "bukti/k1/b.jpg"], k2: ["bukti/k2/a.jpg"] } });
    const h = await bersihkanKasusKedaluwarsa({ db: t.db, s3: t.s3, bucket: "sanggah-bukti" });
    assert.deepEqual(h, { kasus: 2, objekFoto: 3 });
    assert.deepEqual(t.jejak, ["pilih 2", "hapus objek 3", "hapus baris 2"]);
  });
  it("aman dipanggil dua kali: panggilan kedua tidak menghapus apa pun", async () => {
    const t = tiruan({ kasus: ["k1"], kunci: { k1: ["bukti/k1/a.jpg"] } });
    await bersihkanKasusKedaluwarsa({ db: t.db, s3: t.s3, bucket: "sanggah-bukti" });
    const kedua = await bersihkanKasusKedaluwarsa({ db: t.db, s3: t.s3, bucket: "sanggah-bukti" });
    assert.deepEqual(kedua, { kasus: 0, objekFoto: 0 });
  });
  it("bila bucket gagal menghapus, transaksi batal dan kasus tetap ada", async () => {
    const t = tiruan({ kasus: ["k1"], kunci: { k1: ["bukti/k1/a.jpg"] }, galatS3: true });
    await assert.rejects(bersihkanKasusKedaluwarsa({ db: t.db, s3: t.s3, bucket: "sanggah-bukti" }), /gagal dihapus/);
    assert.equal(t.ada.has("k1"), true);
    assert.equal(t.jejak.includes("hapus baris 1"), false);
  });
  it("tanpa kasus kedaluwarsa: tidak memanggil bucket", async () => {
    const t = tiruan({ kasus: [], kunci: {} });
    assert.deepEqual(await bersihkanKasusKedaluwarsa({ db: t.db, s3: t.s3, bucket: "sanggah-bukti" }), { kasus: 0, objekFoto: 0 });
    assert.deepEqual(t.jejak, ["pilih 0"]);
  });
  it("setiap kueri pilih dan hapus memuat contoh = false dan kedaluwarsa_pada < now()", async () => {
    const t = tiruan({ kasus: ["k1"], kunci: {} });
    await bersihkanKasusKedaluwarsa({ db: t.db, s3: t.s3, bucket: "sanggah-bukti" });
    const kasusQ = t.kueri.filter((q) => /FROM "kasus"/.test(q));
    assert.equal(kasusQ.length, 2);
    for (const q of kasusQ) {
      assert.match(q, /"kasus"\."contoh" = false/);
      assert.match(q, /"kasus"\."kedaluwarsa_pada" < now\(\)/);
    }
  });
  it("hitungan hanya membaca, tanpa DELETE atau UPDATE", async () => {
    let q = "";
    const db = { execute: async (s: SQL) => ((q = teks(s)), { rows: [{ kasus: 2, bukti: 5, objekFoto: 5, pemeriksaan: 1, keputusan: 0, log: 4, kasusContohIkut: 0 }] }) };
    const h = await hitungKasusKedaluwarsa(db as never);
    assert.equal(h.kasus, 2);
    assert.equal(h.kasusContohIkut, 0);
    assert.doesNotMatch(q, /\b(DELETE|UPDATE|INSERT|DROP|TRUNCATE)\b/i);
    assert.match(q, /"kasus"\."contoh" = false/);
  });
});

// ---------- Konfigurasi deploy ----------

const baca = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

describe("konfigurasi deploy", () => {
  it("vercel.json: region sin1 dan cron harian ke /api/bersihkan yang menjaga batas 48 jam", () => {
    const v = JSON.parse(baca("vercel.json"));
    assert.deepEqual(v.regions, ["sin1"]);
    assert.ok(v.crons.length >= 1);
    const jam: number[] = [];
    for (const c of v.crons) {
      assert.equal(c.path, "/api/bersihkan");
      const j = jamDariCron(c.schedule);
      assert.notEqual(j, null, `jadwal harian sederhana: ${c.schedule}`);
      jam.push(j!);
    }
    // Hobby: jalan kapan saja dalam jamnya dan tidak diulang. Tetap <= 48 jam walau satu putaran terlewat.
    assert.ok(umurTerlamaJam(jam) <= UMUR_HAPUS_MAKS_JAM, `umur terlama ${umurTerlamaJam(jam)} jam`);
    assert.ok(umurTerlamaJam(jam, 1) <= UMUR_HAPUS_MAKS_JAM, `umur terlama bila satu terlewat ${umurTerlamaJam(jam, 1)} jam`);
  });
  it("maxDuration paling tinggi 300 detik dan batas kerja pemeriksaan 270 detik", () => {
    for (const p of ["src/app/api/kasus/[id]/periksa/route.ts", "src/app/api/kasus/[id]/periksa/lanjut/route.ts", "src/app/api/bersihkan/route.ts"]) {
      const n = Number(/export const maxDuration = (\d+)/.exec(baca(p))?.[1]);
      assert.ok(n > 0 && n <= 300, p);
    }
    const cfg = konfigurasiDariEnv({});
    assert.equal(cfg.batasWaktuPekerjaanMs, 270_000);
    assert.ok(cfg.batasWaktuPekerjaanMs < 300_000);
  });
  it("build tidak menjalankan migrasi atau seed", () => {
    const pkg = JSON.parse(baca("package.json"));
    assert.equal(pkg.scripts.build, "next build");
    for (const kait of ["prebuild", "postbuild", "postinstall", "preinstall", "vercel-build"]) assert.equal(pkg.scripts[kait], undefined, kait);
    const v = JSON.parse(baca("vercel.json"));
    assert.equal(v.buildCommand, undefined);
    assert.equal(v.installCommand, undefined);
  });
  it("route cron memeriksa kunci untuk GET dan POST", () => {
    const r = baca("src/app/api/bersihkan/route.ts");
    assert.match(r, /export const GET = tangani/);
    assert.match(r, /export const POST = tangani/);
    assert.match(r, /kunciCronSah\(process\.env\.CRON_SECRET/);
    assert.doesNotMatch(r, /bersihkanKedaluwarsa\(/);
  });
  it("teks batas AI memakai angka dari konfigurasi", () => {
    assert.equal(
      teksBatasAi({ perSesi: 2, global: 50 }),
      "Pemeriksaan AI dibatasi 2 kali per hari untuk setiap pengunjung dan 50 kali per hari untuk semua pengunjung.",
    );
  });
});

describe("kasus kedaluwarsa tertutup walau cron belum berjalan", () => {
  it("syarat visibilitas dan syarat milik sesi memuat kedaluwarsa_pada > now()", () => {
    const repo = baca("src/lib/server/kasus-repo.ts");
    const terlihat = /export function syaratKasusTerlihat[\s\S]*?\n}/.exec(repo)?.[0] ?? "";
    assert.match(terlihat, /eq\(kasus\.sesiId, sesiId\), gt\(kasus\.kedaluwarsaPada, sql`now\(\)`\)/);
    const unggah = baca("src/lib/server/unggah.ts");
    const milik = /function syaratKasusMilik[\s\S]*?\n}/.exec(unggah)?.[0] ?? "";
    assert.match(milik, /gt\(schema\.kasus\.kedaluwarsaPada, sql`now\(\)`\)/);
  });
  it("halaman, berkas, dan pemeriksaan AI mencari kasus lewat cariBarisKasus atau ambilKasusUntuk", () => {
    for (const p of ["src/lib/server/berkas-repo.ts", "src/lib/server/pemeriksaan-ai.ts"]) {
      assert.match(baca(p), /cariBarisKasus\(|ambilKasusUntuk\(/, p);
    }
    assert.match(baca("src/lib/server/kasus-repo.ts"), /\.where\(and\(kunci, syaratKasusTerlihat\(sesiId\)\)\)/);
  });
});
