// Uji tampilan di browser (puppeteer-core + Edge terpasang), tanpa panggilan Google:
// - dialog alat penutup foto di ponsel (320x568, 360x640, 375x667, 390x844, mendatar 667x375) dengan foto tegak
//   dan mendatar: muat tanpa gulir, semua tombol terjangkau, seret sentuh tidak menggulir, latar terkunci;
// - dialog di laptop/desktop, mouse, sentuh, dan keyboard sampai foto terunggah;
// - lanjutan uji argumen setelah Lanjutkan pemeriksaan (scripts/uji-tampilan/lanjutan.mjs, 4 skenario tiruan);
// - argumen Pembela dan Penguji (bertahan, lemah, gugur) sampai seller memilih, mengubah kalimat, menyetujui, dan
//   membuka berkas banding di 375 dan 1440 px (scripts/uji-tampilan/argumen.mjs, skenario tiruan argumen);
// - kasus tanpa foto barang retur: pemberitahuan sebelum Periksa bukti di 375 dan 1440 px dan hasil Belum pasti
//   sampai saran akhir (scripts/uji-tampilan/tanpa-retur.mjs);
// - tautan privasi, ringkasan /privasi, dan semua halaman di 375/1024/1440/1920 tanpa gulir samping;
// - pemeriksaan AI dengan KLIEN TIRUAN (tanpa Google): berjalan, halaman ditutup lalu dibuka lagi, gagal karena
//   layanan sibuk, lalu dilanjutkan tanpa membaca foto ulang. Hanya jika server dev dijalankan dengan
//   SANGGAH_AI_TIRUAN=1; tombol Periksa bukti baru diklik setelah label "Mode tiruan" terlihat.
//
// Jalankan dengan server dev di http://localhost:3000 (CORS bucket hanya mengizinkan alamat itu):
//   SANGGAH_AI_TIRUAN=1 npx next dev -p 3000   (di terminal lain)
//   npm run uji:tampilan            (tangkapan layar ke uji-ai/<tanggal>_uji-tampilan_tangkapan/)
//   npm run uji:tampilan -- --folder uji-ai/nama-folder
// Membuat satu kasus uji. ID-nya dicatat begitu kasus terbuat dan kasus dihapus di akhir, juga bila uji gagal
// atau dihentikan (Ctrl+C). Bila penghapusan gagal, ID dicetak. Bila proses dimatikan paksa, ID dan cookie sesi
// uji tersimpan di berkas sementara sistem (di luar proyek) dan putaran berikutnya menghapus kasus itu lebih dulu.
//
// Dijalankan dengan node, bukan tsx (tsx merusak puppeteer).
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import puppeteer from "puppeteer-core";
import { buatPenjagaData } from "./jaga-data.mjs";
import { pantauCsp } from "./pantau-csp.mjs";
import { cariSpasiHilang } from "./spasi-teks.mjs";
import { cariMasalahA11y } from "./a11y-dasar.mjs";
import { ujiAksesSesi } from "./akses-sesi.mjs";
import { ujiArgumen } from "./argumen.mjs";
import { ujiIdentitas } from "./identitas.mjs";
import { ujiLanjutan } from "./lanjutan.mjs";
import { ujiTanpaRetur } from "./tanpa-retur.mjs";
import { bacaSisa, buatPembersih, idKasusDariUrl, pasangPenghentian, tulisSisa } from "./pembersih.mjs";

const PROYEK = fileURLToPath(new URL("../..", import.meta.url));
const { values: opsi } = parseArgs({
  options: {
    base: { type: "string", default: "http://localhost:3000" },
    edge: { type: "string", default: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" },
    folder: { type: "string", default: `uji-ai/${new Date().toISOString().slice(0, 10)}_uji-tampilan_tangkapan` },
  },
});
const BASE = opsi.base.replace(/\/$/, "");
const FOTO = `${PROYEK}uji-ai/kasus-uji-final/foto`;
const T = `${PROYEK}${opsi.folder}`;
mkdirSync(T, { recursive: true });

const hasil = [];
const cek = (n, ok, info = "") => {
  hasil.push({ n, ok: !!ok, info });
  console.log(`${ok ? "LULUS" : "GAGAL"}  ${n}${info ? `  (${info})` : ""}`);
};
const tidur = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: opsi.edge, headless: true, args: ["--no-first-run"] });
/** Pelanggaran CSP dari semua halaman (diperiksa bersama galat JavaScript). */
const galatCsp = [];
pantauCsp(browser, galatCsp);
const konteks = await browser.createBrowserContext();
let page = await konteks.newPage();

// Frame halaman yang terlepas di Edge headless adalah galat alat uji, bukan galat aplikasi. Hanya pola ini yang diulang,
// sekali, dengan halaman baru di konteks (cookie sesi) yang sama; pengulangan dicatat di hasil. Galat lain tetap gagal.
const POLA_TERLEPAS = /detached Frame|frame got detached|Navigating frame was detached|Execution context was destroyed/i;
const ulangTerlepas = [];
const pasangPendengar = (p) => p.on("pageerror", (e) => galatJs.push(e.message.slice(0, 200)));
async function gantiHalaman() {
  const vp = page.viewport();
  await page.close().catch(() => {});
  page = await konteks.newPage();
  pasangPendengar(page);
  if (vp) await page.setViewport(vp);
}
async function langkahHalaman(nama, fn) {
  try {
    return await fn();
  } catch (e) {
    if (!POLA_TERLEPAS.test(String(e?.message))) throw e;
    ulangTerlepas.push(`${nama}: ${String(e.message).slice(0, 80)}`);
    console.log(`DIULANG  ${nama}: frame halaman terlepas, dibuka lagi sekali`);
    await gantiHalaman();
    return fn();
  }
}
/** Buka halaman dan tunggu sampai benar-benar siap (dokumen selesai dimuat). */
const buka = (url, opsiGoto = { waitUntil: "networkidle2" }) =>
  langkahHalaman(url.replace(BASE, ""), async () => {
    const r = await page.goto(url, opsiGoto);
    await page.waitForFunction(() => document.readyState === "complete", { timeout: 30_000 });
    return r;
  });

const BERKAS_SISA = join(tmpdir(), "sanggah-uji-tampilan-sisa.json");

