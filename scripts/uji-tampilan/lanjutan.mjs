// Uji browser lanjutan pemeriksaan dan lanjutan uji argumen dengan klien AI tiruan (tanpa Google).
// Setiap skenario memakai konteks browser (sesi) sendiri dan satu kasus uji yang dicatat ke pembersih begitu terbuat.
// Skenario (penanda di nama produk, lihat src/lib/agen/klien-tiruan.ts):
//   pembela-gagal       gagal sibuk setelah foto -> Lanjutkan pemeriksaan -> syarat dinilai, Pembela gagal -> Lanjutkan uji argumen berhasil
//   penguji-gagal       sama, tetapi Penguji yang gagal (Pembela tersimpan dan tidak dipanggil lagi)
//   pembela-gagal-lagi  Pembela gagal lagi setelah Lanjutkan uji argumen: tombol tidak muncul lagi, ada langkah berikutnya
//   sibuk-lagi          Lanjutkan pemeriksaan juga gagal: tombol tidak muncul lagi, ada langkah berikutnya
// Setiap keadaan diperiksa ulang di 375 dan 1440 px setelah halaman dimuat ulang.

import { idKasusDariUrl } from "./pembersih.mjs";

const tidur = (ms) => new Promise((r) => setTimeout(r, ms));
const SEKSI = 'section[aria-labelledby="judul-periksa"]';
const GAGAL = "[data-pesan-gagal]";
const ARG_GAGAL = "[data-argumen-gagal]";

/** @param {{ browser: import("puppeteer-core").Browser, BASE: string, VP: Record<string, object>, FOTO: string, T: string,
 *  cek: (n: string, ok: unknown, info?: string) => void, pembersih: { catat: Function }, galatJs: string[] }} c */
export async function ujiLanjutan(c) {
  const skenario = ["pembela-gagal", "penguji-gagal", "pembela-gagal-lagi", "sibuk-lagi"];
  // Dijalankan bersamaan: setiap skenario menunggu jeda coba ulang klien tiruan.
  await Promise.all(skenario.map((s) => jalankanSkenario(c, s)));
}

