// Uji browser argumen Pembela dan Penguji dengan klien AI tiruan (tanpa Google), skenario [tiruan:argumen]:
// Pembela menyusun tiga argumen, Penguji menilainya bertahan (P1), lemah (P2), dan gugur (P3), masing-masing dengan
// Celah dan Penilaian. Alurnya seperti seller: lihat argumen di 375 dan 1440 px, buka Setujui, pilih argumen,
// ubah kalimat, setujui, lalu buka berkas banding. Putaran pertama di 375 px (P1 diubah, P2 tidak dipakai), putaran
// kedua di 1440 px lewat "Ubah pilihan argumen" (P2 dipakai lagi dan diubah). Berkas diperiksa: hanya argumen yang
// dicentang, dengan kalimat seller; argumen gugur tidak ikut; Celah Penguji tidak ikut tercetak.
// Kasus uji dicatat ke pembersih begitu terbuat dan dihapus di akhir uji.

import { idKasusDariUrl } from "./pembersih.mjs";
import { cariSpasiHilang } from "./spasi-teks.mjs";
import { cariMasalahA11y } from "./a11y-dasar.mjs";

const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const SEKSI = 'section[aria-labelledby="judul-periksa"]';
const PUTUSAN = 'section[aria-labelledby="judul-putusan"]';

/** Teks Penguji tiruan (src/lib/agen/klien-tiruan.ts, pengujiTiruanArgumen). */
const HARAP = {
  P1: { status: "Bertahan", celah: "Sisi bawah tidak difoto dari dekat", penilaian: "Dua foto memperlihatkan bentuk dan permukaan yang cocok" },
  P2: { status: "Lemah", celah: "Penerimaan paket belum terbukti", penilaian: "bukti kemasan saat diterima masih kurang" },
  P3: { status: "Gugur", celah: "Selotip di sudut kanan terlihat sudah terbuka", penilaian: "pernyataan segel tidak cocok" },
};
const TEKS_P1 = "Badan barang di foto packing dan foto retur sama utuh, menurut pengecekan seller.";
const TEKS_P2 = "Foto retur memperlihatkan isi paket retur yang diterima seller, menurut pengecekan seller.";

/** @param {{ browser: import("puppeteer-core").Browser, BASE: string, VP: Record<string, object>, FOTO: string, T: string,
 *  cek: (n: string, ok: unknown, info?: string) => void, pembersih: { catat: Function }, galatJs: string[] }} c */