/**
 * Hapus lewat DELETE /api/kasus/<id> dari halaman dengan cookie sesi pemilik kasus. Kasus putaran ini memakai
 * halaman uji; sisa putaran yang dimatikan paksa memakai konteks baru dengan cookie yang tersimpan.
 */
async function hapusLewatHalaman(id, info) {
  let p = page;
  let ktk = null;
  if (info.sisaLama) {
    if (!info.cookie) throw new Error("cookie sesi tidak tersimpan");
    ktk = await browser.createBrowserContext();
    p = await ktk.newPage();
    await p.setCookie(info.cookie);
  } else if (page.isClosed()) {
    page = p = await konteks.newPage();
  }
  try {
    if (!p.url().startsWith(BASE)) await p.goto(`${BASE}/privasi`, { waitUntil: "domcontentloaded" });
    const status = await p.evaluate(async (id) => (await fetch(`/api/kasus/${id}`, { method: "DELETE" })).status, id);
    if (status === 200) return "dihapus";
    if (status === 404) return "tidak_ada";
    throw new Error(`HTTP ${status}`);
  } finally {
    await ktk?.close();
  }
}
/** Cadangan bila browser atau halamannya tidak bisa dipakai lagi: DELETE yang sama dari Node dengan cookie sesi pemilik. */
async function hapusLewatNode(id, cookie) {
  const r = await fetch(`${BASE}/api/kasus/${id}`, { method: "DELETE", headers: { cookie: `${cookie.name}=${cookie.value}`, origin: BASE } });
  if (r.status === 200) return "dihapus";
  if (r.status === 404) return "tidak_ada";
  throw new Error(`HTTP ${r.status}`);
}
async function hapusLewatBrowser(id, info) {
  try {
    return await hapusLewatHalaman(id, info);
  } catch (e) {
    if (!info.cookie) throw e;
    console.log(`Hapus ${id} lewat halaman gagal (${String(e?.message).slice(0, 60)}); dicoba lewat Node dengan cookie sesi.`);
    return hapusLewatNode(id, info.cookie);
  }
}
const pembersih = buatPembersih({ hapus: hapusLewatBrowser, simpan: (d) => tulisSisa(BERKAS_SISA, d) });

// Sisa putaran sebelumnya yang dimatikan paksa: hapus dulu sebelum membuat kasus baru.
const sisaLama = bacaSisa(BERKAS_SISA);
if (sisaLama.length) {
  for (const e of sisaLama) pembersih.catat(e.id, { cookie: e.cookie, sisaLama: true });
  const { terhapus, gagal } = await pembersih.bersihkan();
  for (const t of terhapus) console.log(`Sisa putaran sebelumnya dibersihkan: ${t.id} (${t.hasil})`);
  if (gagal.length) console.error(`Sisa putaran sebelumnya belum terhapus: ${gagal.join(", ")}`);
}
const lepasPenghentian = pasangPenghentian(process, async () => {
  await pembersih.bersihkan();
  await browser.close().catch(() => {});
});

