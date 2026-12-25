// Uji tampilan kasus contoh asli dan "Coba periksa sendiri dengan foto ini" (tahap 8A), tanpa panggilan Google.
//
// Data uji hanya ada di SKEMA POSTGRES SEMENTARA (uji_contoh_asli_<waktu>), tidak pernah di skema public yang dibaca
// situs online. Skrip ini:
// 1. menghapus sisa putaran yang dimatikan paksa (skema uji_contoh_asli_* beserta objek bucket miliknya);
// 2. membuat skema uji (struktur public, kasus contoh simulasi, lalu SQL data tiga kasus asli);
// 3. menjalankan server dev SENDIRI di port 3100 dengan SANGGAH_DB_SKEMA_UJI=<skema> dan SANGGAH_AI_TIRUAN=1;
// 4. menguji di Edge: daftar (urutan dan label), Ruang sidang (label, tanggal, model, catatan tim, foto statis, teks AI
//    sama persis dengan isi database uji, yang sudah dibuktikan sama dengan sumber oleh db-contoh-asli --periksa),
//    Riwayat, keputusan di dua sesi, berkas banding, tidak bisa dihapus atau diperiksa, salinan (centang wajib, klik
//    ganda, dua permintaan bersamaan, batas sesi, pemeriksaan AI tiruan, hapus), tangkapan layar 375 dan 1440 px;
// 5. di akhir (juga saat gagal atau Ctrl+C): mematikan server dev miliknya, menghapus objek bucket milik skema uji,
//    DROP SCHEMA, dan memeriksa isi kasus asli di skema public (sejak tahap 8B sudah ada) tidak berubah oleh uji.
//
//   node scripts/uji-tampilan/contoh-asli.mjs --folder uji-ai/<folder>
// Port 3100 harus kosong. Dijalankan dengan node, bukan tsx.
import { spawn, execFileSync } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import puppeteer from "puppeteer-core";
import { rata, teksAiKasus } from "./teks-ai.mjs";
import { pantauCsp } from "./pantau-csp.mjs";
import { buatPenghapusObjek, buatSkemaUji, bukaDb, daftarSkemaUji, hapusSkemaUji, kunciObjekSkema } from "./skema-uji.mjs";

