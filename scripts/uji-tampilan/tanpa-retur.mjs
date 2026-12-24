// Uji browser kasus tanpa foto barang retur (tahap 7H) dengan klien AI tiruan (tanpa Google):
// - sebelum Periksa bukti, pemberitahuan foto retur tampil di 375 dan 1440 px (hasil kemungkinan Belum pasti, memakai
//   satu jatah harian, seller tetap boleh melanjutkan) dan tombol tetap aktif setelah persetujuan dicentang;
// - pemeriksaan tiruan selesai sampai saran akhir: arah Belum pasti dengan alasan bahwa belum ada foto barang retur.
// Kasus uji dicatat ke pembersih begitu terbuat dan dihapus di akhir uji.

import { idKasusDariUrl } from "./pembersih.mjs";

const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const SEKSI = 'section[aria-labelledby="judul-periksa"]';

/** @param {{ browser: import("puppeteer-core").Browser, BASE: string, VP: Record<string, object>, FOTO: string, T: string,
 *  cek: (n: string, ok: unknown, info?: string) => void, pembersih: { catat: Function }, galatJs: string[] }} c */
export async function ujiTanpaRetur(c) {
  const { browser, BASE, VP, FOTO, T, pembersih, galatJs } = c;
  const cek = (n, ok, info) => c.cek(`[tanpa-retur] ${n}`, ok, info);
  const ktk = await browser.createBrowserContext();
  const page = await ktk.newPage();
  page.setDefaultTimeout(120_000);
  page.on("pageerror", (e) => galatJs.push(`[tanpa-retur] ${e.message.slice(0, 200)}`));
  try {
    await page.setViewport(VP[1440]);
    await page.goto(`${BASE}/kasus/baru`, { waitUntil: "networkidle2" });
    const ketik = (n, v) => page.type(`[name="${n}"]`, v);
    await ketik("nomorPesanan", "SIM-UJI-TANPA-RETUR");
    await ketik("produk", "Botol minum 1 liter");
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

    // Hanya foto packing: kategori "tidak lengkap" membutuhkan foto barang retur untuk perbandingan.
    await page.select('select[aria-describedby$="-jenis-bantuan"]', "packing");
    await (await page.waitForSelector("input[type=file]:not([disabled])")).uploadFile(`${FOTO}/01-packing-botol-lengkap.jpg`);
    await page.waitForSelector("dialog[open] [data-lapisan-tutup]");
    await tidur(300);
    await page.evaluate(() => [...document.querySelectorAll("dialog[open] button")].find((b) => b.textContent.trim() === "Tambah penutup").click());
    await tidur(200);
    await page.evaluate(() => [...document.querySelectorAll("dialog[open] button")].find((b) => b.textContent.trim() === "Lihat hasil").click());
    await page.waitForSelector("dialog[open] [data-pratinjau-tutup]");
    await page.evaluate(() => [...document.querySelectorAll("dialog[open] button")].find((b) => b.textContent.trim() === "Unggah foto ini").click());
    await page.waitForFunction(() => document.body.innerText.includes("Foto B1 tersimpan."), { timeout: 120_000 });

    const RUANG = `${BASE}/kasus/${id}`;
    for (const w of [375, 1440]) {
      await page.setViewport(VP[w]);
      await page.goto(RUANG, { waitUntil: "networkidle2" });
      await tidur(300);
      const d = await page.evaluate((sel) => {
        const s = document.querySelector(sel);
        const n = s?.querySelector("[data-foto-pembanding-kurang]");
        const r = n?.getBoundingClientRect();
        const tombol = [...(s?.querySelectorAll("button") ?? [])].find((b) => b.textContent.trim() === "Periksa bukti");
        return {
          teks: n?.textContent ?? null,
          muat: !!r && r.width > 0 && r.left >= 0 && r.right <= window.innerWidth + 1,
          deskripsi: tombol?.getAttribute("aria-describedby") ?? "",
          idCatatan: n?.id ?? "",
          gulirSamping: document.documentElement.scrollWidth > window.innerWidth + 1,
        };
      }, SEKSI);
      cek(`${w}: pemberitahuan foto retur tampil sebelum Periksa bukti`, !!d.teks && d.teks.startsWith("Foto barang retur belum ada."), (d.teks ?? "-").slice(0, 90));
      cek(`${w}: pemberitahuan menyebut kemungkinan Belum pasti, satu jatah harian, dan boleh melanjutkan`, !!d.teks && /kemungkinan Belum pasti/.test(d.teks) && /satu dari \d+ jatah pemeriksaan hari ini/.test(d.teks) && /tetap boleh melanjutkan/.test(d.teks));
      cek(`${w}: tombol Periksa bukti dikaitkan dengan pemberitahuan (aria-describedby)`, d.idCatatan !== "" && d.deskripsi.split(" ").includes(d.idCatatan));
      cek(`${w}: pemberitahuan muat di layar tanpa gulir samping`, d.muat && !d.gulirSamping);
      const el = await page.$(`${SEKSI} [data-foto-pembanding-kurang]`);
      if (el) {
        await el.evaluate((e) => e.scrollIntoView({ block: "center" }));
        await tidur(150);
        await page.screenshot({ path: `${T}/tanpa-retur-pemberitahuan-${w}.png` });
      }
    }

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
    const aktif = await page.$eval(SEKSI, (x) => ![...x.querySelectorAll("button")].find((y) => y.textContent.trim() === "Periksa bukti").disabled);
    cek("tombol Periksa bukti tetap aktif walau foto retur belum ada", aktif);
    await page.evaluate((sel) => [...document.querySelector(sel).querySelectorAll("button")].find((b) => b.textContent.trim() === "Periksa bukti").click(), SEKSI);
    await page.waitForFunction(() => !document.querySelector("[data-progres-pemeriksaan]") && document.body.innerText.includes("Hasil pemeriksaan AI"), { timeout: 300_000 });
    await page.waitForFunction(() => document.querySelectorAll('[id^="argumen-"], [data-risiko-penguji]').length > 0 || /Risiko/.test(document.body.innerText), { timeout: 300_000 }).catch(() => {});

    for (const w of [375, 1440]) {
      await page.setViewport(VP[w]);
      await page.goto(RUANG, { waitUntil: "networkidle2" });
      await tidur(300);
      const teks = await page.evaluate(() => document.body.innerText);
      cek(`${w}: pemeriksaan selesai dengan arah Belum pasti`, /Hasil pemeriksaan AI/.test(teks) && /Belum pasti/.test(teks));
      cek(`${w}: alasan menyebut belum ada foto barang retur untuk dibandingkan`, teks.includes("Belum ada foto barang retur untuk dibandingkan dengan foto packing"));
      cek(`${w}: saran akhir tampil (Lengkapi bukti dulu)`, teks.includes("Lengkapi bukti dulu"));
      const arah = await page.$eval('section[aria-labelledby="judul-arah"]', (x) => x.querySelector("[data-tanpa-pembanding]")?.textContent ?? null).catch(() => null);
      cek(`${w}: bagian Arah temuan menyebut alasannya, bukan perbandingan di bawah`, !!arah && arah.startsWith("Belum ada foto barang retur"), (arah ?? "-").slice(0, 80));
      const gulir = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
      cek(`${w}: hasil tanpa gulir samping`, !gulir);
      const el = await page.$('[aria-labelledby="judul-arah"], section[aria-labelledby^="judul-arah"]');
      if (el) await el.evaluate((e) => e.scrollIntoView({ block: "start" }));
      await tidur(150);
      await page.screenshot({ path: `${T}/tanpa-retur-hasil-${w}.png` });
    }
  } catch (e) {
    cek("skenario selesai tanpa galat", false, String(e?.message ?? e).slice(0, 200));
  } finally {
    await ktk.close().catch(() => {});
  }
}