const galatJs = [];
const VP = {
  375: { width: 375, height: 812, deviceScaleFactor: 1, isMobile: true, hasTouch: true },
  1024: { width: 1024, height: 768, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  1440: { width: 1440, height: 900, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  1920: { width: 1920, height: 1080, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  laptop: { width: 1366, height: 657, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
};
const PONSEL = [
  [320, 568],
  [360, 640],
  [375, 667],
  [390, 844],
  [667, 375],
].map(([width, height]) => ({ width, height, deviceScaleFactor: 2, isMobile: true, hasTouch: true, isLandscape: width > height }));

// Kasus pengunjung yang sudah ada dicatat SEBELUM kasus uji dibuat (hanya baca).
const penjaga = await buatPenjagaData(PROYEK);
let kasusId = null;
try {
  page.setDefaultTimeout(120_000);
  pasangPendengar(page);
  const shot = (n, full = false) => page.screenshot({ path: `${T}/${n}.png`, fullPage: full });

  // ---- Kasus uji ----
  await page.setViewport(VP[1440]);
  await buka(`${BASE}/kasus/baru`, { waitUntil: "networkidle2" });
  const pengantar = await page.$eval("main", (m) => m.innerText);
  cek("formulir: pengantar menyebut 24 jam dan paling lambat 48 jam", /bisa dibuka selama 24 jam, lalu dihapus paling lambat 48 jam/.test(pengantar));
  const catatanForm = await page.evaluate(() => document.body.innerText);
  cek("formulir: catatan penyamaran menyebut database dan nomor pesanan", /diganti \[disamarkan\]\s+sebelum masuk database; nomor pesanan tidak diubah/.test(catatanForm));
  const ketik = (n, v) => page.type(`[name="${n}"]`, v);
  await ketik("nomorPesanan", "SIM-UJI-TAMPILAN");
  // Penanda skenario klien tiruan: foto terbaca, lalu layanan "sibuk" sampai pekerjaan berhenti.
  await ketik("produk", "Botol minum 1 liter [tiruan:sibuk-setelah-foto]");
  await page.$eval('[name="jumlah"]', (el) => (el.value = "1"));
  await ketik("alasanPembeli", "Kurang cocok dengan botolnya");
  await ketik("tuntutan", "Pengembalian barang dan dana");
  await page.$eval('[name="batasBanding"]', (el, v) => (el.value = v), new Date(Date.now() + 7 * 3600_000 + 3 * 86400_000).toISOString().slice(0, 16));
  await page.$eval('[name="pernyataanData"]', (e) => e.click());
  await Promise.all([page.waitForFunction(() => location.search.includes("kasus="), { timeout: 120_000 }), page.$eval("button[type=submit]", (e) => e.click())]);
  kasusId = idKasusDariUrl(page.url());
  if (kasusId) {
    pembersih.catat(kasusId); // dicatat sebelum langkah lain apa pun
    const sesi = (await page.cookies(BASE)).find((c) => c.name === "sanggah_sesi");
    if (sesi) pembersih.catat(kasusId, { cookie: { name: sesi.name, value: sesi.value, domain: sesi.domain, path: sesi.path, httpOnly: true } });
  }
  cek("kasus uji terbuat dan dicatat untuk dihapus", !!kasusId && pembersih.sisa().includes(kasusId), kasusId ?? "");
  if (!kasusId) throw new Error("Kasus uji tidak terbuat.");

  const tautan = await page.evaluate(() => [...document.querySelectorAll('a[href="/privasi"]')].map((a) => a.textContent.trim()));
  cek("tautan privasi dekat tombol pilih foto dan di footer", tautan.includes("Bagaimana foto disimpan") && tautan.includes("Privasi dan data"), tautan.join(" | "));

  const tombol = (t) => page.evaluateHandle((t) => [...document.querySelectorAll("dialog[open] button")].find((b) => b.textContent.trim() === t) ?? null, t);
  const klikTombol = (t) => page.evaluate((t) => [...document.querySelectorAll("dialog[open] button")].find((b) => b.textContent.trim() === t).click(), t);
  const status = () => page.$eval("dialog[open] [data-status-tutup]", (e) => e.textContent.trim());
  const jumlah = () => page.$$eval("dialog[open] [data-kotak-tutup]", (l) => l.length);
  const lapisan = async () => (await page.$("dialog[open] [data-lapisan-tutup]")).boundingBox();
  async function pilih(jenis, berkas) {
    await page.waitForFunction(() => !document.body.innerText.includes("Mengunggah…"));
    await page.select('select[aria-describedby$="-jenis-bantuan"]', jenis);
    await (await page.waitForSelector("input[type=file]:not([disabled])")).uploadFile(`${FOTO}/${berkas}`);
    await page.waitForSelector("dialog[open] [data-lapisan-tutup]");
    await tidur(400);
  }
  /** Ukuran dialog: gulir, kontrol di luar layar, letak foto, dan kunci gulir halaman. */
  const ukur = () =>
    page.evaluate(() => {
      const d = document.querySelector("dialog[open]");
      const vw = innerWidth;
      const vh = innerHeight;
      const diluar = [...d.querySelectorAll("button, summary")]
        .filter((b) => {
          const r = b.getBoundingClientRect();
          return r.width > 0 && (r.top < -0.5 || r.left < -0.5 || r.bottom > vh + 0.5 || r.right > vw + 0.5);
        })
        .map((b) => b.textContent.trim());
      const f = d.querySelector("[data-lapisan-tutup], [data-pratinjau-tutup]").getBoundingClientRect();
      // Teks yang meluap dari kotaknya (misalnya tertimpa tombol karena kotaknya disusutkan).
      const terpotong = [...d.querySelectorAll("p, summary, h2")]
        .filter((e) => e.getClientRects().length && e.scrollHeight > e.clientHeight + 1)
        .map((e) => e.textContent.trim().slice(0, 40));
      return {
        gulir: d.scrollHeight - d.clientHeight,
        diluar,
        terpotong,
        foto: { x: Math.round(f.left), y: Math.round(f.top), w: Math.round(f.width), h: Math.round(f.height) },
        fotoDiLayar: f.top >= -0.5 && f.left >= -0.5 && f.bottom <= vh + 0.5 && f.right <= vw + 0.5,
        html: getComputedStyle(document.documentElement).overflow,
        lebarDok: document.documentElement.scrollWidth,
        vw,
        vh,
      };
    });
  const posisi = () => page.evaluate(() => ({ dialog: Math.round(document.querySelector("dialog[open]").scrollTop), halaman: Math.round(scrollY) }));
  async function seretSentuh(x0, y0, x1, y1) {
    const b = await lapisan();
    await page.touchscreen.touchStart(b.x + b.width * x0, b.y + b.height * y0);
    for (let i = 1; i <= 4; i++) await page.touchscreen.touchMove(b.x + b.width * (x0 + ((x1 - x0) * i) / 4), b.y + b.height * (y0 + ((y1 - y0) * i) / 4));
    await page.touchscreen.touchEnd();
    await tidur(250);
  }
  /**
   * Usapan jari ke atas dari (x, y) lewat peristiwa sentuh browser (Input.dispatchTouchEvent), yang menggulir
   * seperti jari sungguhan dan menghormati touch-action. (Input.synthesizeScrollGesture tidak menggulir apa pun
   * di Edge headless, bahkan halaman biasa, jadi tidak dipakai.)
   */
  async function usapSentuh(x, y, jarak = 160) {
    const y1 = Math.max(4, y - jarak);
    await page.touchscreen.touchStart(x, y);
    for (let i = 1; i <= 8; i++) {
      await page.touchscreen.touchMove(x, y + ((y1 - y) * i) / 8);
      await tidur(16);
    }
    await page.touchscreen.touchEnd();
    await tidur(400);
  }
  const tengah = async (sel) => {
    const b = await (await page.$(sel)).boundingBox();
    return [b.x + b.width / 2, b.y + b.height / 2];
  };

  // ---- Dialog di ponsel: 5 ukuran x foto tegak (packing, mode tutup) dan mendatar (resi, mode buka) ----
  const FOTO_UJI = [
    { jenis: "packing", berkas: "01-packing-botol-lengkap.jpg", label: "tegak", kotak: [0.3, 0.42, 0.8, 0.55] },
    { jenis: "label_resi", berkas: "10-resi-simulasi.jpg", label: "mendatar", kotak: [0.23, 0.41, 0.86, 0.55] },
  ];
  const ringkasan = [];
  for (const vp of PONSEL) {
    await page.setViewport(vp);
    await tidur(400);
    for (const f of FOTO_UJI) {
      const nama = `${vp.width}x${vp.height} foto ${f.label}`;
      const berkasShot = `dialog-${vp.width}x${vp.height}-foto-${f.label}`;
      await page.evaluate(() => window.scrollTo(0, 240));
      const yHalaman = await page.evaluate(() => Math.round(scrollY));
      await pilih(f.jenis, f.berkas);
      const u = await ukur();
      cek(`${nama}: dialog muat tanpa gulir`, u.gulir <= 1, `gulir ${u.gulir}px`);
      cek(`${nama}: semua tombol di dalam layar`, u.diluar.length === 0, u.diluar.join(", "));
      cek(`${nama}: tidak ada teks yang terpotong atau tertimpa`, u.terpotong.length === 0, u.terpotong.join(" | "));
      cek(`${nama}: foto utuh di layar`, u.fotoDiLayar && u.foto.h >= 100, JSON.stringify(u.foto));
      cek(`${nama}: halaman di belakang dikunci`, u.html === "hidden" && u.lebarDok <= u.vw, `overflow ${u.html}`);
      await shot(`${berkasShot}-awal`);

      // Seret sentuh di foto: membuat kotak, dialog dan halaman tidak bergulir.
      const p0 = await posisi();
      await seretSentuh(...f.kotak);
      const p1 = await posisi();
      cek(`${nama}: seret sentuh membuat kotak tanpa menggulir`, (await jumlah()) === 1 && p0.dialog === p1.dialog && p1.halaman === yHalaman, JSON.stringify({ p0, p1, yHalaman }));
      // Pindahkan kotak dengan sentuh.
      const kb = await (await page.$('dialog[open] [data-kotak-tutup="1"]')).boundingBox();
      const label0 = await page.$eval('dialog[open] [data-kotak-tutup="1"]', (e) => e.getAttribute("aria-label"));
      await page.touchscreen.touchStart(kb.x + kb.width * 0.4, kb.y + kb.height * 0.5);
      await page.touchscreen.touchMove(kb.x + kb.width * 0.4 - 10, kb.y + kb.height * 0.5 + 12);
      await page.touchscreen.touchMove(kb.x + kb.width * 0.4 - 20, kb.y + kb.height * 0.5 + 24);
      await page.touchscreen.touchEnd();
      await tidur(250);
      const label1 = await page.$eval('dialog[open] [data-kotak-tutup="1"]', (e) => e.getAttribute("aria-label"));
      const p2 = await posisi();
      cek(`${nama}: geser kotak dengan sentuh tanpa menggulir`, label0 !== label1 && p2.dialog === p0.dialog && p2.halaman === yHalaman, `${label0} -> ${label1}`);

      // Bantuan dibuka: isi bisa lebih tinggi dari layar. Gulir di foto tetap terkunci, di teks bergulir normal.
      await page.$eval("dialog[open] [data-bantuan-tutup] summary", (s) => s.click());
      await tidur(250);
      const ub = await ukur();
      cek(`${nama}: Bantuan terbuka, tidak ada teks yang terpotong atau tertimpa`, ub.terpotong.length === 0, ub.terpotong.join(" | "));
      const [fx, fy] = await tengah("dialog[open] [data-lapisan-tutup]");
      const kotakSebelum = await jumlah();
      await usapSentuh(fx, fy);
      const p3 = await posisi();
      cek(`${nama}: Bantuan terbuka, gulir sentuh di foto tidak menggulir`, p3.dialog === 0 && p3.halaman === yHalaman, JSON.stringify(p3));
      // Gerakan di foto menggambar kotak baru; hapus agar jumlah kotak kembali.
      if ((await jumlah()) > kotakSebelum) {
        await page.$eval(`dialog[open] [data-kotak-tutup="${kotakSebelum + 1}"]`, (e) => e.focus());
        await page.keyboard.press("Delete");
        await tidur(150);
      }
      const [tx, ty] = await tengah("dialog[open] [data-bantuan-tutup] p");
      await usapSentuh(tx, ty);
      const p4 = await posisi();
      if (ub.gulir > 1) {
        cek(`${nama}: Bantuan terbuka, gulir sentuh di teks menggulir dialog, bukan halaman`, p4.dialog > 0 && p4.halaman === yHalaman, JSON.stringify({ gulir: ub.gulir, ...p4 }));
        await shot(`${berkasShot}-bantuan`);
        await page.$eval("dialog[open]", (d) => d.scrollTo(0, d.scrollHeight));
        await tidur(150);
        const ua = await ukur();
        const lihat = await page.evaluate(() => {
          const r = [...document.querySelectorAll("dialog[open] button")].find((b) => b.textContent.trim() === "Lihat hasil").getBoundingClientRect();
          return r.bottom <= innerHeight + 0.5 && r.top >= 0;
        });
        cek(`${nama}: Bantuan terbuka, tombol terjangkau setelah digulir`, lihat, JSON.stringify(ua.diluar));
      } else {
        cek(`${nama}: Bantuan terbuka, isi tetap muat dan halaman tidak bergulir`, ub.diluar.length === 0 && p4.halaman === yHalaman, JSON.stringify({ diluar: ub.diluar, ...p4 }));
        await shot(`${berkasShot}-bantuan`);
      }
      await page.$eval("dialog[open] [data-bantuan-tutup] summary", (s) => s.click());
      await page.$eval("dialog[open]", (d) => d.scrollTo(0, 0));
      await tidur(200);

      // Pratinjau juga muat.
      const lh = await tombol("Lihat hasil");
      const lb = await lh.boundingBox();
      await page.touchscreen.tap(lb.x + lb.width / 2, lb.y + lb.height / 2);
      const adaPratinjau = await page.waitForSelector("dialog[open] [data-pratinjau-tutup]", { timeout: 8000 }).catch(() => null);
      cek(`${nama}: ketukan Lihat hasil membuka pratinjau`, !!adaPratinjau);
      if (!adaPratinjau) {
        await klikTombol("Lihat hasil");
        await page.waitForSelector("dialog[open] [data-pratinjau-tutup]");
      }
      await page.waitForFunction(() => document.querySelector("dialog[open] [data-pratinjau-tutup]")?.complete);
      await tidur(250);
      const up = await ukur();
      cek(`${nama}: pratinjau muat tanpa gulir, tombol di dalam layar, teks utuh`, up.gulir <= 1 && up.diluar.length === 0 && up.fotoDiLayar && up.terpotong.length === 0, JSON.stringify({ gulir: up.gulir, diluar: up.diluar, terpotong: up.terpotong, foto: up.foto }));
      await shot(`${berkasShot}-pratinjau`);
      ringkasan.push({ ukuran: `${vp.width}x${vp.height}`, foto: f.label, sunting: { gulir: u.gulir, foto: u.foto, diluar: u.diluar }, bantuan: { gulir: ub.gulir }, pratinjau: { gulir: up.gulir, foto: up.foto, diluar: up.diluar } });

      await klikTombol("Kembali menyunting");
      await page.waitForSelector("dialog[open] [data-lapisan-tutup]");
      await klikTombol("Batal");
      await page.waitForFunction(() => !document.querySelector("dialog[open]"));
      const akhir = await page.evaluate(() => ({ html: document.documentElement.style.overflow, y: Math.round(scrollY) }));
      cek(`${nama}: setelah Batal, gulir halaman pulih di posisi semula`, akhir.html === "" && akhir.y === yHalaman, JSON.stringify(akhir));
    }
  }
  writeFileSync(`${T}/dialog-ponsel.json`, JSON.stringify(ringkasan, null, 2));

  /** Desktop: foto dan semua tombol terlihat tanpa menggulir. */
  async function muat(nama) {
    const u = await ukur();
    cek(`${nama}: foto dan tombol terlihat tanpa menggulir, teks utuh`, u.gulir <= 1 && u.diluar.length === 0 && u.fotoDiLayar && u.terpotong.length === 0, JSON.stringify({ gulir: u.gulir, diluar: u.diluar, foto: u.foto }));
  }
  const cekUnggah = (n) => page.waitForFunction((n) => document.body.innerText.includes(`Foto B${n} tersimpan.`), { timeout: 120_000 }, n);

  // ---- Label resi, MOUSE, 1440 dan laptop 1366x657 ----
  await page.setViewport(VP[1440]);
  await pilih("label_resi", "10-resi-simulasi.jpg");
  const petunjuk = await page.$eval("dialog[open] [id$='-petunjuk']", (e) => e.textContent.trim());
  cek("petunjuk resi satu kalimat", petunjuk === "Tarik kotak di atas nomor resi untuk membukanya. Bagian lain akan hitam di hasil akhir.", petunjuk);
  cek("status awal resi", (await status()) === "Seluruh foto tertutup. Tarik kotak di atas nomor resi.");
  cek("tombol Buka bagian lain ada, Tambah bukaan tidak", !!(await (await tombol("Buka bagian lain")).asElement()) && !(await (await tombol("Tambah bukaan")).asElement()));
  cek("Bantuan tertutup secara bawaan", await page.$eval("dialog[open] [data-bantuan-tutup]", (d) => !d.open));
  await muat("1440x900 resi");
  await shot("1440-resi-awal");
  await page.setViewport(VP.laptop);
  await tidur(300);
  await muat("laptop 1366x657 resi");
  await shot("laptop-1366-resi-awal");
  await (await tombol("Lihat hasil")).click();
  await tidur(200);
  cek("resi tanpa bukaan tetap ditolak", /Buka dulu bagian nomor resi/.test(await page.$eval("dialog[open] [role=alert]", (e) => e.textContent)));
  async function seret(x0, y0, x1, y1) {
    const b = await lapisan();
    await page.mouse.move(b.x + b.width * x0, b.y + b.height * y0);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width * x1, b.y + b.height * y1, { steps: 5 });
    await page.mouse.up();
    await tidur(150);
  }
  await seret(0.23, 0.41, 0.86, 0.55);
  cek("mouse: status 1 bagian terbuka", (await status()) === "1 bagian terbuka. Tarik lagi untuk membuka bagian lain.", await status());
  await seret(0.05, 0.05, 0.15, 0.12);
  cek("mouse: status 2 bagian terbuka", (await status()).startsWith("2 bagian terbuka."));
  await (await tombol("Tutup semua lagi")).click();
  await tidur(150);
  cek("Tutup semua lagi", (await jumlah()) === 0 && (await status()).startsWith("Seluruh foto tertutup"));
  await seret(0.23, 0.41, 0.86, 0.55);
  await page.$eval("dialog[open] [data-bantuan-tutup] summary", (s) => s.click());
  await tidur(150);
  const isiBantuan = await page.$eval("dialog[open] [data-bantuan-tutup]", (d) => d.innerText);
  cek("Bantuan berisi petunjuk keyboard dan ubah ukuran", /Shift dan panah/.test(isiBantuan) && /pegangan kuning/.test(isiBantuan));
  await shot("laptop-1366-resi-bantuan-terbuka");
  await page.$eval("dialog[open] [data-bantuan-tutup] summary", (s) => s.click());
  await page.setViewport(VP[1920]);
  await tidur(300);
  await muat("1920x1080 resi");
  await shot("1920-resi-bukaan");
  await (await tombol("Lihat hasil")).click();
  await page.waitForSelector("dialog[open] [data-pratinjau-tutup]");
  await tidur(300);
  const pr = await ukur();
  cek("1920 pratinjau: tombol Unggah terlihat tanpa menggulir", pr.gulir <= 1 && pr.diluar.length === 0, JSON.stringify(pr.diluar));
  await shot("1920-resi-pratinjau");
  await (await tombol("Unggah foto ini")).click();
  await cekUnggah(1);
  cek("mouse: resi terunggah", true);

  // ---- Packing, SENTUH, 375x812 ----
  await page.setViewport(VP[375]);
  await pilih("packing", "01-packing-botol-lengkap.jpg");
  const pt = await page.$eval("dialog[open] [id$='-petunjuk']", (e) => e.textContent.trim());
  cek("petunjuk foto lain satu kalimat", pt.startsWith("Tarik kotak di atas nama, alamat, nomor telepon, barcode, atau wajah untuk menutupnya."), pt);
  cek("status awal foto lain", (await status()) === "Belum ada bagian yang ditutup.");
  await muat("375x812 packing");
  await seretSentuh(0.55, 0.6, 0.9, 0.9);
  cek("sentuh: status 1 bagian tertutup", (await status()) === "1 bagian tertutup. Tarik lagi untuk menutup bagian lain.", await status());
  await shot("375-packing-sentuh");
  {
    const bb = await (await tombol("Lihat hasil")).boundingBox();
    await page.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2);
    await page.waitForSelector("dialog[open] [data-pratinjau-tutup]");
    const ub = await (await tombol("Unggah foto ini")).boundingBox();
    await page.touchscreen.tap(ub.x + ub.width / 2, ub.y + ub.height / 2);
  }
  await cekUnggah(2);
  cek("sentuh: packing terunggah lewat ketukan tanpa menggulir", true);

  // ---- Barang retur, KEYBOARD, 1024 ----
  await page.setViewport(VP[1024]);
  await pilih("barang_retur", "03-retur-tanpa-tutup-di-kemasan.jpg");
  await muat("1024x768 barang retur");
  async function tabKe(teks) {
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      if ((await page.evaluate(() => document.activeElement?.textContent?.trim() ?? "")) === teks) return true;
    }
    return false;
  }
  cek("keyboard: Tab ke Tambah penutup", await tabKe("Tambah penutup"));
  await page.keyboard.press("Enter");
  await tidur(300);
  cek("keyboard: fokus di kotak baru", (await page.evaluate(() => document.activeElement?.getAttribute("data-kotak-tutup"))) === "1");
  const a0 = await page.$eval('dialog[open] [data-kotak-tutup="1"]', (e) => e.getAttribute("aria-label"));
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
  await page.keyboard.down("Shift");
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowDown");
  await page.keyboard.up("Shift");
  const a1 = await page.$eval('dialog[open] [data-kotak-tutup="1"]', (e) => e.getAttribute("aria-label"));
  cek("keyboard: panah dan Shift+panah", a0 !== a1 && /kiri 40%/.test(a1) && /tinggi 17%/.test(a1), `${a0} -> ${a1}`);
  cek("keyboard: status 1 bagian tertutup", (await status()).startsWith("1 bagian tertutup."));
  await page.keyboard.press("Delete");
  await tidur(150);
  cek("keyboard: Delete menghapus, status kembali", (await jumlah()) === 0 && (await status()) === "Belum ada bagian yang ditutup.");
  cek("keyboard: Tab ke Tambah penutup lagi", await tabKe("Tambah penutup"));
  await page.keyboard.press("Enter");
  await tidur(300);
  await shot("1024-retur-keyboard");
  cek("keyboard: Tab ke Lihat hasil", await tabKe("Lihat hasil"));
  await page.keyboard.press("Enter");
  await page.waitForSelector("dialog[open] [data-pratinjau-tutup]");
  cek("keyboard: Tab ke Unggah foto ini", await tabKe("Unggah foto ini"));
  await page.keyboard.press("Enter");
  await cekUnggah(3);
  cek("keyboard: barang retur terunggah", true);

  // ---- Ruang sidang dan /privasi ----
  await page.waitForFunction(() => !document.body.innerText.includes("Mengunggah…"));
  await page.setViewport(VP[1440]);
  await buka(`${BASE}/kasus/${kasusId}`, { waitUntil: "networkidle2" });
  const dekatSetuju = await page.$$eval('section[aria-labelledby="judul-periksa"] a[href="/privasi"]', (l) => l.map((a) => a.textContent.trim()));
  cek("tautan privasi dekat persetujuan AI", dekatSetuju.includes("Apa yang dikirim ke Google"), dekatSetuju.join("|"));
  const teksPeriksa = await page.$eval('section[aria-labelledby="judul-periksa"]', (s) => s.innerText);
  cek("batas pemeriksaan AI tampil dari konfigurasi server", /Batas \d+ pemeriksaan AI per hari untuk setiap pengunjung\./.test(teksPeriksa));

  // Persetujuan AI: teks persis, tidak tercentang dari awal, tombol aktif hanya setelah dicentang.
  // Tombol "Periksa bukti" TIDAK diklik (tanpa panggilan Google).
  const TEKS_SETUJU =
    "Foto yang sudah ditutup dan isi kasus, kecuali nomor pesanan dan tanggal, dikirim ke layanan AI Google dan dapat dipakai untuk mengembangkan produk mereka. Jangan sertakan data pribadi pembeli.";
  const SEKSI = 'section[aria-labelledby="judul-periksa"]';
  const keadaanSetuju = () =>
    page.$eval(SEKSI, (s) => {
      const c = s.querySelector("input[type=checkbox]");
      const b = [...s.querySelectorAll("button")].find((x) => x.textContent.trim() === "Periksa bukti");
      return { teks: c.closest("label").innerText.trim(), dicentang: c.checked, tombolNonaktif: b.disabled };
    });
  for (const w of [1440, 375]) {
    await page.setViewport(VP[w]);
    await buka(`${BASE}/kasus/${kasusId}`, { waitUntil: "networkidle2" });
    const k0 = await keadaanSetuju();
    cek(`${w}: teks persetujuan AI persis teks baru`, k0.teks === TEKS_SETUJU, k0.teks);
    cek(`${w}: persetujuan tidak tercentang dari awal, tombol Periksa bukti nonaktif`, !k0.dicentang && k0.tombolNonaktif);
    await (await page.$(SEKSI)).evaluate((s) => s.scrollIntoView({ block: "center" }));
    await tidur(200);
    await (await page.$(SEKSI)).screenshot({ path: `${T}/${w}-persetujuan-ai.png` });
    await page.$eval(`${SEKSI} input[type=checkbox]`, (c) => c.click());
    const k1 = await keadaanSetuju();
    cek(`${w}: setelah dicentang tombol aktif (tidak diklik)`, k1.dicentang && !k1.tombolNonaktif);
    await (await page.$(SEKSI)).screenshot({ path: `${T}/${w}-persetujuan-ai-dicentang.png` });
    await page.$eval(`${SEKSI} input[type=checkbox]`, (c) => c.click());
    const k2 = await keadaanSetuju();
    cek(`${w}: centang dilepas, tombol nonaktif lagi`, !k2.dicentang && k2.tombolNonaktif);
  }
  await page.setViewport(VP[1440]);

  // ---- Pemeriksaan AI dengan klien tiruan: berjalan, tutup-buka, gagal sibuk, lanjutkan ----
  {
    const RUANG = `${BASE}/kasus/${kasusId}`;
    const PROGRES = "[data-progres-pemeriksaan]";
    const GAGAL = "[data-pesan-gagal]";
    const potret = async (sel, nama) => {
      for (const w of [1440, 375]) {
        // Ganti isMobile membuat puppeteer memuat ulang halaman: tunggu bagian yang dipotret dan angka lama berjalan.
        await page.setViewport(VP[w]);
        await page.waitForSelector(sel, { timeout: 30_000 }).catch(() => {});
        await page
          .waitForFunction(() => !document.querySelector("[data-lama-berjalan]") || /detik|menit/.test(document.querySelector("[data-lama-berjalan]").textContent), { timeout: 10_000 })
          .catch(() => {});
        await tidur(250);
        const el = await page.$(sel);
        if (el) await el.screenshot({ path: `${T}/${w}-${nama}.png` });
        await shot(`${w}-${nama}-halaman`, true);
      }
      await page.setViewport(VP[1440]);
      await page.waitForSelector("main", { timeout: 30_000 });
      await page
        .waitForFunction(() => !document.querySelector("[data-lama-berjalan]") || /detik|menit/.test(document.querySelector("[data-lama-berjalan]").textContent), { timeout: 10_000 })
        .catch(() => {});
    };
    const detikDari = (teks) => {
      const m = /(?:(\d+) menit)?\s*(?:(\d+) detik)?/.exec(teks ?? "");
      return m && (m[1] || m[2]) ? Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0) : null;
    };
    const keadaan = () =>
      page.evaluate(() => ({
        langkah: document.querySelector("[data-langkah-berjalan]")?.textContent?.trim() ?? null,
        lama: document.querySelector("[data-lama-berjalan]")?.textContent?.trim() ?? null,
        selesai: [...document.querySelectorAll("[data-progres-pemeriksaan] li")].filter((li) => /Selesai$/.test(li.querySelector("p")?.textContent?.trim() ?? "")).length,
        gagal: !!document.querySelector("[data-pesan-gagal]"),
      }));

    await buka(RUANG, { waitUntil: "networkidle2" });
    const tiruan = await page.$eval(SEKSI, (s) => s.querySelector("[data-mode-tiruan]")?.textContent?.trim() ?? null);
    cek("mode tiruan aktif: label tampil sebelum Periksa bukti diklik", !!tiruan && /tidak memanggil Google/.test(tiruan), tiruan ?? "label tidak ada; jalankan server dev dengan SANGGAH_AI_TIRUAN=1");
    if (tiruan) {
      await page.$eval(`${SEKSI} input[type=checkbox]`, (c) => c.click());
      await page.evaluate((s) => [...document.querySelector(s).querySelectorAll("button")].find((b) => b.textContent.trim() === "Periksa bukti").click(), SEKSI);
      await page.waitForSelector(PROGRES);
      await page.waitForFunction(() => /detik|menit/.test(document.querySelector("[data-lama-berjalan]")?.textContent ?? ""), { timeout: 30_000 });
      const teksProgres = await page.$eval(PROGRES, (s) => s.innerText);
      cek("berjalan: perkiraan 1 sampai 4 menit tampil", /biasanya 1 sampai 4 menit/.test(teksProgres));
      cek("berjalan: langkah yang sedang berjalan dan lama berjalan tampil", /Langkah/.test(teksProgres) && /Sudah berjalan/.test(teksProgres));
      cek("berjalan: seller diberi tahu halaman boleh ditutup", /Halaman ini boleh ditutup/.test(teksProgres));
      await potret(PROGRES, "pemeriksaan-berjalan");

      // Tutup halaman sungguhan, tunggu, lalu buka lagi di tab baru dengan sesi yang sama.
      const sebelum = await keadaan();
      const lama = page;
      page = await konteks.newPage();
      page.setDefaultTimeout(120_000);
      pasangPendengar(page);
      await lama.close();
      await tidur(5_000);
      await page.setViewport(VP[1440]);
      await buka(RUANG, { waitUntil: "networkidle2" });
      await page.waitForFunction(
        () => !!document.querySelector("[data-pesan-gagal]") || /detik|menit/.test(document.querySelector("[data-lama-berjalan]")?.textContent ?? ""),
        { timeout: 30_000 },
      );
      const sesudah = await keadaan();
      const maju = sesudah.gagal || sesudah.selesai > sebelum.selesai || (detikDari(sesudah.lama) ?? 0) >= (detikDari(sebelum.lama) ?? 0) + 5;
      cek(
        "tutup lalu buka lagi: pemeriksaan tetap berjalan di server",
        maju,
        `sebelum ${sebelum.lama}/${sebelum.selesai} selesai, sesudah ${sesudah.gagal ? "gagal (sudah berakhir)" : `${sesudah.lama}/${sesudah.selesai} selesai`}`,
      );

      await page.waitForSelector(GAGAL, { timeout: 180_000 });
      const teksGagal = await page.$eval(GAGAL, (s) => s.innerText);
      cek("gagal sibuk: pesan menyebut layanan sibuk dan bukan karena foto", /sedang sibuk/.test(teksGagal) && /Ini bukan karena foto Anda/.test(teksGagal), teksGagal.slice(0, 160));
      cek("gagal sibuk: langkah berikutnya dan tombol Lanjutkan pemeriksaan", /tidak dibaca ulang/.test(teksGagal) && /Lanjutkan pemeriksaan/.test(teksGagal));
      await potret(GAGAL, "pemeriksaan-gagal-sibuk");

      await page.evaluate((s) => [...document.querySelector(s).querySelectorAll("button")].find((b) => b.textContent.trim() === "Lanjutkan pemeriksaan").click(), GAGAL);
      await page.waitForSelector(PROGRES);
      await page.waitForFunction(() => /detik|menit/.test(document.querySelector("[data-lama-berjalan]")?.textContent ?? ""), { timeout: 30_000 });
      await potret(PROGRES, "pemeriksaan-lanjut-berjalan");

      await page.waitForFunction(() => !document.querySelector("[data-progres-pemeriksaan]") && document.body.innerText.includes("Hasil pemeriksaan AI"), { timeout: 240_000 });
      const teksHasil = await page.evaluate(() => document.body.innerText);
      cek("lanjutan selesai: foto tidak dibaca ulang", /tanpa membaca foto ulang/.test(teksHasil));
      cek("lanjutan selesai: model foto yang dipakai tampil di hasil", /foto: tiruan-/.test(teksHasil));
      await potret('[aria-labelledby="judul-rencana"]', "pemeriksaan-lanjut-selesai");
    }
  }

  // ---- Lanjutan uji argumen setelah Lanjutkan pemeriksaan (Pembela/Penguji gagal), 4 skenario tiruan, 375 dan 1440 ----
  await ujiLanjutan({ browser, BASE, VP, FOTO, T, cek, pembersih, galatJs });
  await ujiIdentitas({ browser, BASE, VP, FOTO, T, cek, pembersih, galatJs });
  await ujiArgumen({ browser, BASE, VP, FOTO, T, cek, pembersih, galatJs });
  await ujiTanpaRetur({ browser, BASE, VP, FOTO, T, cek, pembersih, galatJs });
  if (penjaga) await ujiAksesSesi({ browser, BASE, VP, FOTO, cek, pembersih, galatJs, q: penjaga.baca });
  else cek("[akses] uji dua sesi butuh DATABASE_URL untuk memeriksa data A", false);

  await buka(`${BASE}/privasi`, { waitUntil: "networkidle2" });
  const ring = await page.$eval("[data-ringkasan-privasi]", (d) => [...d.querySelectorAll("dt")].map((x) => x.textContent.trim()));
  cek(
    "/privasi: ringkasan memisahkan perangkat, Sanggah, dan nomor telepon/email",
    ring[0] === "Tidak pernah keluar dari perangkat Anda" && ring[1] === "Disimpan di Sanggah, tidak dikirim ke Google" && ring[2] === "Nomor telepon dan email",
    ring.join(" | "),
  );

  const HALAMAN = [
    ["/", "beranda"],
    ["/kasus", "daftar"],
    ["/kasus/baru", "formulir"],
    [`/kasus/baru?kasus=${kasusId}`, "langkah-foto"],
    [`/kasus/${kasusId}`, "ruang-sidang"],
    ["/kasus/sim-0412", "kasus-contoh"],
    ["/kasus/tutup-botol-hilang", "kasus-contoh-asli"],
    ["/kasus/sim-0412/berkas", "berkas-contoh"],
    ["/riwayat", "riwayat"],
    ["/privasi", "privasi"],
    ["/tidak-ada", "404"],
  ];
  const tata = [];
  for (const w of [375, 1024, 1440, 1920]) {
    await page.setViewport(VP[w]);
    for (const [jalur, n] of HALAMAN) {
      const r = await langkahHalaman(`${w} ${jalur}`, async () => {
        await page.goto(`${BASE}${jalur}`, { waitUntil: "networkidle2" });
        await page.waitForFunction(() => document.readyState === "complete", { timeout: 30_000 });
        await tidur(300);
        const ukur = await page.evaluate(() => {
        const main = document.querySelector("main") ?? document.body;
        let kiri = Infinity;
        let kanan = 0;
        for (const el of main.querySelectorAll("h1, h2, h3, p, li, table, img, canvas, form, section, article, svg")) {
          const b = el.getBoundingClientRect();
          if (b.width < 2 || b.height < 2) continue;
          kiri = Math.min(kiri, b.left);
          kanan = Math.max(kanan, b.right);
        }
        return { lebarDok: document.documentElement.scrollWidth, kiri: Math.round(kiri), sisaKanan: Math.round(innerWidth - kanan) };
        });
        // Kata yang menempel tanpa spasi sungguhan (hanya margin CSS) salah dibaca pembaca layar dan saat disalin.
        if (w === 1440) ukur.spasiHilang = await page.evaluate(`(${cariSpasiHilang.toString()})()`);
        // Label, nama tombol, alt gambar, satu h1, dan rujukan id: di lebar ponsel dan desktop.
        if (w === 375 || w === 1440) ukur.a11y = await page.evaluate(`(${cariMasalahA11y.toString()})()`);
        await shot(`${w}-${n}`, true);
        return ukur;
      });
      tata.push({ w, jalur, ...r });
      if (w >= 1440) cek(`${w} ${jalur}: isi seimbang kiri-kanan`, Math.abs(r.kiri - r.sisaKanan) <= 120, `kiri ${r.kiri}, kanan ${r.sisaKanan}`);
      cek(`${w} ${jalur}: tanpa gulir samping`, r.lebarDok <= w, `${r.lebarDok}`);
      if (r.a11y) cek(`${w} ${jalur}: aksesibilitas dasar (label, nama tombol, alt, h1, rujukan id)`, r.a11y.length === 0, r.a11y.slice(0, 3).map((m) => `${m.jenis}: ${m.info}`).join(" ; "));
      if (r.spasiHilang) cek(`${jalur}: tidak ada kata yang menempel tanpa spasi`, r.spasiHilang.length === 0, r.spasiHilang.slice(0, 3).map((x) => `${x.kiri}|${x.kanan}`).join(" ; "));
    }
  }
  writeFileSync(`${T}/tata-letak.json`, JSON.stringify(tata, null, 2));

  // ---- Hapus kasus uji lewat tombol (alur pengguna) ----
  await page.setViewport(VP[1440]);
  await buka(`${BASE}/kasus/${kasusId}`, { waitUntil: "networkidle2" });
  await page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Hapus kasus ini sekarang").click());
  await tidur(300);
  await Promise.all([
    page.waitForFunction(() => location.search.includes("dihapus=1"), { timeout: 120_000 }),
    page.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Ya, hapus permanen").click()),
  ]);
  pembersih.lepas(kasusId);
  const sesudah = await buka(`${BASE}/kasus/${kasusId}`, { waitUntil: "domcontentloaded" });
  cek("kasus uji dihapus lewat tombol (halaman kasus memberi 404)", sesudah.status() === 404, `${sesudah.status()}`);
  cek("tanpa galat JavaScript", galatJs.length === 0, galatJs.slice(0, 3).join(" | "));
  cek("tanpa pelanggaran Content-Security-Policy di semua halaman (unggah, foto, cetak)", galatCsp.length === 0, galatCsp.slice(0, 3).join(" | "));
  if (penjaga) {
    const d = await penjaga.periksa();
    cek(
      "data pengunjung utuh: tidak ada pembersihan kecil saat kasus uji dibuat (mode tiruan)",
      d.logKasusBaru === 0 && (d.hilang === 0 || d.logCronAtauManual > 0),
      `kasus pengunjung sebelum uji ${penjaga.jumlahAwal} (kedaluwarsa ${penjaga.jumlahKedaluwarsa}), hilang ${d.hilang}, log kasus_baru ${d.logKasusBaru}, log cron/manual ${d.logCronAtauManual}`,
    );
  } else cek("data pengunjung utuh", false, "DATABASE_URL tidak terbaca");
  cek("frame halaman terlepas diulang paling banyak sekali per langkah (galat alat uji, dicatat)", true, ulangTerlepas.length ? ulangTerlepas.join("; ") : "tidak ada");
} catch (e) {
  cek("uji berjalan sampai selesai", false, e instanceof Error ? e.message.slice(0, 300) : String(e));
} finally {
  const { terhapus, gagal } = await pembersih.bersihkan();
  for (const t of terhapus) console.log(`Kasus uji dibersihkan: ${t.id} (${t.hasil})`);
  if (kasusId && !gagal.length) console.log(`Tidak ada kasus uji tersisa (kasus ${kasusId}).`);
  if (gagal.length) cek("semua kasus uji terhapus", false, gagal.join(", "));
  lepasPenghentian();
  await browser.close().catch(() => {});
  writeFileSync(`${T}/hasil-e2e.json`, JSON.stringify(hasil, null, 2));
  const g = hasil.filter((h) => !h.ok);
  console.log(`\n${hasil.length - g.length}/${hasil.length} lulus. Tangkapan layar: ${T}`);
  process.exitCode = g.length ? 1 : 0;
}