export async function ujiArgumen(c) {
  const { browser, BASE, VP, FOTO, T, pembersih, galatJs } = c;
  const cek = (n, ok, info) => c.cek(`[argumen] ${n}`, ok, info);
  const ktk = await browser.createBrowserContext();
  const page = await ktk.newPage();
  page.setDefaultTimeout(120_000);
  page.on("pageerror", (e) => galatJs.push(`[argumen] ${e.message.slice(0, 200)}`));
  try {
    await page.setViewport(VP[1440]);
    await page.goto(`${BASE}/kasus/baru`, { waitUntil: "networkidle2" });
    const ketik = (n, v) => page.type(`[name="${n}"]`, v);
    await ketik("nomorPesanan", "SIM-UJI-ARGUMEN");
    await ketik("produk", "Botol minum 1 liter [tiruan:argumen]");
    await page.$eval('[name="jumlah"]', (el) => (el.value = "1"));
    await ketik("alasanPembeli", "Tutup botol tidak ada");
    await ketik("tuntutan", "Pengembalian dana");
    await page.$eval('[name="batasBanding"]', (el, v) => (el.value = v), new Date(Date.now() + 7 * 3600_000 + 3 * 86400_000).toISOString().slice(0, 16));
    await page.$eval('[name="pernyataanData"]', (e) => e.click());
    await Promise.all([page.waitForFunction(() => location.search.includes("kasus="), { timeout: 120_000 }), page.$eval("button[type=submit]", (e) => e.click())]);
    const id = idKasusDariUrl(page.url());
    if (!id) throw new Error("kasus uji tidak terbuat");
    const sesi = (await page.cookies(BASE)).find((x) => x.name === "sanggah_sesi");
    pembersih.catat(id, { cookie: { name: sesi.name, value: sesi.value, domain: sesi.domain, path: sesi.path, httpOnly: true }, sisaLama: true });
    cek("kasus uji terbuat dan dicatat untuk dihapus", true, id);

    for (const [n, [jenis, berkas]] of [["packing", "01-packing-botol-lengkap.jpg"], ["barang_retur", "04-retur-tanpa-tutup-di-lantai.jpg"]].entries()) {
      await page.waitForFunction(() => !document.body.innerText.includes("Mengunggah…"));
      await page.select('select[aria-describedby$="-jenis-bantuan"]', jenis);
      await (await page.waitForSelector("input[type=file]:not([disabled])")).uploadFile(`${FOTO}/${berkas}`);
      await page.waitForSelector("dialog[open] [data-lapisan-tutup]");
      await tidur(300);
      await page.evaluate(() => [...document.querySelectorAll("dialog[open] button")].find((b) => b.textContent.trim() === "Tambah penutup").click());
      await tidur(200);
      await page.evaluate(() => [...document.querySelectorAll("dialog[open] button")].find((b) => b.textContent.trim() === "Lihat hasil").click());
      await page.waitForSelector("dialog[open] [data-pratinjau-tutup]");
      await page.evaluate(() => [...document.querySelectorAll("dialog[open] button")].find((b) => b.textContent.trim() === "Unggah foto ini").click());
      await page.waitForFunction((k) => document.body.innerText.includes(`Foto B${k} tersimpan.`), { timeout: 120_000 }, n + 1);
    }

    const RUANG = `${BASE}/kasus/${id}`;
    await page.goto(RUANG, { waitUntil: "networkidle2" });
    const tiruan = await page.$eval(SEKSI, (x) => x.querySelector("[data-mode-tiruan]")?.textContent ?? null);
    cek("label Mode tiruan terlihat sebelum Periksa bukti", !!tiruan, tiruan ?? "jalankan server dev dengan SANGGAH_AI_TIRUAN=1");
    if (!tiruan) return;
    for (let i = 0; i < 20; i++) {
      const k = await page.$eval(SEKSI, (x) => {
        const cb = x.querySelector("input[type=checkbox]");
        const b = [...x.querySelectorAll("button")].find((y) => y.textContent.trim() === "Periksa bukti");
        return { dicentang: cb.checked, aktif: !b.disabled };
      });
      if (k.aktif) break;
      if (k.dicentang) await page.$eval(`${SEKSI} input[type=checkbox]`, (x) => x.click());
      await tidur(200);
      await page.$eval(`${SEKSI} input[type=checkbox]`, (x) => x.click());
      await tidur(300);
    }
    await page.evaluate((sel) => [...document.querySelector(sel).querySelectorAll("button")].find((b) => b.textContent.trim() === "Periksa bukti").click(), SEKSI);
    await page.waitForFunction(() => document.querySelectorAll('article[id^="argumen-penguji-"]').length >= 3, { timeout: 300_000 });

    // Tampilan argumen setelah muat ulang, di kedua lebar.
    for (const w of [375, 1440]) {
      await page.setViewport(VP[w]);
      await page.goto(RUANG, { waitUntil: "networkidle2" });
      await tidur(300);
      const d = await page.evaluate(() => {
        const ambil = (pihak) =>
          [...document.querySelectorAll(`article[id^="argumen-${pihak}-"]`)].map((a) => {
            const dd = [...a.querySelectorAll("dt")].map((dt) => [dt.textContent.trim(), dt.nextElementSibling?.textContent.trim() ?? ""]);
            const r = a.getBoundingClientRect();
            return { id: a.id, teks: a.innerText, dd: Object.fromEntries(dd), muat: r.width > 0 && r.right <= window.innerWidth + 1 };
          });
        return { pembela: ambil("pembela"), penguji: ambil("penguji"), gulirSamping: document.documentElement.scrollWidth > window.innerWidth + 1 };
      });
      cek(`${w}: tiga argumen Pembela tampil`, d.pembela.length === 3, d.pembela.map((a) => a.id).join(", "));
      for (const [kode, h] of Object.entries(HARAP)) {
        const b = d.penguji.find((x) => x.id === `argumen-penguji-${kode}`);
        cek(
          `${w}: Penguji ${kode} berstatus ${h.status} dengan Celah dan Penilaian`,
          !!b && b.teks.includes(h.status) && (b.dd.Celah ?? "").includes(h.celah) && (b.dd.Penilaian ?? "").includes(h.penilaian),
          b ? `${(b.dd.Celah ?? "-").slice(0, 60)} | ${(b.dd.Penilaian ?? "-").slice(0, 60)}` : "tidak ada",
        );
      }
      cek(`${w}: argumen muat di layar tanpa gulir samping`, [...d.pembela, ...d.penguji].every((a) => a.muat) && !d.gulirSamping);
      const el = await page.$('article[id="argumen-penguji-P1"]');
      if (el) {
        await el.evaluate((e) => e.scrollIntoView({ block: "start" }));
        await page.evaluate(() => window.scrollBy(0, -120));
        await tidur(150);
        await page.screenshot({ path: `${T}/argumen-uji-${w}.png` });
      }
    }

    // Putaran keputusan: 375 px (P1 diubah, P2 tidak dipakai), lalu 1440 px (P2 dipakai lagi dan diubah).
    const putaran = [
      { w: 375, tombol: "Setujui", pakai: { P1: true, P2: false, P3: false }, ubah: { P1: TEKS_P1 }, harap: ["P1"] },
      { w: 1440, tombol: "Ubah pilihan argumen", pakai: { P1: true, P2: true, P3: false }, ubah: { P2: TEKS_P2 }, harap: ["P1", "P2"] },
    ];
    for (const [i, pt] of putaran.entries()) {
      await page.setViewport(VP[pt.w]);
      await page.goto(RUANG, { waitUntil: "networkidle2" });
      await tidur(300);
      await page.evaluate((sel, t) => [...document.querySelector(sel).querySelectorAll("button")].find((b) => b.textContent.trim() === t).click(), PUTUSAN, pt.tombol);
      await page.waitForSelector(`${PUTUSAN} fieldset`);
      const awal = await page.evaluate((sel) => {
        const kotak = {};
        for (const l of document.querySelectorAll(`${sel} fieldset label`)) {
          const m = /Pakai argumen (P\d)/.exec(l.textContent);
          if (m) kotak[m[1]] = l.querySelector("input[type=checkbox]").checked;
        }
        return kotak;
      }, PUTUSAN);
      if (i === 0) cek(`${pt.w}: bawaan: argumen bertahan dan lemah dicentang, argumen gugur tidak`, awal.P1 && awal.P2 && !awal.P3, JSON.stringify(awal));
      else cek(`${pt.w}: pilihan sebelumnya terbawa (P1 dipakai, P2 dan P3 tidak)`, awal.P1 && !awal.P2 && !awal.P3, JSON.stringify(awal));
      for (const [kode, mau] of Object.entries(pt.pakai)) {
        if (awal[kode] !== mau) {
          await page.evaluate((sel, k) => {
            const l = [...document.querySelectorAll(`${sel} fieldset label`)].find((x) => x.textContent.includes(`Pakai argumen ${k}`));
            l.querySelector("input[type=checkbox]").click();
          }, PUTUSAN, kode);
          await tidur(150);
        }
      }
      for (const [kode, teks] of Object.entries(pt.ubah)) {
        const ta = await page.evaluateHandle((sel, k) => {
          const l = [...document.querySelectorAll(`${sel} fieldset label`)].find((x) => x.textContent.trim() === `Teks ${k}`);
          return document.getElementById(l.htmlFor);
        }, PUTUSAN, kode);
        await ta.focus();
        await page.keyboard.down("Control");
        await page.keyboard.press("A");
        await page.keyboard.up("Control");
        await page.keyboard.press("Backspace");
        await page.keyboard.type(teks);
        await tidur(150);
        const tanda = await page.evaluate((sel) => document.querySelector(sel).innerText.includes("Diubah seller, belum diuji ulang oleh Penguji"), PUTUSAN);
        cek(`${pt.w}: ${kode} diubah: tanda "Diubah seller, belum diuji ulang oleh Penguji" tampil`, tanda);
      }
      const tombolKirim = await page.$eval(`${PUTUSAN} form button[type=submit]`, (b) => b.textContent.trim());
      cek(`${pt.w}: tombol kirim menyebut jumlah argumen yang dicentang`, tombolKirim.includes(`dengan ${pt.harap.length} argumen`), tombolKirim);
      const spasiRuang = await page.evaluate(`(${cariSpasiHilang.toString()})()`);
      const a11y = await page.evaluate(`(${cariMasalahA11y.toString()})()`);
      cek(`${pt.w}: formulir Setujui dan argumen lolos aksesibilitas dasar`, a11y.length === 0, a11y.slice(0, 3).map((m) => `${m.jenis}: ${m.info}`).join(" ; "));
      cek(`${pt.w}: Ruang sidang dengan argumen tanpa kata yang menempel`, spasiRuang.length === 0, spasiRuang.slice(0, 3).map((x) => `${x.kiri}|${x.kanan}`).join(" ; "));
      await page.screenshot({ path: `${T}/argumen-setujui-${pt.w}.png` });
      await page.$eval(`${PUTUSAN} form button[type=submit]`, (b) => b.click());
      await page.waitForFunction((sel) => document.querySelector(sel)?.innerText.includes("Disetujui seller"), { timeout: 60_000 }, PUTUSAN);
      cek(`${pt.w}: keputusan tersimpan sebagai Disetujui seller`, true);

      // Buka berkas lewat tautan di Ruang sidang, seperti seller.
      const href = await page.evaluate(() => [...document.querySelectorAll("a")].find((a) => /\/berkas(\?|$)/.test(a.getAttribute("href") ?? ""))?.getAttribute("href") ?? null);
      cek(`${pt.w}: tautan berkas banding tersedia`, !!href, href ?? "-");
      if (!href) continue;
      await Promise.all([page.waitForNavigation({ waitUntil: "networkidle2" }), page.evaluate(() => [...document.querySelectorAll("a")].find((a) => /\/berkas(\?|$)/.test(a.getAttribute("href") ?? "")).click())]);
      const b = await page.evaluate(() => {
        const s = document.querySelector('section[aria-labelledby="b-argumen"]');
        return {
          argumen: [...(s?.querySelectorAll("li.berkas-argumen") ?? [])].map((li) => li.innerText),
          gulirSamping: document.documentElement.scrollWidth > window.innerWidth + 1,
        };
      });
      const semua = b.argumen.join("\n");
      const spasiBerkas = await page.evaluate(`(${cariSpasiHilang.toString()})()`);
      cek(`${pt.w}: berkas banding tanpa kata yang menempel`, spasiBerkas.length === 0, spasiBerkas.slice(0, 3).map((x) => `${x.kiri}|${x.kanan}`).join(" ; "));
      cek(`${pt.w}: berkas memuat ${pt.harap.length} argumen yang dicentang`, b.argumen.length === pt.harap.length, `${b.argumen.length} argumen`);
      cek(`${pt.w}: berkas memakai kalimat seller untuk P1`, semua.includes(TEKS_P1));
      if (pt.harap.includes("P2")) cek(`${pt.w}: berkas memakai kalimat seller untuk P2`, semua.includes(TEKS_P2));
      else cek(`${pt.w}: argumen P2 yang tidak dicentang tidak ada di berkas`, !semua.includes("paket retur yang diterima seller beserta isinya") && !semua.includes(TEKS_P2));
      cek(`${pt.w}: argumen gugur P3 tidak ada di berkas`, !semua.includes("tersegel rapat"));
      cek(`${pt.w}: berkas tanpa gulir samping`, !b.gulirSamping);
      await page.screenshot({ path: `${T}/argumen-berkas-${pt.w}.png`, fullPage: true });
      await page.emulateMediaType("print");
      const cetak = await page.evaluate(() => document.body.innerText);
      await page.emulateMediaType(null);
      cek(
        `${pt.w}: tampilan cetak tanpa Celah Penguji dan tanpa tanda "Diubah seller"`,
        !Object.values(HARAP).some((h) => cetak.includes(h.celah)) && !cetak.includes("Diubah seller") && cetak.includes(TEKS_P1),
      );
    }
  } catch (e) {
    cek("skenario selesai tanpa galat", false, String(e?.message ?? e).slice(0, 200));
  } finally {
    await ktk.close().catch(() => {});
  }
}
