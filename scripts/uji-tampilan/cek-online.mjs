// Cek kasus contoh asli di web online, HANYA MEMBACA: membuka halaman daftar, Ruang sidang, dan Riwayat ketiga kasus
// asli, tanpa klik tombol keputusan atau salin dan tanpa permintaan POST/DELETE (membuka halaman tidak membuat sesi).
// Teks AI dibandingkan dengan isi database (skema public), yang sudah dibuktikan sama dengan sumber oleh
// scripts/db-contoh-asli.mts --periksa.
//
//   node scripts/uji-tampilan/cek-online.mjs --base https://sanggah.vercel.app --folder uji-ai/<folder>
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import puppeteer from "puppeteer-core";
import { bukaDb } from "./skema-uji.mjs";
import { teksAiKasus, rata } from "./teks-ai.mjs";

const PROYEK = fileURLToPath(new URL("../..", import.meta.url));
const { values: opsi } = parseArgs({
  options: {
    base: { type: "string", default: "https://sanggah.vercel.app" },
    edge: { type: "string", default: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" },
    folder: { type: "string" },
  },
});
if (!opsi.folder) throw new Error("Pakai --folder.");
const BASE = opsi.base.replace(/\/$/, "");
const T = `${PROYEK}${opsi.folder}`;
mkdirSync(T, { recursive: true });
const SLUG = ["tutup-botol-hilang", "tutup-botol-terlepas", "botol-berbeda"];
const hasil = [];
const cek = (n, ok, info = "") => {
  hasil.push({ n, ok: !!ok, info });
  console.log(`${ok ? "LULUS" : "GAGAL"}  ${n}${info ? `  (${info})` : ""}`);
};
const pool = bukaDb(PROYEK);
const q = async (t, p = []) => (await pool.query(t, p)).rows;
const browser = await puppeteer.launch({ executablePath: opsi.edge, headless: true, args: ["--no-first-run"] });
const page = await browser.newPage();
const galat = [];
const tulis = [];
page.on("pageerror", (e) => galat.push(e.message));
page.on("console", (m) => m.type() === "error" && galat.push(m.text()));
page.on("request", (r) => {
  if (!["GET", "HEAD"].includes(r.method())) tulis.push(`${r.method()} ${r.url()}`);
});
const VP = {
  375: { width: 375, height: 812, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
  1440: { width: 1440, height: 900, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
};
try {
  for (const w of [1440, 375]) {
    await page.setViewport(VP[w]);
    const r = await page.goto(`${BASE}/kasus`, { waitUntil: "networkidle2" });
    const asli = await page.$$eval("[data-daftar-contoh-asli] tbody th", (x) => x.map((t) => t.innerText));
    cek(`${w}: /kasus 200 dengan tiga kasus asli di atas`, r.status() === 200 && asli.length === 3, `${asli.length}`);
  }
  for (const slug of SLUG) {
    const harap = await teksAiKasus(q, "public", slug);
    for (const w of [1440, 375]) {
      await page.setViewport(VP[w]);
      const r = await page.goto(`${BASE}/kasus/${slug}`, { waitUntil: "networkidle2" });
      await page.waitForFunction(() => [...document.images].every((i) => i.complete), { timeout: 30_000 }).catch(() => {});
      const d = await page.evaluate(() => ({
        teks: document.body.innerText,
        label: document.querySelector("header p span")?.textContent ?? "",
        tanggal: document.querySelector("[data-tanggal-asli]")?.textContent ?? "",
        model: document.querySelector("[data-model-foto-asli]")?.textContent ?? "",
        foto: [...document.querySelectorAll('section[aria-labelledby="panel-bukti"] img')].map((i) => ({ src: i.getAttribute("src"), lebar: i.naturalWidth })),
      }));
      const teks = rata(d.teks);
      const hilang = harap.teks.filter(([, t]) => !teks.includes(rata(t)));
      cek(`${w} ${slug}: 200, label, tanggal ${harap.tanggal} WIB`, r.status() === 200 && d.label === "Kasus contoh, hasil AI asli" && rata(d.tanggal) === `${harap.tanggal} WIB` && d.model.includes("(model cadangan)"), `${d.label} | ${d.tanggal} | ${d.model}`);
      cek(`${w} ${slug}: ${harap.foto} foto statis tampil`, d.foto.length === harap.foto && d.foto.every((f) => f.src?.startsWith("/kasus-asli/") && f.lebar > 0), `${d.foto.length}`);
      cek(`${w} ${slug}: ${harap.teks.length} teks AI lengkap`, hilang.length === 0, hilang.map(([n, t]) => `${n}: ${rata(t).slice(0, 60)}`).join(" || "));
      await page.screenshot({ path: `${T}/online-${slug}-${w}.png`, fullPage: true });
    }
    await page.setViewport(VP[1440]);
    await page.goto(`${BASE}/riwayat?kasus=${slug}`, { waitUntil: "networkidle2" });
    const rw = rata(await page.evaluate(() => document.body.innerText));
    const hilangR = harap.langkah.filter((l) => !rw.includes(rata(l.hasil)) || !rw.includes(rata(l.judul)));
    cek(`Riwayat ${slug}: ${harap.langkah.length} langkah agen lengkap`, hilangR.length === 0);
  }
  cek("tanpa galat JavaScript atau galat konsol", galat.length === 0, galat.slice(0, 3).join(" | "));
  cek("hanya membaca: tidak ada permintaan selain GET/HEAD", tulis.length === 0, tulis.slice(0, 3).join(" | "));
} finally {
  await browser.close();
  await pool.end();
  const gagal = hasil.filter((h) => !h.ok).length;
  writeFileSync(`${T}/hasil-online.json`, JSON.stringify({ waktu: new Date().toISOString(), base: BASE, lulus: hasil.length - gagal, gagal, hasil }, null, 2));
  console.log(`\n${hasil.length - gagal}/${hasil.length} LULUS`);
  process.exitCode = gagal ? 1 : 0;
}
