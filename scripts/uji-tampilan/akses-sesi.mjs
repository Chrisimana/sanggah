// Tahap 9: uji hak akses dengan DUA sesi browser sungguhan, plus pengunjung tanpa sesi.
// Sesi A membuat kasus, mengunggah satu foto (B1), dan memesan satu slot unggah yang belum selesai. Sesi B (punya
// kasus sendiri) dan pengunjung tanpa cookie lalu mencoba membaca, mengubah, dan menghapus milik A lewat semua halaman
// dan route: halaman kasus, berkas banding, langkah foto, riwayat, daftar kasus, status pemeriksaan, pesan slot, mulai/lanjut
// pemeriksaan, hapus kasus, hapus/ganti jenis foto, konfirmasi dan batal unggah. Semua harus 404 tanpa bocoran isi,
// lalu data A diperiksa tidak berubah (baca database, hanya SELECT). Juga: permintaan dari origin lain ditolak 403,
// foto tidak bisa dibuka tanpa tanda tangan atau dengan kunci yang diubah, dan cookie sesi HttpOnly + SameSite=Lax.
// Kasus uji A dan B dicatat ke pembersih begitu terbuat dan dihapus di akhir uji.

import { idKasusDariUrl } from "./pembersih.mjs";

const tidur = (ms) => new Promise((r) => setTimeout(r, ms));

async function buatKasus(page, BASE, produk) {
  await page.goto(`${BASE}/kasus/baru`, { waitUntil: "networkidle2" });
  const ketik = (n, v) => page.type(`[name="${n}"]`, v);
  await ketik("nomorPesanan", "SIM-UJI-AKSES");
  await ketik("produk", produk);
  await page.$eval('[name="jumlah"]', (el) => (el.value = "1"));
  await ketik("alasanPembeli", "Tutup botol tidak ada");
  await ketik("tuntutan", "Pengembalian dana");
  await page.$eval('[name="batasBanding"]', (el, v) => (el.value = v), new Date(Date.now() + 7 * 3600_000 + 3 * 86400_000).toISOString().slice(0, 16));
  await page.$eval('[name="pernyataanData"]', (e) => e.click());
  await Promise.all([page.waitForFunction(() => location.search.includes("kasus="), { timeout: 120_000 }), page.$eval("button[type=submit]", (e) => e.click())]);
  return idKasusDariUrl(page.url());
}

/** @param {{ browser: import("puppeteer-core").Browser, BASE: string, VP: Record<string, object>, FOTO: string,
 *  cek: (n: string, ok: unknown, info?: string) => void, pembersih: { catat: Function }, galatJs: string[], q: Function }} c */