const PROYEK = fileURLToPath(new URL("../..", import.meta.url));
const { values: opsi } = parseArgs({
  options: {
    port: { type: "string", default: "3100" },
    edge: { type: "string", default: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" },
    folder: { type: "string", default: `uji-ai/${new Date().toISOString().slice(0, 10)}_contoh-asli_tangkapan` },
  },
});
const BASE = `http://localhost:${opsi.port}`;
const T = `${PROYEK}${opsi.folder}`;
mkdirSync(T, { recursive: true });
const SKEMA = `uji_contoh_asli_${Date.now().toString(36)}`;
const BERKAS_SISA = join(tmpdir(), "sanggah-uji-contoh-asli-sisa.json");
const SLUG = ["tutup-botol-hilang", "tutup-botol-terlepas", "botol-berbeda"];
const JUDUL = {
  "tutup-botol-hilang": "Tutup dan sedotan botol tidak kembali",
  "tutup-botol-terlepas": "Tutup botol terlepas, tetapi ada",
  "botol-berbeda": "Botol yang kembali bukan yang dikirim",
};
const CATATAN_TIM = "Saat hasil ini dibuat, model foto utama sengaja dibatasi, jadi model cadangan yang membaca foto.";

const hasil = [];
const cek = (n, ok, info = "") => {
  hasil.push({ n, ok: !!ok, info });
  console.log(`${ok ? "LULUS" : "GAGAL"}  ${n}${info ? `  (${info})` : ""}`);
};
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const VP = {
  375: { width: 375, height: 812, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
  1440: { width: 1440, height: 900, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
};

const pool = bukaDb(PROYEK);
const objek = buatPenghapusObjek(PROYEK);
const q = async (teks, p = []) => (await pool.query(teks, p)).rows;
const qs = async (teks, p = []) => {
  if (!/^uji_[a-z0-9_]+$/.test(SKEMA)) throw new Error("skema");
  return q(teks.replaceAll("{s}", `"${SKEMA}"`), p);
};

let server = null;
let browser = null;
let selesaiBersih = false;

async function matikanServer() {
  if (!server?.pid) return;
  try {
    execFileSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
  } catch {
    /* sudah mati */
  }
  server = null;
}

async function bersihkan() {
  if (selesaiBersih) return;
  selesaiBersih = true;
  await browser?.close().catch(() => {});
  await matikanServer();
  try {
    const n = await hapusSkemaUji(pool, SKEMA, objek.hapus);
    console.log(`Skema uji ${SKEMA} dihapus (${n} objek bucket dihapus).`);
    rmSync(BERKAS_SISA, { force: true });
  } catch (e) {
    console.error(`SKEMA UJI BELUM TERHAPUS: ${SKEMA} (${e.message}). Jalankan skrip ini lagi untuk membersihkannya.`);
  }
}
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, async () => {
    await bersihkan();
    process.exit(130);
  });
}

// 1. Sisa putaran sebelumnya.
const sisaLama = new Set([...(existsSync(BERKAS_SISA) ? JSON.parse(readFileSync(BERKAS_SISA, "utf8")).skema ?? [] : []), ...(await daftarSkemaUji(pool)).filter((n) => n.startsWith("uji_contoh_asli_"))]);
for (const n of sisaLama) {
  const k = await hapusSkemaUji(pool, n, objek.hapus);
  console.log(`Sisa putaran sebelumnya dibersihkan: ${n} (${k} objek)`);
}

// Sidik isi public untuk kasus contoh asli dan semua baris turunannya, ditambah salinan di public. Uji ini tidak boleh
// mengubahnya: semua tulis terjadi di skema uji. Hanya membaca.
const publikSidik = async () => {
  const r = await q(`WITH k AS (SELECT id FROM public.kasus WHERE slug = ANY($1) OR jenis_contoh = 'asli'),
    p AS (SELECT id FROM public.pemeriksaan WHERE kasus_id IN (SELECT id FROM k))
    SELECT (SELECT count(*) FROM k)::int AS kasus,
      (SELECT count(*) FROM public.kasus WHERE disalin_dari IN (SELECT id FROM k))::int AS salinan,
      md5(concat_ws('|',
        (SELECT string_agg(md5(t::text), ',' ORDER BY t.id) FROM public.kasus t WHERE id IN (SELECT id FROM k)),
        (SELECT string_agg(md5(t::text), ',' ORDER BY t.id) FROM public.bukti t WHERE kasus_id IN (SELECT id FROM k)),
        (SELECT string_agg(md5(t::text), ',' ORDER BY t.id) FROM public.pemeriksaan t WHERE id IN (SELECT id FROM p)),
        (SELECT string_agg(md5(t::text), ',' ORDER BY t.id) FROM public.langkah_agen t WHERE pemeriksaan_id IN (SELECT id FROM p)),
        (SELECT string_agg(md5(t::text), ',' ORDER BY t.id) FROM public.argumen t WHERE pemeriksaan_id IN (SELECT id FROM p)),
        (SELECT string_agg(md5(t::text), ',' ORDER BY t.id) FROM public.hasil_syarat t WHERE pemeriksaan_id IN (SELECT id FROM p)),
        (SELECT count(*)::text FROM public.keputusan WHERE pemeriksaan_id IN (SELECT id FROM p)),
        (SELECT count(*)::text FROM public.log_aktivitas WHERE kasus_id IN (SELECT id FROM k)))) AS sidik`, [SLUG]);
  return r[0];
};
const sidikAwal = await publikSidik();

try {
  // 2. Skema uji.
  cek("sebelum uji: sidik isi kasus asli di public dicatat (hanya baca)", sidikAwal.kasus === 3 || sidikAwal.kasus === 0, `${sidikAwal.kasus} kasus, ${sidikAwal.salinan} salinan`);
  writeFileSync(BERKAS_SISA, JSON.stringify({ skema: [SKEMA] }));
  await buatSkemaUji(pool, SKEMA, `${PROYEK}scripts/sql/tahap8b-kasus-contoh-asli.sql`);
  const isiSkema = await qs("SELECT jenis_contoh::text AS j, count(*)::int AS n FROM {s}.kasus GROUP BY 1 ORDER BY 1");
  cek("skema uji dibuat: 3 kasus asli dan kasus contoh simulasi tersalin", JSON.stringify(isiSkema).includes('"asli","n":3') && JSON.stringify(isiSkema).includes('"simulasi"'), JSON.stringify(isiSkema));
  try {
    execFileSync(process.execPath, ["--env-file=.env.local", "--conditions=react-server", "--import", "tsx", "scripts/db-contoh-asli.mts", "--periksa", "--skema", SKEMA], { cwd: PROYEK, stdio: "pipe" });
    cek("isi skema uji sama dengan sumber (db-contoh-asli --periksa --skema)", true);
  } catch (e) {
    cek("isi skema uji sama dengan sumber (db-contoh-asli --periksa --skema)", false, rata(e.stdout?.toString()).slice(0, 300));
  }

  // 3. Server dev sendiri.
  const log = createWriteStream(`${T}/server-dev.log`);
  server = spawn(process.execPath, [`${PROYEK}node_modules/next/dist/bin/next`, "dev", "-p", opsi.port], {
    cwd: PROYEK,
    env: { ...process.env, SANGGAH_DB_SKEMA_UJI: SKEMA, SANGGAH_AI_TIRUAN: "1", NODE_ENV: "development" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.pipe(log);
  server.stderr.pipe(log);
  let siap = false;
  for (let i = 0; i < 120 && !siap; i++) {
    await tidur(1000);
    siap = await fetch(`${BASE}/privasi`).then((r) => r.ok, () => false);
  }
  if (!siap) throw new Error("server dev uji tidak siap dalam 120 detik");

  browser = await puppeteer.launch({ executablePath: opsi.edge, headless: true, args: ["--no-first-run"] });
  const galatJs = [];
  const galatCsp = [];
  pantauCsp(browser, galatCsp);
  const halaman = async () => {
    const ktk = await browser.createBrowserContext();
    const p = await ktk.newPage();
    p.on("pageerror", (e) => galatJs.push(e.message));
    return { ktk, p };
  };
  const { p: A } = await halaman();

  // 4a. Daftar kasus.
  for (const w of [1440, 375]) {
    await A.setViewport(VP[w]);
    const r = await A.goto(`${BASE}/kasus`, { waitUntil: "networkidle2" });
    const d = await A.evaluate(() => ({
      judul: [...document.querySelectorAll("main h2")].map((h) => h.textContent.trim()),
      asli: [...document.querySelectorAll("[data-daftar-contoh-asli] tbody th")].map((t) => t.innerText),
      teks: document.body.innerText,
      gulirSamping: document.documentElement.scrollWidth > window.innerWidth,
    }));
    const iA = d.judul.indexOf("Kasus contoh dengan hasil AI asli");
    const iM = d.judul.indexOf("Kasus Anda");
    const iS = d.judul.indexOf("Kasus contoh simulasi");
    cek(`${w}: daftar: urutan asli, Kasus Anda, simulasi`, r.status() === 200 && iA === 0 && iM > iA && iS > iM, d.judul.join(" | "));
    cek(`${w}: daftar: tiga judul kasus asli`, SLUG.every((s) => d.asli.some((t) => t.includes(JUDUL[s]))) && d.asli.length === 3);
    cek(`${w}: daftar: kode kasus uji (K01/K04/K08) tidak tampil`, !/\bK0[148]\b/.test(d.teks));
    cek(`${w}: daftar: tanpa gulir samping`, !d.gulirSamping);
    await A.screenshot({ path: `${T}/daftar-${w}.png`, fullPage: true });
  }

  // 4b. Ruang sidang tiap kasus asli: label, keterangan, foto statis, teks AI sama dengan database uji.
  const idKasus = {};
  for (const slug of SLUG) {
    const harap = await teksAiKasus(q, SKEMA, slug);
    idKasus[slug] = harap.id;
    const { teks: teksAi, langkah } = harap;
    const p = { model_foto: harap.modelFoto };
    for (const w of [1440, 375]) {
      await A.setViewport(VP[w]);
      const r = await A.goto(`${BASE}/kasus/${slug}`, { waitUntil: "networkidle2" });
      await A.waitForFunction(() => [...document.images].every((i) => i.complete), { timeout: 30_000 }).catch(() => {});
      const d = await A.evaluate(() => ({
        teks: document.body.innerText,
        label: document.querySelector("header p span")?.textContent ?? "",
        info: !!document.querySelector("[data-info-contoh-asli]"),
        tanggal: document.querySelector("[data-tanggal-asli]")?.textContent ?? "",
        model: document.querySelector("[data-model-foto-asli]")?.textContent ?? "",
        tim: document.querySelector("[data-catatan-tim]")?.textContent ?? "",
        foto: [...document.querySelectorAll("section[aria-labelledby=\"panel-bukti\"] img")].map((i) => ({ src: i.getAttribute("src"), lebar: i.naturalWidth })),
        tombol: [...document.querySelectorAll("button")].map((b) => b.textContent.trim()),
        coba: !!document.querySelector("[data-coba-periksa-sendiri]"),
        gulirSamping: document.documentElement.scrollWidth > window.innerWidth,
      }));
      const teks = rata(d.teks);
      cek(`${w} ${slug}: HTTP 200, label "Kasus contoh, hasil AI asli"`, r.status() === 200 && d.label === "Kasus contoh, hasil AI asli", d.label);
      cek(`${w} ${slug}: keterangan hasil AI asli, asal foto dan data`, d.info && teks.includes("Foto milik tim Sanggah. Data pesanan buatan untuk contoh."));
      const harapTanggal = harap.tanggal;
      cek(`${w} ${slug}: tanggal pemeriksaan asli dan model foto`, rata(d.tanggal) === `${harapTanggal} WIB` && d.model === `${p.model_foto} (model cadangan)`, `${d.tanggal} | ${d.model}`);
      cek(`${w} ${slug}: catatan tim terpisah dari jawaban AI`, rata(d.tim) === `Catatan tim Sanggah: ${CATATAN_TIM}`);
      cek(`${w} ${slug}: foto statis tampil`, d.foto.length >= 3 && d.foto.every((f) => f.src?.startsWith("/kasus-asli/") && f.lebar > 0), `${d.foto.length} foto`);
      cek(`${w} ${slug}: tanpa "Ilustrasi pengganti foto", "(jam simulasi)", dan kode K`, !teks.includes("Ilustrasi pengganti foto") && !teks.includes("jam simulasi") && !/\bK0[148]\b/.test(teks));
      cek(`${w} ${slug}: tidak ada tombol Periksa bukti atau Hapus kasus`, !d.tombol.some((t) => /^Periksa (bukti|ulang)|Hapus kasus/.test(t)) && d.coba);
      const hilang = teksAi.filter(([, t]) => !teks.includes(rata(t)));
      cek(`${w} ${slug}: ${teksAi.length} teks AI tampil sama persis dengan database`, hilang.length === 0, hilang.map(([n, t]) => `${n}: ${rata(t).slice(0, 70)}`).join(" || "));
      cek(`${w} ${slug}: tanpa gulir samping`, !d.gulirSamping);
      await A.screenshot({ path: `${T}/ruang-sidang-${slug}-${w}.png`, fullPage: true });
    }
    // Riwayat.
    await A.setViewport(VP[1440]);
    await A.goto(`${BASE}/riwayat?kasus=${slug}`, { waitUntil: "networkidle2" });
    const rw = rata(await A.evaluate(() => document.body.innerText));
    const hilangR = langkah.filter((l) => !rw.includes(rata(l.hasil)) || !rw.includes(rata(l.judul)));
    cek(`Riwayat ${slug}: label dan ${langkah.length} langkah agen (judul dan hasil) sama persis`, rw.includes("Kasus contoh, hasil AI asli") && hilangR.length === 0, hilangR.map((l) => rata(l.judul).slice(0, 50)).join(" | "));
    if (slug === "botol-berbeda") await A.screenshot({ path: `${T}/riwayat-${slug}-1440.png`, fullPage: true });
  }

  // 4c. Keputusan di dua sesi: A menyetujui K08, B menolak; masing-masing hanya melihat keputusannya sendiri.
  const PUTUSAN = 'section[aria-labelledby="judul-putusan"]';
  const slugK = "botol-berbeda";
  const klikTombol = (p, sel, teks) => p.evaluate((s, t) => [...document.querySelector(s).querySelectorAll("button")].find((b) => b.textContent.trim() === t).click(), sel, teks);
  await A.setViewport(VP[1440]);
  await A.goto(`${BASE}/kasus/${slugK}`, { waitUntil: "networkidle2" });
  await klikTombol(A, PUTUSAN, "Setujui");
  await A.waitForSelector(`${PUTUSAN} fieldset`);
  await A.$eval(`${PUTUSAN} form button[type=submit]`, (b) => b.click());
  await A.waitForFunction((s) => document.querySelector(s)?.innerText.includes("Disetujui seller"), { timeout: 60_000 }, PUTUSAN);
  cek("sesi A: Setujui tersimpan pada kasus asli", true);
  const { p: B } = await halaman();
  await B.setViewport(VP[375]);
  await B.goto(`${BASE}/kasus/${slugK}`, { waitUntil: "networkidle2" });
  const bAwal = await B.evaluate((s) => document.querySelector(s)?.innerText ?? "", PUTUSAN);
  cek("sesi B: keputusan sesi A tidak terlihat", !bAwal.includes("Disetujui seller"));
  await klikTombol(B, PUTUSAN, "Tolak");
  await B.waitForSelector(`${PUTUSAN} form textarea`);
  await B.$eval(`${PUTUSAN} form button[type=submit]`, (b) => b.click());
  await B.waitForFunction((s) => document.querySelector(s)?.innerText.includes("Ditolak seller"), { timeout: 60_000 }, PUTUSAN);
  await A.reload({ waitUntil: "networkidle2" });
  const aLagi = await A.evaluate((s) => document.querySelector(s)?.innerText ?? "", PUTUSAN);
  cek("sesi B: Tolak tersimpan; sesi A tetap Disetujui", aLagi.includes("Disetujui seller") && !aLagi.includes("Ditolak seller"));
  await B.screenshot({ path: `${T}/keputusan-tolak-${slugK}-375.png`, fullPage: true });

  // Berkas banding sesi A.
  const pembelaK = await qs("SELECT isi FROM {s}.argumen a JOIN {s}.pemeriksaan p ON p.id = a.pemeriksaan_id WHERE p.kasus_id = $1 AND a.pihak = 'pembela' ORDER BY a.urutan", [idKasus[slugK]]);
  for (const w of [1440, 375]) {
    await A.setViewport(VP[w]);
    await A.goto(`${BASE}/kasus/${slugK}/berkas`, { waitUntil: "networkidle2" });
    await A.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent.includes("Cetak berkas") && !b.disabled), { timeout: 30_000 }).catch(() => {});
    const d = await A.evaluate(() => ({
      teks: document.body.innerText,
      kelas: document.querySelector("article.berkas")?.className ?? "",
      cetak: [...document.querySelectorAll("button")].some((b) => b.textContent.includes("Cetak berkas") && !b.disabled),
      argumen: [...document.querySelectorAll("li.berkas-argumen")].map((li) => li.innerText),
      gulirSamping: document.documentElement.scrollWidth > window.innerWidth,
    }));
    const t = rata(d.teks);
    cek(`${w} berkas: kepala "CONTOH. Hasil AI asli", label, catatan, tanpa SIMULASI`, t.includes("CONTOH. Hasil AI asli. Bukan dokumen resmi Shopee.") && t.includes("Kasus contoh, hasil AI asli.") && t.includes("Contoh dengan hasil AI asli: foto milik tim Sanggah") && !t.includes("SIMULASI") && d.kelas.includes("berkas-asli"));
    cek(`${w} berkas: argumen Pembela sama persis dengan database`, pembelaK.every((a) => d.argumen.some((x) => rata(x).includes(rata(a.isi)))), `${d.argumen.length} argumen`);
    cek(`${w} berkas: tombol Cetak aktif setelah foto dimuat`, d.cetak);
    cek(`${w} berkas: tanpa gulir samping`, !d.gulirSamping);
    await A.screenshot({ path: `${T}/berkas-${slugK}-${w}.png`, fullPage: true });
  }

  // 4d. Tidak bisa dihapus atau diperiksa.
  const hapusContoh = await A.evaluate(async (id) => (await fetch(`/api/kasus/${id}`, { method: "DELETE" })).status, idKasus[slugK]);
  const periksaContoh = await A.evaluate(async (s) => (await fetch(`/api/kasus/${s}/periksa`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" })).status, slugK);
  cek("kasus asli: DELETE memberi 404, Periksa ditolak", hapusContoh === 404 && periksaContoh >= 400, `${hapusContoh} / ${periksaContoh}`);
  const r404 = await A.goto(`${BASE}/kasus/tidak-ada-kasus-ini`, { waitUntil: "domcontentloaded" });
  cek("URL kasus yang tidak ada memberi 404", r404.status() === 404);

  // 4e. Coba periksa sendiri (sesi C).
  const slugC = "tutup-botol-hilang";
  const { p: C } = await halaman();
  await C.setViewport(VP[375]);
  await C.goto(`${BASE}/kasus/${slugC}`, { waitUntil: "networkidle2" });
  const SALIN = "[data-coba-periksa-sendiri]";
  const mati = await C.$eval(`${SALIN} button`, (b) => b.disabled);
  const tanpaCentang = await C.evaluate(async (s) => {
    const r = await fetch(`/api/kasus/${s}/salin`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pernyataanData: "" }) });
    return { status: r.status, pesan: (await r.json()).pesan };
  }, slugC);
  cek("salin: tombol nonaktif sebelum pernyataan dicentang; server menolak tanpa centang", mati && tanpaCentang.status === 400 && tanpaCentang.pesan.includes("Data dan foto kasus ini berasal dari contoh Sanggah"), tanpaCentang.pesan);
  await C.screenshot({ path: `${T}/salin-sebelum-375.png`, fullPage: true });
  await C.$eval(`${SALIN} input[type=checkbox]`, (x) => x.click());
  // Klik ganda cepat.
  await Promise.all([
    C.waitForNavigation({ waitUntil: "networkidle2", timeout: 120_000 }),
    C.$eval(`${SALIN} button`, (b) => {
      b.click();
      b.click();
    }),
  ]);
  const idSalin = new URL(C.url()).pathname.split("/").pop();
  await C.waitForFunction(() => [...document.images].every((i) => i.complete), { timeout: 30_000 }).catch(() => {});
  const ds = await C.evaluate(() => ({
    teks: document.body.innerText,
    label: document.querySelector("header p span")?.textContent ?? "",
    salinan: document.querySelector("[data-pemberitahuan-salinan]")?.innerText ?? "",
    tautan: document.querySelector("[data-pemberitahuan-salinan] a")?.getAttribute("href") ?? "",
    foto: [...document.querySelectorAll("section[aria-labelledby=\"panel-bukti\"] img")].map((i) => ({ src: i.getAttribute("src") ?? "", lebar: i.naturalWidth })),
  }));
  const jumlahSalinan = async () => Number((await qs("SELECT count(*)::int AS n FROM {s}.kasus WHERE disalin_dari = $1", [idKasus[slugC]]))[0].n);
  cek("salin: kasus pengunjung baru terbuka dengan label Kasus Anda", /^[0-9a-f-]{36}$/.test(idSalin) && ds.label === "Kasus Anda", ds.label);
  cek("salin: pemberitahuan salinan menaut ke kasus contoh", ds.salinan.includes("Disalin dari kasus contoh") && ds.tautan === `/kasus/${slugC}` && ds.salinan.includes("hasil Anda bisa berbeda"));
  cek("salin: 4 foto tampil dari bucket (bukan berkas statis)", ds.foto.length === 4 && ds.foto.every((f) => f.lebar > 0 && !f.src.startsWith("/kasus-asli/")), `${ds.foto.length} foto`);
  cek("salin: klik ganda hanya membuat satu salinan", (await jumlahSalinan()) === 1);
  await C.screenshot({ path: `${T}/salinan-375.png`, fullPage: true });
  await C.setViewport(VP[1440]);
  await C.reload({ waitUntil: "networkidle2" });
  await C.screenshot({ path: `${T}/salinan-1440.png`, fullPage: true });
  // Dua permintaan bersamaan dari tab lain sesi yang sama: salinan yang sama.
  await C.goto(`${BASE}/kasus/${slugC}`, { waitUntil: "networkidle2" });
  const dua = await C.evaluate(async (s) => {
    const kirim = () => fetch(`/api/kasus/${s}/salin`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ pernyataanData: "ya" }) }).then((r) => r.json());
    return Promise.all([kirim(), kirim()]);
  }, slugC);
  cek("salin: dua permintaan bersamaan membuka salinan yang sama", dua.every((x) => x.ok && x.id === idSalin && x.baru === false) && (await jumlahSalinan()) === 1, JSON.stringify(dua.map((x) => x.baru)));
  // Batas sesi: gagal sebelum ada yang ditulis, tidak ada kasus atau foto baru.
  const [sesiC] = await qs("SELECT sesi_id::text AS s FROM {s}.kasus WHERE id = $1", [idSalin]);
  await qs("UPDATE {s}.sesi SET jumlah_kasus_dibuat = 5 WHERE id = $1", [sesiC.s]);
  const objekSebelum = (await kunciObjekSkema(pool, SKEMA)).length;
  await C.goto(`${BASE}/kasus/tutup-botol-terlepas`, { waitUntil: "networkidle2" });
  await C.$eval(`${SALIN} input[type=checkbox]`, (x) => x.click());
  await C.$eval(`${SALIN} button`, (b) => b.click());
  await C.waitForFunction((s) => document.querySelector(`${s} [role=alert]`)?.textContent.length > 0, { timeout: 60_000 }, SALIN);
  const pesanBatas = await C.$eval(`${SALIN} [role=alert]`, (e) => e.textContent);
  const salinanLain = Number((await qs("SELECT count(*)::int AS n FROM {s}.kasus WHERE sesi_id = $1", [sesiC.s]))[0].n);
  cek("salin: batas 5 kasus per sesi ditampilkan, tanpa kasus atau foto baru", pesanBatas.includes("Batas 5 kasus") && salinanLain === 1 && (await kunciObjekSkema(pool, SKEMA)).length === objekSebelum, pesanBatas);
  await C.screenshot({ path: `${T}/salin-batas-375.png`, fullPage: true });
  await qs("UPDATE {s}.sesi SET jumlah_kasus_dibuat = 1 WHERE id = $1", [sesiC.s]);

  // Pemeriksaan AI tiruan pada salinan: salinan berperilaku seperti kasus biasa.
  const SEKSI = 'section[aria-labelledby="judul-periksa"]';
  await C.goto(`${BASE}/kasus/${idSalin}`, { waitUntil: "networkidle2" });
  await C.waitForSelector(`${SEKSI} [data-mode-tiruan]`, { timeout: 30_000 });
  await C.$eval(`${SEKSI} input[type=checkbox]`, (x) => x.click());
  await C.evaluate((sel) => [...document.querySelector(sel).querySelectorAll("button")].find((b) => b.textContent.trim() === "Periksa bukti").click(), SEKSI);
  await C.waitForFunction(() => document.querySelector("section[aria-labelledby=panel-pemeriksaan]")?.innerText.includes("Hasil pemeriksaan AI"), { timeout: 180_000 }).catch(() => {});
  const selesai = await C.evaluate(() => document.querySelector("section[aria-labelledby=panel-pemeriksaan]")?.innerText.includes("Hasil pemeriksaan AI"));
  cek("salinan: Periksa bukti (klien tiruan) berjalan sampai hasil", selesai);
  await C.screenshot({ path: `${T}/salinan-diperiksa-1440.png`, fullPage: true });
  // Hapus salinan oleh pemiliknya: foto di bucket ikut terhapus.
  const kunciSalinan = (await qs("SELECT kunci_objek AS k FROM {s}.bukti WHERE kasus_id = $1 AND kunci_objek IS NOT NULL", [idSalin])).map((x) => x.k);
  const hapus = await C.evaluate(async (id) => (await fetch(`/api/kasus/${id}`, { method: "DELETE" })).status, idSalin);
  const masihAda = await Promise.all(kunciSalinan.map((k) => objek.ada(k)));
  cek("salinan dihapus pemiliknya: 200, foto di bucket hilang, kasus contoh tetap", hapus === 200 && kunciSalinan.length === 4 && masihAda.every((x) => !x) && (await jumlahSalinan()) === 0);

  cek("tanpa galat JavaScript di halaman", galatJs.length === 0, galatJs.slice(0, 3).join(" | "));
  cek("tanpa pelanggaran Content-Security-Policy (foto, salin, cetak)", galatCsp.length === 0, galatCsp.slice(0, 3).join(" | "));
  cek("server dev uji memakai skema uji", readFileSync(`${T}/server-dev.log`, "utf8").includes(`memakai skema database uji ${SKEMA}`));
  cek("selama uji: isi kasus asli di public tidak berubah, tanpa salinan baru di public", JSON.stringify(await publikSidik()) === JSON.stringify(sidikAwal));
} catch (e) {
  cek("uji berhenti karena galat", false, e?.stack?.split("\n").slice(0, 3).join(" ") ?? String(e));
} finally {
  await bersihkan();
  const sisa = (await daftarSkemaUji(pool)).filter((n) => n === SKEMA);
  cek("setelah uji: skema uji terhapus, isi kasus asli di public tidak berubah", sisa.length === 0 && JSON.stringify(await publikSidik()) === JSON.stringify(sidikAwal));
  await pool.end();
  const gagal = hasil.filter((h) => !h.ok);
  writeFileSync(`${T}/hasil.json`, JSON.stringify({ waktu: new Date().toISOString(), skema: SKEMA, lulus: hasil.length - gagal.length, gagal: gagal.length, hasil }, null, 2));
  console.log(`\n${hasil.length - gagal.length}/${hasil.length} LULUS`);
  process.exit(gagal.length ? 1 : 0);
}