async function jalankanSkenario(c, s) {
  const { browser, BASE, VP, FOTO, T, pembersih, galatJs } = c;
  const cek = (n, ok, info) => c.cek(`[${s}] ${n}`, ok, info);
  const ktk = await browser.createBrowserContext();
  const page = await ktk.newPage();
  page.setDefaultTimeout(120_000);
  page.on("pageerror", (e) => galatJs.push(`[${s}] ${e.message.slice(0, 200)}`));
  const teks = (sel) => page.$eval(sel, (e) => e.innerText).catch(() => null);
  const tombolAda = (label) => page.evaluate((l) => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === l), label);
  const klik = (label) => page.evaluate((l) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === l).click(), label);
  try {
    // ---- Kasus dengan dua foto (packing dan barang retur) ----
    await page.setViewport(VP[1440]);
    await page.goto(`${BASE}/kasus/baru`, { waitUntil: "networkidle2" });
    const ketik = (n, v) => page.type(`[name="${n}"]`, v);
    await ketik("nomorPesanan", `SIM-UJI-LANJUT-${s}`.slice(0, 30));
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
    // sisaLama: dihapus lewat konteks baru dengan cookie ini (halaman utama memakai sesi lain).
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
    /** Muat ulang di 375 dan 1440, periksa keadaan dengan fungsi yang sama, dan potret. */
    async function setelahMuatUlang(nama, periksa) {
      for (const w of [375, 1440]) {
        await page.setViewport(VP[w]);
        await page.goto(RUANG, { waitUntil: "networkidle2" });
        await tidur(300);
        const r = await periksa();
        cek(`${w}: ${nama} (setelah muat ulang)`, r.ok, r.info);
        const sel = r.sel && (await page.$(r.sel));
        if (sel) {
          await sel.evaluate((e) => e.scrollIntoView({ block: "start" }));
          await tidur(150);
        }
        await page.screenshot({ path: `${T}/lanjutan-${s}-${nama.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${w}.png`, fullPage: w === 375 });
      }
      await page.setViewport(VP[1440]);
    }

    // ---- 1. Pemeriksaan pertama: foto terbaca, lalu gagal sibuk ----
    await page.goto(RUANG, { waitUntil: "networkidle2" });
    const tiruan = await page.$eval(SEKSI, (x) => x.querySelector("[data-mode-tiruan]")?.textContent ?? null);
    cek("label Mode tiruan terlihat sebelum Periksa bukti", !!tiruan, tiruan ?? "jalankan server dev dengan SANGGAH_AI_TIRUAN=1");
    if (!tiruan) return;
    // Centang bisa terjadi sebelum hidrasi selesai: ulangi sampai tombol Periksa bukti benar-benar aktif.
    for (let i = 0; i < 20; i++) {
      const k = await page.$eval(SEKSI, (x) => {
        const c = x.querySelector("input[type=checkbox]");
        const b = [...x.querySelectorAll("button")].find((y) => y.textContent.trim() === "Periksa bukti");
        return { dicentang: c.checked, aktif: !b.disabled };
      });
      if (k.aktif) break;
      if (k.dicentang) await page.$eval(`${SEKSI} input[type=checkbox]`, (x) => x.click());
      await tidur(200);
      await page.$eval(`${SEKSI} input[type=checkbox]`, (x) => x.click());
      await tidur(300);
    }
    await page.evaluate((sel) => [...document.querySelector(sel).querySelectorAll("button")].find((b) => b.textContent.trim() === "Periksa bukti").click(), SEKSI);
    await page.waitForSelector(GAGAL, { timeout: 240_000 });
    await setelahMuatUlang("gagal pertama, tombol Lanjutkan pemeriksaan", async () => {
      const t = (await teks(GAGAL)) ?? "";
      return { ok: /Lanjutkan pemeriksaan/.test(t) && (await tombolAda("Lanjutkan pemeriksaan")) && /tidak dibaca ulang/.test(t), info: t.slice(0, 120), sel: GAGAL };
    });

    // ---- 2. Lanjutkan pemeriksaan ----
    await page.goto(RUANG, { waitUntil: "networkidle2" });
    await klik("Lanjutkan pemeriksaan");
    if (s === "sibuk-lagi") {
      await page.waitForFunction(() => !!document.querySelector("[data-pesan-gagal] [data-lanjutan-terpakai]"), { timeout: 240_000 });
      await setelahMuatUlang("lanjutan gagal lagi, tanpa tombol, ada langkah berikutnya", async () => {
        const t = (await teks(GAGAL)) ?? "";
        const ok =
          !(await tombolAda("Lanjutkan pemeriksaan")) &&
          /sudah dipakai satu kali/.test(t) &&
          /Langkah berikutnya:/.test(t) &&
          /jalankan pemeriksaan lagi/.test(t);
        return { ok, info: t.replace(/\s+/g, " ").slice(0, 220), sel: GAGAL };
      });
      await cobaLagiLewatApi(page, cek, "Lanjutkan pemeriksaan kedua lewat API ditolak");
      return;
    }
    await page.waitForSelector(ARG_GAGAL, { timeout: 240_000 });
    const siapa = s === "penguji-gagal" ? "Penguji" : "Pembela";
    await setelahMuatUlang(`syarat dinilai, ${siapa} gagal, tombol Lanjutkan uji argumen`, async () => {
      const semua = await page.evaluate(() => document.body.innerText);
      const t = (await teks(ARG_GAGAL)) ?? "";
      const langkahFoto = await page.evaluate(
        () => [...document.querySelectorAll('[aria-labelledby="judul-rencana"] li')].map((li) => li.innerText).find((x) => x.includes("Membaca dan") && !x.includes("Rencana:")) ?? "",
      );
      const ok =
        /tanpa membaca foto ulang/.test(langkahFoto) &&
        /Menilai syarat bukti\s*Selesai/.test(semua) &&
        (await tombolAda("Lanjutkan uji argumen")) &&
        !(await tombolAda("Lanjutkan pemeriksaan")) &&
        /Bisa dilanjutkan satu kali/.test(t) &&
        (s === "penguji-gagal" ? /Menyusun argumen\s*seller \(Pembela\)\s*Selesai/.test(semua) : /Pembela atau Penguji tidak lolos pemeriksaan/.test(t));
      return { ok, info: `${langkahFoto.replace(/\s+/g, " ").slice(0, 120)} | ${t.replace(/\s+/g, " ").slice(0, 140)}`, sel: ARG_GAGAL };
    });

    // ---- 3. Lanjutkan uji argumen ----
    await page.goto(RUANG, { waitUntil: "networkidle2" });
    await klik("Lanjutkan uji argumen");
    if (s === "pembela-gagal-lagi") {
      await page.waitForFunction(() => !!document.querySelector("[data-argumen-gagal] [data-lanjutan-terpakai]"), { timeout: 240_000 });
      await setelahMuatUlang("uji argumen gagal lagi, tanpa tombol, ada langkah berikutnya", async () => {
        const t = (await teks(ARG_GAGAL)) ?? "";
        const ok =
          !(await tombolAda("Lanjutkan uji argumen")) &&
          !(await tombolAda("Lanjutkan pemeriksaan")) &&
          /sudah dipakai satu kali/.test(t) &&
          /Langkah berikutnya:/.test(t) &&
          /jalankan pemeriksaan baru/.test(t);
        return { ok, info: t.replace(/\s+/g, " ").slice(0, 220), sel: ARG_GAGAL };
      });
    } else {
      await page.waitForFunction(
        () => !document.querySelector("[data-argumen-gagal]") && !document.querySelector("[data-progres-pemeriksaan]") && document.body.innerText.includes("Mode tiruan: risiko tidak dinilai model."),
        { timeout: 240_000 },
      );
      await setelahMuatUlang("uji argumen selesai, tanpa tombol lanjutan", async () => {
        const semua = await page.evaluate(() => document.body.innerText);
        const langkahFoto = await page.evaluate(
          () => [...document.querySelectorAll('[aria-labelledby="judul-rencana"] li')].map((li) => li.innerText).find((x) => x.includes("Membaca dan") && !x.includes("Rencana:")) ?? "",
        );
        const ok =
          !(await tombolAda("Lanjutkan uji argumen")) &&
          !(await tombolAda("Lanjutkan pemeriksaan")) &&
          !semua.includes("Uji argumen belum selesai") &&
          /tanpa membaca foto ulang/.test(langkahFoto) &&
          /Menguji argumen \(Penguji\)\s*Selesai/.test(semua) &&
          semua.includes("Mode tiruan: risiko tidak dinilai model.");
        return { ok, info: langkahFoto.replace(/\s+/g, " ").slice(0, 140), sel: '[aria-labelledby="judul-rencana"]' };
      });
    }

    // Langkah yang diulang tampil SATU kali dengan keterangan percobaan (Ruang sidang; data di database tidak diubah).
    const harapan = {
      "pembela-gagal": ["Menyusun argumen seller (Pembela)", "Selesai pada percobaan ke-2. Percobaan pertama gagal karena jawabannya tidak lolos pemeriksaan."],
      "penguji-gagal": ["Menguji argumen (Penguji)", "Selesai pada percobaan ke-2. Percobaan pertama gagal karena layanan sibuk."],
      "pembela-gagal-lagi": ["Menyusun argumen seller (Pembela)", "Gagal pada percobaan ke-2. Percobaan pertama juga gagal karena jawabannya tidak lolos pemeriksaan."],
    }[s];
    let nomorRuang = null;
    await setelahMuatUlang("langkah yang diulang tampil satu kali", async () => {
      const d = await page.evaluate(() => {
        const li = [...document.querySelectorAll('[aria-labelledby="judul-rencana"] li')];
        const judul = li.map((x) => x.querySelector("span.font-bold")?.textContent?.trim() ?? "");
        return {
          judul,
          nomor: li.map((x) => x.querySelector("span")?.textContent?.trim()),
          diulang: li.filter((x) => x.querySelector("[data-percobaan]")).map((x) => [x.querySelector("span.font-bold")?.textContent?.trim(), x.querySelector("[data-percobaan]").textContent.trim()]),
        };
      });
      const sekali = ["Menyusun argumen seller (Pembela)", "Menguji argumen (Penguji)"].every((j) => d.judul.filter((x) => x === j).length === 1);
      const urut = d.nomor.every((n, i) => n === String(i + 1));
      nomorRuang = String(d.judul.indexOf(harapan[0]) + 1);
      const ok = sekali && urut && d.diulang.length === 1 && d.diulang[0][0] === harapan[0] && d.diulang[0][1] === harapan[1];
      return { ok, info: `${d.judul.length} langkah, nomor ${d.nomor.join(",")}; ${d.diulang.map((x) => x.join(": ")).join(" | ")}`, sel: '[aria-labelledby="judul-rencana"]' };
    });
    await cobaLagiLewatApi(page, cek, "Lanjutkan kedua lewat API ditolak");

    // Foto tidak dibaca ulang: riwayat mencatat satu langkah baca foto oleh model (pemeriksaan pertama) saja.
    for (const w of [375, 1440]) {
      await page.setViewport(VP[w]);
      await page.goto(`${BASE}/riwayat`, { waitUntil: "networkidle2" });
      const riwayat = await page.evaluate(() => document.body.innerText);
      cek(`${w}: riwayat: hasil baca foto dari pemeriksaan sebelumnya dipakai, foto tidak dibaca ulang`, /tanpa membaca foto ulang/.test(riwayat));
      const nama = harapan[0].replace(/[()]/g, "\\$&");
      // Nomor langkah di Riwayat sama dengan nomor di Ruang sidang untuk kedua percobaan.
      const ke1 = new RegExp(`Langkah ${nomorRuang}, ${nama} \\(percobaan ke-1\\): gagal`).test(riwayat);
      const ke2 = new RegExp(`Langkah ${nomorRuang}, ${nama} \\(percobaan ke-2\\): ${s === "pembela-gagal-lagi" ? "gagal" : "selesai"}`).test(riwayat);
      cek(`${w}: riwayat mencatat setiap percobaan dengan nomor langkah yang sama dengan Ruang sidang`, ke1 && ke2, `langkah ${nomorRuang}; ke-1 ${ke1}, ke-2 ${ke2}`);
      const el = await page.evaluateHandle((n) => [...document.querySelectorAll("li, p")].filter((x) => x.textContent.includes(n + " (percobaan ke-1)")).sort((a, b) => a.textContent.length - b.textContent.length)[0] ?? null, harapan[0]);
      if (el.asElement()) {
        await el.asElement().evaluate((x) => x.scrollIntoView({ block: "center" }));
        await tidur(150);
      }
      await page.screenshot({ path: `${T}/lanjutan-${s}-riwayat-percobaan-${w}.png` });
    }
    await page.setViewport(VP[1440]);
  } catch (e) {
    cek("skenario berjalan sampai selesai", false, e instanceof Error ? e.message.slice(0, 300) : String(e));
    await page.screenshot({ path: `${T}/lanjutan-${s}-galat.png`, fullPage: true }).catch(() => {});
  } finally {
    await ktk.close().catch(() => {});
  }
}

/** Tombol sudah hilang; permintaan langsung ke server juga ditolak dengan penjelasan. */
async function cobaLagiLewatApi(page, cek, nama) {
  const r = await page.evaluate(async () => {
    const id = location.pathname.split("/")[2];
    const res = await fetch(`/api/kasus/${id}/periksa/lanjut`, { method: "POST" });
    return { status: res.status, isi: await res.json().catch(() => null) };
  });
  cek(nama, r.status === 409 && typeof r.isi?.pesan === "string" && r.isi.pesan.length > 10, `${r.status} ${r.isi?.pesan ?? ""}`);
}