export async function ujiAksesSesi(c) {
  const { browser, BASE, VP, FOTO, pembersih, galatJs, q } = c;
  const cek = (n, ok, info) => c.cek(`[akses] ${n}`, ok, info);
  const ktkA = await browser.createBrowserContext();
  const ktkB = await browser.createBrowserContext();
  const ktkC = await browser.createBrowserContext();
  const [A, B, C] = await Promise.all([ktkA.newPage(), ktkB.newPage(), ktkC.newPage()]);
  for (const [n, p] of [["A", A], ["B", B], ["C", C]]) {
    p.setDefaultTimeout(120_000);
    p.on("pageerror", (e) => galatJs.push(`[akses ${n}] ${e.message.slice(0, 200)}`));
    await p.setViewport(VP[1440]);
  }
  const catat = async (page, id) => {
    const s = (await page.cookies(BASE)).find((x) => x.name === "sanggah_sesi");
    pembersih.catat(id, { cookie: { name: s.name, value: s.value, domain: s.domain, path: s.path, httpOnly: true }, sisaLama: true });
    return s;
  };
  try {
    // ---- Sesi A: kasus, satu foto sah, satu slot menunggu ----
    const PRODUK_A = `Botol rahasia sesi A ${Date.now().toString(36)}`;
    const idA = await buatKasus(A, BASE, PRODUK_A);
    if (!idA) throw new Error("kasus A tidak terbuat");
    const cookieA = await catat(A, idA);
    cek("cookie sesi HttpOnly, SameSite=Lax, path /", cookieA.httpOnly && cookieA.sameSite === "Lax" && cookieA.path === "/", `${cookieA.sameSite}`);
    await A.select('select[aria-describedby$="-jenis-bantuan"]', "packing");
    await (await A.waitForSelector("input[type=file]:not([disabled])")).uploadFile(`${FOTO}/01-packing-botol-lengkap.jpg`);
    await A.waitForSelector("dialog[open] [data-lapisan-tutup]");
    await tidur(300);
    await A.evaluate(() => [...document.querySelectorAll("dialog[open] button")].find((b) => b.textContent.trim() === "Tambah penutup").click());
    await tidur(200);
    await A.evaluate(() => [...document.querySelectorAll("dialog[open] button")].find((b) => b.textContent.trim() === "Lihat hasil").click());
    await A.waitForSelector("dialog[open] [data-pratinjau-tutup]");
    await A.evaluate(() => [...document.querySelectorAll("dialog[open] button")].find((b) => b.textContent.trim() === "Unggah foto ini").click());
    await A.waitForFunction(() => document.body.innerText.includes("Foto B1 tersimpan."), { timeout: 120_000 });
    const slot = await A.evaluate(async (id) => {
      const r = await fetch(`/api/kasus/${id}/unggah`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jenis: "barang_retur", tipeKonten: "image/jpeg", ukuran: 1000 }) });
      return { status: r.status, ...(await r.json()) };
    }, idA);
    cek("sesi A memesan slot unggah", slot.status === 200 && !!slot.buktiId, String(slot.status));
    const [sah] = await q("SELECT id::text, jenis::text, kunci_objek FROM bukti WHERE kasus_id = $1 AND status = 'sah'", [idA]);
    const foto = await (async () => {
      await A.goto(`${BASE}/kasus/${idA}`, { waitUntil: "networkidle2" });
      return A.evaluate(() => [...document.images].map((i) => i.src).find((s) => /X-Amz-Signature=/i.test(s)) ?? null);
    })();
    cek("Ruang sidang A memuat foto lewat URL bertanda tangan", !!foto && !!sah);

    // ---- Sesi B: punya kasus sendiri ----
    const idB = await buatKasus(B, BASE, "Kasus milik sesi B");
    if (!idB) throw new Error("kasus B tidak terbuat");
    await catat(B, idB);
    await C.goto(`${BASE}/privasi`, { waitUntil: "networkidle2" });

    const ID_SAH = sah.id;
    const ID_SLOT = slot.buktiId;
    const json = { "content-type": "application/json" };
    const PERMINTAAN = [
      ["GET status pemeriksaan", "GET", `/api/kasus/${idA}/periksa`],
      ["POST pesan slot", "POST", `/api/kasus/${idA}/unggah`, { jenis: "packing", tipeKonten: "image/jpeg", ukuran: 1000 }],
      ["POST mulai pemeriksaan", "POST", `/api/kasus/${idA}/periksa`, { persetujuan: true }],
      ["POST lanjutkan pemeriksaan", "POST", `/api/kasus/${idA}/periksa/lanjut`],
      ["DELETE kasus", "DELETE", `/api/kasus/${idA}`],
      ["DELETE foto", "DELETE", `/api/bukti/${ID_SAH}`],
      ["PATCH jenis foto", "PATCH", `/api/bukti/${ID_SAH}`, { jenis: "barang_retur" }],
      ["POST konfirmasi unggah", "POST", `/api/bukti/${ID_SLOT}/konfirmasi`],
      ["POST batal unggah", "POST", `/api/bukti/${ID_SLOT}/batal`],
    ];
    for (const [nama, page] of [["sesi B", B], ["tanpa sesi", C]]) {
      for (const [jalur, harap] of [[`/kasus/${idA}`, 404], [`/kasus/${idA}/berkas`, 404]]) {
        const r = await page.goto(`${BASE}${jalur}`, { waitUntil: "networkidle2" });
        const t = await page.evaluate(() => document.body.innerText);
        cek(`${nama}: ${jalur.replace(idA, "<A>")} memberi ${harap} tanpa isi A`, r.status() === harap && !t.includes(PRODUK_A), String(r.status()));
      }
      for (const jalur of [`/kasus/baru?kasus=${idA}`, `/riwayat?kasus=${idA}`, "/riwayat", "/kasus"]) {
        await page.goto(`${BASE}${jalur}`, { waitUntil: "networkidle2" });
        const t = await page.evaluate(() => document.body.innerText);
        cek(`${nama}: ${jalur.replace(idA, "<A>")} tidak memuat kasus A`, !t.includes(PRODUK_A) && !t.includes(idA));
      }
      const hasil = await page.evaluate(async (daftar, json) => {
        const out = [];
        for (const [n, m, u, isi] of daftar) {
          const r = await fetch(u, { method: m, headers: isi ? json : undefined, body: isi ? JSON.stringify(isi) : undefined });
          const teks = await r.text();
          out.push({ n, status: r.status, teks: teks.slice(0, 200) });
        }
        return out;
      }, PERMINTAAN, json);
      for (const h of hasil) {
        cek(`${nama}: ${h.n} milik A ditolak 404`, h.status === 404 && !h.teks.includes(PRODUK_A), `${h.status} ${h.teks.slice(0, 80)}`);
      }
    }

    // ---- Data A tidak berubah ----
    const [kA] = await q("SELECT count(*)::int AS n FROM kasus WHERE id = $1", [idA]);
    const bA = await q("SELECT id::text, status::text, jenis::text FROM bukti WHERE kasus_id = $1 ORDER BY dibuat_pada", [idA]);
    const [pA] = await q("SELECT count(*)::int AS n FROM pemeriksaan WHERE kasus_id = $1", [idA]);
    cek(
      "data A utuh: kasus ada, foto B1 tetap sah dan berjenis packing, slot tetap menunggu, tanpa pemeriksaan",
      kA.n === 1 && bA.find((b) => b.id === ID_SAH)?.status === "sah" && bA.find((b) => b.id === ID_SAH)?.jenis === "packing" && bA.find((b) => b.id === ID_SLOT)?.status === "menunggu_unggah" && pA.n === 0,
      JSON.stringify(bA.map((b) => `${b.status}/${b.jenis}`)),
    );

    // ---- Origin lain: route menolak 403 walau cookie A benar (dikirim dari Node dengan Origin palsu) ----
    const kirim = (m, u, origin, isi) =>
      fetch(`${BASE}${u}`, {
        method: m,
        headers: { cookie: `sanggah_sesi=${cookieA.value}`, ...(origin ? { origin } : {}), ...(isi ? json : {}) },
        body: isi ? JSON.stringify(isi) : undefined,
      }).then((r) => r.status);
    const asing = await Promise.all([
      kirim("DELETE", `/api/kasus/${idA}`, "https://situs-lain.example"),
      kirim("DELETE", `/api/kasus/${idA}`, null),
      kirim("POST", `/api/kasus/${idA}/unggah`, "https://situs-lain.example", { jenis: "packing", tipeKonten: "image/jpeg", ukuran: 1000 }),
      kirim("PATCH", `/api/bukti/${ID_SAH}`, "null", { jenis: "barang_retur" }),
    ]);
    cek("permintaan dengan Origin lain, tanpa Origin, atau Origin null ditolak 403", asing.every((s) => s === 403), asing.join(","));
    const [masih] = await q("SELECT count(*)::int AS n FROM kasus WHERE id = $1", [idA]);
    cek("kasus A tetap ada setelah percobaan dari origin lain", masih.n === 1);

    // ---- Foto: URL bertanda tangan saja; tanpa tanda tangan atau kunci diubah ditolak penyimpanan ----
    const u = new URL(foto);
    const tanpaTtd = await fetch(`${u.origin}${u.pathname}`).then((r) => r.status);
    const kunciLain = await fetch(foto.replace(/([0-9a-f]{8})(-[0-9a-f]{4})/i, "00000000$2")).then((r) => r.status);
    const bertanda = await fetch(foto).then((r) => r.status);
    cek("foto: URL bertanda tangan 200, tanpa tanda tangan dan kunci diubah ditolak", bertanda === 200 && tanpaTtd >= 400 && kunciLain >= 400, `${bertanda}/${tanpaTtd}/${kunciLain}`);
    const umur = Number(u.searchParams.get("X-Amz-Expires"));
    cek("foto: URL baca berlaku 600 detik", umur === 600, String(umur));
    cek("foto: nama objek acak (UUID), bukan nama berkas asli", /\/bukti\/[0-9a-f-]{36}\/[0-9a-f-]{36}/i.test(u.pathname) && !u.pathname.includes("packing-botol"), u.pathname.replace(/[0-9a-f-]{36}/gi, "<uuid>"));

    // ---- Unggah: tipe dan panjang ikut ditandatangani; isi diperiksa server dari byte, bukan dari tipe yang diklaim ----
    const tipeLain = await fetch(slot.url, { method: "PUT", headers: { "content-type": "image/webp" }, body: new Uint8Array(1000) }).then((r) => r.status);
    const panjangLain = await fetch(slot.url, { method: "PUT", headers: { "content-type": "image/jpeg" }, body: new Uint8Array(1001) }).then((r) => r.status);
    cek("unggah dengan tipe atau panjang lain dari yang ditandatangani ditolak penyimpanan", tipeLain >= 400 && panjangLain >= 400, `${tipeLain}/${panjangLain}`);
    const html = new TextEncoder().encode("<html><body><script>alert(document.cookie)</script></body></html>".padEnd(1000, " "));
    const put = await fetch(slot.url, { method: "PUT", headers: { "content-type": "image/jpeg" }, body: html }).then((r) => r.status);
    const konf = await A.evaluate(async (id) => {
      const r = await fetch(`/api/bukti/${id}/konfirmasi`, { method: "POST" });
      return { status: r.status, ...(await r.json()) };
    }, ID_SLOT);
    const [stSlot] = await q("SELECT status::text, kunci_objek, kunci_sementara FROM bukti WHERE id = $1", [ID_SLOT]);
    cek(
      "HTML yang mengaku JPEG ditolak saat konfirmasi, tanpa nomor B dan tanpa objek tersisa",
      put === 200 && konf.status >= 400 && /bukan JPEG/.test(konf.pesan ?? "") && stSlot.status === "ditolak" && !stSlot.kunci_objek && !stSlot.kunci_sementara,
      `${put}/${konf.status} ${konf.pesan ?? ""} ${stSlot.status}`,
    );

    // Pemilik membatalkan slot yang sudah ditolak: tetap 200 tanpa efek (tidak ada lagi yang menunggu).
    const batal = await A.evaluate(async (id) => (await fetch(`/api/bukti/${id}/batal`, { method: "POST" })).status, ID_SLOT);
    cek("sesi A sendiri boleh membatalkan slotnya", batal === 200, String(batal));
  } finally {
    await Promise.all([ktkA.close(), ktkB.close(), ktkC.close()]);
  }
}
