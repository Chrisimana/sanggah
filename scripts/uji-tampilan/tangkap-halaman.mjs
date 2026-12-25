// Tangkapan layar halaman utama di 375, 768, 1024, dan 1440 px, HANYA MEMBACA (GET saja): beranda, daftar kasus, dan
// Ruang sidang ketiga kasus contoh asli. Juga memeriksa gulir samping, galat JavaScript, foto beranda (ukuran dicadangkan,
// pergeseran tata letak/CLS), label dan tanggal "Hasil AI asli" di beranda, dan pelanggaran CSP di konsol.
//
//   node scripts/uji-tampilan/tangkap-halaman.mjs --base http://localhost:3000 --folder uji-ai/<folder>
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import puppeteer from "puppeteer-core";
import { pantauCsp } from "./pantau-csp.mjs";

const PROYEK = fileURLToPath(new URL("../..", import.meta.url));
const { values: opsi } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3000" },
    edge: { type: "string", default: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" },
    folder: { type: "string" },
  },
});
if (!opsi.folder) throw new Error("Pakai --folder.");
const BASE = opsi.base.replace(/\/$/, "");
const T = `${PROYEK}${opsi.folder}`;
mkdirSync(T, { recursive: true });
const HALAMAN = [
  ["/", "beranda"],
  ["/kasus", "daftar"],
  ["/kasus/tutup-botol-hilang", "tutup-botol-hilang"],
  ["/kasus/tutup-botol-terlepas", "tutup-botol-terlepas"],
  ["/kasus/botol-berbeda", "botol-berbeda"],
];
const LEBAR = [375, 768, 1024, 1440];
const hasil = [];
const cek = (n, ok, info = "") => {
  hasil.push({ n, ok: !!ok, info });
  console.log(`${ok ? "LULUS" : "GAGAL"}  ${n}${info ? `  (${info})` : ""}`);
};
const browser = await puppeteer.launch({ executablePath: opsi.edge, headless: true, args: ["--no-first-run"] });
const galatCsp = [];
pantauCsp(browser, galatCsp);
try {
  for (const w of LEBAR) {
    const ktk = await browser.createBrowserContext();
    const page = await ktk.newPage();
    const galat = [];
    const tulis = [];
    page.on("pageerror", (e) => galat.push(e.message));
    page.on("request", (r) => !["GET", "HEAD"].includes(r.method()) && tulis.push(r.method()));
    // Catat pergeseran tata letak sejak dokumen pertama dibuat.
    await page.evaluateOnNewDocument(() => {
      window.__cls = 0;
      new PerformanceObserver((l) => {
        for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
      }).observe({ type: "layout-shift", buffered: true });
    });
    await page.setViewport({ width: w, height: w < 768 ? 812 : 900, deviceScaleFactor: 1, isMobile: w < 768, hasTouch: w < 768 });
    for (const [jalur, nama] of HALAMAN) {
      const r = await page.goto(`${BASE}${jalur}`, { waitUntil: "networkidle2" });
      await page.waitForFunction(() => document.readyState === "complete" && [...document.images].every((i) => i.complete), { timeout: 30_000 }).catch(() => {});
      await new Promise((x) => setTimeout(x, 300));
      const d = await page.evaluate(() => ({
        lebarDok: document.documentElement.scrollWidth,
        cls: window.__cls,
        cuplikan: !!document.querySelector("[data-cuplikan-beranda]"),
        label: document.querySelector("[data-label-hasil-asli]")?.textContent ?? "",
        tanggal: document.querySelector("[data-tanggal-cuplikan]")?.textContent ?? "",
        foto: [...document.querySelectorAll("[data-cuplikan-beranda] img")].map((i) => ({ lebar: i.naturalWidth, w: i.getAttribute("width"), h: i.getAttribute("height"), tampil: Math.round(i.getBoundingClientRect().width) })),
        tombol: [...document.querySelectorAll("a")].filter((a) => a.textContent.trim() === "Buka kasus contoh").map((a) => a.getAttribute("href")),
        teks: document.body.innerText,
      }));
      cek(`${w} ${jalur}: HTTP 200, tanpa gulir samping`, r.status() === 200 && d.lebarDok <= w, `${d.lebarDok}`);
      if (nama === "beranda") {
        cek(`${w} beranda: label "Hasil AI asli" dan tanggal terlihat`, d.label === "Hasil AI asli" && /^Diperiksa \d+ \w+, \d\d\.\d\d WIB$/.test(d.tanggal.trim()), `${d.label} | ${d.tanggal}`);
        cek(`${w} beranda: dua foto berdampingan dimuat dengan ukuran dicadangkan`, d.foto.length === 2 && d.foto.every((f) => f.lebar > 0 && f.w && f.h), JSON.stringify(d.foto.map((f) => f.tampil)));
        cek(`${w} beranda: semua tombol "Buka kasus contoh" menuju kasus itu`, d.tombol.length >= 2 && d.tombol.every((h) => h === "/kasus/tutup-botol-hilang"), d.tombol.join(","));
        cek(`${w} beranda: pergeseran tata letak kecil (CLS < 0,05)`, d.cls < 0.05, d.cls.toFixed(4));
        cek(`${w} beranda: Celah dan Penilaian tampil utuh`, d.teks.includes("Celah:") && d.teks.includes("Penilaian:") && !d.teks.includes("…"));
      }
      await page.screenshot({ path: `${T}/${w}-${nama}.png`, fullPage: true });
    }
    cek(`${w}: tanpa galat JavaScript, hanya GET`, galat.length === 0 && tulis.length === 0, [...galat, ...tulis].slice(0, 3).join(" | "));
    await ktk.close();
  }
  cek("tanpa pelanggaran Content-Security-Policy", galatCsp.length === 0, galatCsp.slice(0, 3).join(" | "));
} finally {
  await browser.close();
  const gagal = hasil.filter((h) => !h.ok).length;
  writeFileSync(`${T}/hasil-tangkap.json`, JSON.stringify({ waktu: new Date().toISOString(), base: BASE, lulus: hasil.length - gagal, gagal, hasil }, null, 2));
  console.log(`\n${hasil.length - gagal}/${hasil.length} LULUS`);
  process.exitCode = gagal ? 1 : 0;
}
