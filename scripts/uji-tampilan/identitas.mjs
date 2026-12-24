// Uji browser identitas barang dan keterangan model foto cadangan dengan klien AI tiruan (tanpa Google).
// Setiap skenario memakai konteks browser (sesi) sendiri dan satu kasus uji yang dicatat ke pembersih begitu terbuat.
// Skenario (penanda di nama produk, lihat src/lib/agen/klien-tiruan.ts), kategori "Barang retur tidak lengkap":
//   barang-berbeda  pembaca foto menilai barang di foto retur berbeda (warna): "Barang berbeda", arah belum pasti, dan
//                   saran memeriksa kategori kasus.
//   cadangan        permintaan foto pertama sibuk, foto dibaca model cadangan: keterangan model cadangan di hasil dan
//                   alasannya di langkah membaca foto; identitas "Barang yang sama" dengan beda cahaya tidak dihitung.
// Butuh server dev dengan SANGGAH_AI_TIRUAN=1 dan GEMINI_MODEL_FOTO_CADANGAN=gemini-3.6-flash (dari .env.local).
// Setiap keadaan diperiksa di 375 dan 1440 px setelah halaman dimuat ulang.

import { idKasusDariUrl } from "./pembersih.mjs";

const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const SEKSI = 'section[aria-labelledby="judul-periksa"]';

/** @param {{ browser: import("puppeteer-core").Browser, BASE: string, VP: Record<string, object>, FOTO: string, T: string,
 *  cek: (n: string, ok: unknown, info?: string) => void, pembersih: { catat: Function }, galatJs: string[] }} c */
export async function ujiIdentitas(c) {
  await Promise.all(["barang-berbeda", "cadangan"].map((s) => jalankanSkenario(c, s)));
}

async function jalankanSkenario(c, s) {
  const { browser, BASE, VP, FOTO, T, pembersih, galatJs } = c;
  const cek = (n, ok, info) => c.cek(`[${s}] ${n}`, ok, info);
  const ktk = await browser.createBrowserContext();
  const page = await ktk.newPage();
  page.setDefaultTimeout(120_000);
  page.on("pageerror", (e) => galatJs.push(`[${s}] ${e.message.slice(0, 200)}`));
  try {
    await page.setViewport(VP[1440]);
    await page.goto(`${BASE}/kasus/baru`, { waitUntil: "networkidle2" });
    const ketik = (n, v) => page.type(`[name="${n}"]`, v);
    await ketik("nomorPesanan", `SIM-UJI-IDENT-${s}`.slice(0, 30));
    await ketik("produk", `Botol minum 1 liter [tiruan:${s}]`);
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
    // Hasil selesai: bagian identitas barang muncul (halaman memantau status lalu memuat ulang data).
    await page.waitForSelector("[data-identitas]", { timeout: 300_000 });

    for (const w of [375, 1440]) {
      await page.setViewport(VP[w]);
      await page.goto(RUANG, { waitUntil: "networkidle2" });
      await tidur(300);
      const d = await page.evaluate(() => {
        const idn = document.querySelector("[data-identitas]");
        const langkahFoto = [...document.querySelectorAll('[aria-labelledby="judul-rencana"] li')].find((li) =>
          /Membaca dan membandingkan foto/.test(li.textContent) && !/Rencana:/.test(li.textContent),
        );
        const r = idn?.getBoundingClientRect();
        return {
          hasil: idn?.getAttribute("data-identitas") ?? null,
          teks: idn?.innerText ?? "",
          saran: !!document.querySelector("[data-saran-kategori]"),
          arah: document.querySelector('[aria-labelledby="judul-arah"]')?.innerText ?? "",
          cadangan: document.querySelector("[data-model-cadangan]")?.innerText ?? null,
          keterangan: document.querySelector("[data-model-cadangan]")?.parentElement?.innerText ?? "",
          langkahFoto: langkahFoto?.innerText ?? "",
          muat: !!r && r.width > 0 && r.right <= window.innerWidth + 1,
          gulirSamping: document.documentElement.scrollWidth > window.innerWidth + 1,
        };
      });
      if (s === "barang-berbeda") {
        cek(
          `${w}: identitas "Barang berbeda" dengan ciri dari kedua foto, dalam bahasa biasa`,
          d.hasil === "berbeda" && /Barang berbeda/.test(d.teks) && /warna: badan bening di foto awal B1, badan cokelat di foto retur B2/.test(d.teks),
          d.teks.replace(/\s+/g, " ").slice(0, 200),
        );
        cek(`${w}: kategori tidak lengkap dengan barang berbeda: arah belum pasti dan saran memeriksa kategori`, /Belum pasti/.test(d.arah) && d.saran, d.arah.replace(/\s+/g, " ").slice(0, 80));
        cek(`${w}: foto dibaca model utama, tanpa keterangan model cadangan`, d.cadangan === null);
      } else {
        cek(
          `${w}: keterangan model cadangan tampil di hasil`,
          !!d.cadangan && /\(model cadangan\)/.test(d.keterangan) && /model cadangan karena model foto utama sedang sibuk, kuotanya hari ini habis, atau tidak menjawab dalam 90 detik/.test(d.cadangan),
          (d.cadangan ?? "tidak ada (periksa GEMINI_MODEL_FOTO_CADANGAN di .env.local)").slice(0, 160),
        );
        cek(`${w}: langkah membaca foto menyebut model cadangan dan alasannya`, /model cadangan, karena model foto utama sedang sibuk/.test(d.langkahFoto), d.langkahFoto.replace(/\s+/g, " ").slice(0, 200));
        cek(
          `${w}: identitas "Barang yang sama"; beda cahaya tidak dihitung sebagai barang berbeda`,
          d.hasil === "sama" && /Barang yang sama/.test(d.teks) && /Tidak dihitung sebagai tanda barang berbeda: cahaya/.test(d.teks) && !d.saran,
          d.teks.replace(/\s+/g, " ").slice(0, 200),
        );
      }
      cek(`${w}: bagian identitas muat di layar tanpa gulir samping`, d.muat && !d.gulirSamping);
      for (const [nama, sel] of [["identitas", "[data-identitas]"], ...(s === "cadangan" ? [["model-cadangan", "[data-model-cadangan]"]] : [])]) {
        const el = await page.$(sel);
        if (!el) continue;
        await el.evaluate((e) => e.scrollIntoView({ block: "start" }));
        await page.evaluate(() => window.scrollBy(0, -80));
        await tidur(150);
        await page.screenshot({ path: `${T}/identitas-${s}-${nama}-${w}.png` });
      }
    }
  } catch (e) {
    cek("skenario selesai tanpa galat", false, String(e?.message ?? e).slice(0, 200));
  } finally {
    await ktk.close().catch(() => {});
  }
}
