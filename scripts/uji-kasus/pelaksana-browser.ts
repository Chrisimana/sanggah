/**
 * Pelaksana browser: alur yang sama dengan pengguna.
 *   1. Konteks browser baru (cookie kosong) per kasus = sesi uji baru. Batas kuota sesi tidak dilonggarkan.
 *   2. Isi formulir /kasus/baru dan kirim (server action buatKasus).
 *   3. Unggah foto satu per satu lewat pengunggah di langkah foto (alat penutup, pengecil foto, pesan slot, PUT, konfirmasi).
 *   4. Buka ruang sidang, centang persetujuan, tekan "Periksa bukti".
 *   5. Pantau GET /api/kasus/[id]/periksa seperti UI sampai pemeriksaan DAN uji argumen (Pembela, Penguji) selesai,
 *      lalu baca hasil dari database (HANYA BACA).
 *   6. Tangkapan layar Ruang sidang, salinan halaman (MHTML, foto ikut di dalamnya) dan salinan baris database kasus,
 *      karena kasus di database terhapus setelah 24 sampai 48 jam.
 *
 * Mode "asli": server tanpa mode tiruan; label "Mode tiruan" TIDAK boleh tampil (bila tampil, putaran berhenti).
 * Mode "tiruan": server dengan SANGGAH_AI_TIRUAN=1; label wajib tampil sebelum Periksa bukti diklik. Kasus uji tiruan
 * dihapus di akhir lewat tombol hapus aplikasi (DELETE /api/kasus/[id], sesi yang sama), karena kasus itu milik skrip.
 *
 * Kunci jawaban tidak pernah masuk ke sini: fungsi jalankan hanya menerima MasukanKasus.
 * Tidak ada perubahan pada aplikasi, route khusus uji, atau batas kuota.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";
import puppeteer, { type Browser, type ElementHandle, type Page } from "puppeteer-core";
import { batasMenit } from "../../src/lib/agen/konfigurasi";
import { hitungIdentitas, skemaIdentitasTersimpan } from "../../src/lib/agen/periksa-foto";
import { pisahIsiBantahan } from "../../src/lib/isi-bantahan";
import { STATUS_PEMERIKSAAN_AKTIF } from "../../src/lib/status-pemeriksaan";
import type { MasukanKasus } from "./muat";
import type { HasilMentah, Permintaan } from "./nilai";
import { KuotaHabis, TERBURUK_PER_PEMERIKSAAN, type Pelaksana } from "./putaran";

const KEKUATAN_DB = { kuat: "Kuat", perlu_bukti: "Perlu bukti", lemah: "Lemah" } as const;
const tidur = (ms: number) => new Promise((r) => setTimeout(r, ms));
/**
 * Klik lewat element.click() di halaman. ElementHandle.click milik puppeteer menjalankan fungsi internal bernama
 * di dunia terisolasi; di bawah tsx (esbuild keepNames) fungsi itu memanggil __name yang tidak ada di browser.
 */
const klik = (h: ElementHandle) => h.evaluate((e) => (e as HTMLElement).click());

export interface ModelUji {
  foto: string;
  cadangan: string | null;
  agen: string;
}

export interface OpsiBrowser {
  baseUrl: string;
  edge: string;
  databaseUrl: string;
  model: ModelUji;
  mode: "asli" | "tiruan";
  tampil?: boolean;
  catat?: (pesan: string) => void;
  /** Folder tangkapan layar Ruang sidang setelah pemeriksaan (sesi kasus hilang saat konteks ditutup). */
  folderTangkapan?: string;
  /** Folder salinan kasus: MHTML Ruang sidang dan JSON baris database. */
  folderSalinan?: string;
}

type Baris = Record<string, unknown>;

/** Nama model di catatan panggilan; awalan "tiruan-" (mode tiruan) diabaikan. */
const namaModel = (m: unknown) => String(m ?? "").replace(/^tiruan-/, "");

/** Permintaan per model dari baris panggilan_model (model foto utama, cadangan, dan model teks). */
export function hitungPermintaan(baris: { peran: string; model: string }[], model: ModelUji): Permintaan {
  const n: Permintaan = { foto: 0, cadangan: 0, agen: 0 };
  for (const b of baris) {
    const nama = namaModel(b.model);
    if (b.peran === "foto" && model.cadangan && nama === model.cadangan) n.cadangan++;
    else if (b.peran === "foto") n.foto++;
    else n.agen++;
  }
  return n;
}

/** Keterangan model cadangan dari hasil langkah periksa_foto, misalnya "model cadangan, karena ...". */
export function keteranganCadangan(hasilLangkah: string | null | undefined): string | null {
  const m = /\((model cadangan, karena [^)]*)\)/.exec(hasilLangkah ?? "");
  return m ? m[1] : null;
}

/**
 * Rincian satu pemeriksaan dari database (HANYA BACA): ringkasan untuk laporan dan salinan baris mentah kasus.
 * Tidak membaca tabel sesi (hash token) dan tidak membaca isi foto.
 */
export async function bacaRincian(sql: NeonQueryFunction<false, false>, kasusId: string, pemeriksaanId: string, model: ModelUji) {
  const [p] = (await sql`SELECT * FROM pemeriksaan WHERE id = ${pemeriksaanId}`) as Baris[];
  const [k] = (await sql`SELECT * FROM kasus WHERE id = ${kasusId}`) as Baris[];
  const bukti = (await sql`SELECT * FROM bukti WHERE kasus_id = ${kasusId} ORDER BY nomor NULLS LAST`) as Baris[];
  const chat = (await sql`SELECT * FROM pesan_chat WHERE kasus_id = ${kasusId} ORDER BY urutan`) as Baris[];
  const langkah = (await sql`SELECT * FROM langkah_agen WHERE pemeriksaan_id = ${pemeriksaanId} ORDER BY urutan`) as Baris[];
  const syarat = (await sql`
    SELECT h.*, COALESCE(array_agg(b.nomor ORDER BY b.nomor) FILTER (WHERE b.nomor IS NOT NULL), '{}') AS bukti_nomor
    FROM hasil_syarat h LEFT JOIN hasil_syarat_bukti hb ON hb.hasil_syarat_id = h.id LEFT JOIN bukti b ON b.id = hb.bukti_id
    WHERE h.pemeriksaan_id = ${pemeriksaanId} GROUP BY h.id ORDER BY h.id_syarat`) as Baris[];
  const temuan = (await sql`
    SELECT t.*, b.nomor AS bukti_nomor FROM temuan_foto t LEFT JOIN bukti b ON b.id = t.bukti_id
    WHERE t.pemeriksaan_id = ${pemeriksaanId} ORDER BY b.nomor`) as Baris[];
  const perbandingan = (await sql`SELECT * FROM perbandingan_foto WHERE pemeriksaan_id = ${pemeriksaanId} ORDER BY urutan`) as Baris[];
  const argumen = (await sql`
    SELECT a.*, COALESCE(array_agg(b.nomor ORDER BY ab.urutan) FILTER (WHERE b.nomor IS NOT NULL), '{}') AS bukti_nomor
    FROM argumen a LEFT JOIN argumen_bukti ab ON ab.argumen_id = a.id LEFT JOIN bukti b ON b.id = ab.bukti_id
    WHERE a.pemeriksaan_id = ${pemeriksaanId} GROUP BY a.id ORDER BY a.urutan`) as Baris[];
  const panggilan = (await sql`SELECT * FROM panggilan_model WHERE pemeriksaan_id = ${pemeriksaanId} ORDER BY urutan`) as Baris[];
  const log = (await sql`SELECT * FROM log_aktivitas WHERE kasus_id = ${kasusId} ORDER BY dibuat_pada`) as Baris[];

  const pengamatan = p.pengamatan_foto ?? null;
  const tersimpan = pengamatan ? skemaIdentitasTersimpan.safeParse(pengamatan) : null;
  const identitas = tersimpan?.success ? hitungIdentitas(tersimpan.data) : null;
  const langkahFoto = langkah.filter((l) => l.alat === "periksa_foto");
  const ringkas = {
    kasusId,
    pemeriksaanId,
    status: p.status,
    kodeGalat: p.kode_galat,
    statusArgumen: p.status_argumen,
    kodeGalatArgumen: p.kode_galat_argumen,
    arah: p.arah_temuan,
    kekuatanKoordinator: p.kekuatan_koordinator,
    kekuatan: p.kekuatan,
    alasan: p.alasan,
    buktiKurang: p.bukti_kurang,
    modelFoto: p.model_foto ? namaModel(p.model_foto) : null,
    modelFotoCadangan: keteranganCadangan(langkahFoto.map((l) => l.hasil as string).find((h) => h) ?? null),
    /** Bacaan per foto, pencarian tiap bagian, jumlah, kondisi, dan identitas barang menurut pembaca foto. */
    bacaan: pengamatan,
    /** Identitas barang yang dihitung kode dari bacaan. */
    identitas,
    perbandingan: perbandingan.map((r) => ({ jenis: r.jenis, hal: r.hal, hasil: r.hasil, keterangan: r.keterangan })),
    syarat: syarat.map((r) => ({ idSyarat: r.id_syarat, status: r.status, catatan: r.catatan, bukti: r.bukti_nomor })),
    argumen: argumen
      .filter((a) => a.pihak === "pembela")
      .map((a) => ({ kode: a.kode, isi: a.isi, bukti: a.bukti_nomor })),
    bantahan: argumen
      .filter((a) => a.pihak === "penguji")
      .map((a) => {
        const b = pisahIsiBantahan(String(a.isi));
        return { kode: a.kode, status: a.status_uji, celah: b.celah, penilaian: b.penilaian, keteranganSistem: b.keteranganSistem, bukti: a.bukti_nomor, syaratKurang: a.syarat_kurang };
      }),
    catatanPembela: p.catatan_pembela,
    risikoPenguji: p.risiko_penguji,
    langkah: langkah.map((l) => ({ alat: l.alat, status: l.status, hasil: l.hasil })),
    panggilan: panggilan.map((c) => ({ peran: c.peran, model: namaModel(c.model), galat: c.galat, lamaMs: c.lama_ms, ulangan: c.ulangan })),
    permintaan: hitungPermintaan(panggilan as { peran: string; model: string }[], model),
  };
  const mentah = { kasus: k, bukti, chat, pemeriksaan: p, langkah, syarat, temuan, perbandingan, argumen, panggilan, log };
  return { ringkas, mentah };
}

export type RincianKasus = Awaited<ReturnType<typeof bacaRincian>>["ringkas"];

/**
 * Membaca hasil satu pemeriksaan dari database (HANYA BACA). Dipakai pelaksana setelah pemantauan selesai.
 * Kolom bukti_kurang dan syarat_kurang bertipe text[], jadi diratakan menjadi teks.
 */
export async function bacaHasilPemeriksaan(
  sql: NeonQueryFunction<false, false>,
  kasusId: string,
  pemeriksaanId: string,
  durasiMs: number,
  kodeGalatJaringan: string | null,
  model: ModelUji,
): Promise<HasilMentah> {
  const [p] = (await sql`
    SELECT status::text, kode_galat, kode_galat_argumen, arah_temuan::text AS arah, kekuatan::text, alasan,
           array_to_string(bukti_kurang, '; ') AS bukti_kurang, catatan_pembela, risiko_penguji, model_foto
    FROM pemeriksaan WHERE id = ${pemeriksaanId}`) as Baris[];
  const teks = (await sql`
    SELECT hasil AS t FROM langkah_agen WHERE pemeriksaan_id = ${pemeriksaanId} AND hasil IS NOT NULL
    UNION ALL SELECT catatan FROM hasil_syarat WHERE pemeriksaan_id = ${pemeriksaanId}
    UNION ALL SELECT isi FROM argumen WHERE pemeriksaan_id = ${pemeriksaanId}
    UNION ALL SELECT array_to_string(syarat_kurang, '; ') FROM argumen
      WHERE pemeriksaan_id = ${pemeriksaanId} AND cardinality(syarat_kurang) > 0
    UNION ALL SELECT terlihat || ' ' || tidak_pasti FROM temuan_foto WHERE pemeriksaan_id = ${pemeriksaanId}
    UNION ALL SELECT keterangan FROM perbandingan_foto WHERE pemeriksaan_id = ${pemeriksaanId}`) as Baris[];
  const rujukan = (await sql`
    SELECT b.nomor FROM argumen a JOIN argumen_bukti ab ON ab.argumen_id = a.id JOIN bukti b ON b.id = ab.bukti_id
    WHERE a.pemeriksaan_id = ${pemeriksaanId}
    UNION SELECT b.nomor FROM hasil_syarat h JOIN hasil_syarat_bukti hb ON hb.hasil_syarat_id = h.id JOIN bukti b ON b.id = hb.bukti_id
    WHERE h.pemeriksaan_id = ${pemeriksaanId}`) as Baris[];
  const sah = (await sql`SELECT nomor FROM bukti WHERE kasus_id = ${kasusId} AND status = 'sah' AND nomor IS NOT NULL`) as Baris[];
  const panggilan = (await sql`SELECT peran::text, model FROM panggilan_model WHERE pemeriksaan_id = ${pemeriksaanId}`) as {
    peran: string;
    model: string;
  }[];
  return {
    id: "",
    status: p.status === "selesai" ? "selesai" : "gagal",
    kodeGalat: p.status === "selesai" ? null : (kodeGalatJaringan ?? (p.kode_galat as string | null) ?? "galat_internal"),
    kodeGalatArgumen: p.kode_galat_argumen as string | null,
    arah: p.arah as HasilMentah["arah"],
    kekuatan: p.kekuatan ? KEKUATAN_DB[p.kekuatan as keyof typeof KEKUATAN_DB] : null,
    teks: [p.alasan, p.bukti_kurang, p.catatan_pembela, p.risiko_penguji, ...teks.map((r) => r.t)].filter(
      (x): x is string => typeof x === "string" && x.length > 0,
    ),
    rujukan: rujukan.map((r) => r.nomor as number),
    buktiSah: sah.map((r) => r.nomor as number),
    durasiMs,
    permintaan: hitungPermintaan(panggilan, model),
    modelFoto: p.model_foto ? namaModel(p.model_foto) : null,
    kasusId,
    pemeriksaanId,
  };
}

export async function buatPelaksanaBrowser(o: OpsiBrowser): Promise<Pelaksana & { tutup(): Promise<void> }> {
  const sql = neon(o.databaseUrl);
  const luncurkan = () => puppeteer.launch({ executablePath: o.edge, headless: !o.tampil, args: ["--no-first-run"] });
  let browser: Browser = await luncurkan();
  const catat = o.catat ?? (() => {});
  let nomorSalinan = 0;

  async function tungguGiliran() {
    // Mode tiruan tidak memakai kuota model, jadi tidak perlu menunggu batas per menit.
    if (o.mode === "tiruan") return;
    // Jeda supaya satu pemeriksaan terburuk muat di batas per menit aplikasi untuk setiap model.
    const m = o.model;
    for (;;) {
      const [r] = await sql`
        SELECT count(*) FILTER (WHERE model = ${m.foto})::int AS foto,
               count(*) FILTER (WHERE model = ${m.cadangan ?? ""})::int AS cadangan,
               count(*) FILTER (WHERE model = ${m.agen})::int AS agen
        FROM panggilan_model WHERE dibuat_pada > now() - interval '60 seconds'`;
      const longgar =
        r.foto + TERBURUK_PER_PEMERIKSAAN.foto <= batasMenit(m.foto) &&
        (!m.cadangan || r.cadangan + TERBURUK_PER_PEMERIKSAAN.cadangan <= batasMenit(m.cadangan)) &&
        r.agen + TERBURUK_PER_PEMERIKSAAN.agen <= batasMenit(m.agen);
      if (longgar) return;
      catat(`Menunggu batas per menit (foto utama ${r.foto}, cadangan ${r.cadangan}, agen ${r.agen} dalam 60 detik terakhir).`);
      await tidur(10_000);
    }
  }

  async function isiFormulir(page: Page, m: MasukanKasus) {
    await page.goto(`${o.baseUrl}/kasus/baru`, { waitUntil: "networkidle2" });
    const ketik = async (nama: string, nilai: string) => {
      if (!nilai) return;
      await page.type(`[name="${nama}"]`, nilai);
    };
    await ketik("nomorPesanan", m.nomorPesanan);
    await ketik("produk", m.produk);
    await ketik("varian", m.varian);
    await page.$eval('[name="jumlah"]', (el, v) => ((el as HTMLInputElement).value = v), String(m.jumlah));
    if (m.harga !== null) await ketik("harga", String(m.harga));
    await page.select('[name="kategori"]', m.kategori);
    await ketik("alasanPembeli", m.alasanPembeli);
    await ketik("tuntutan", m.tuntutan);
    // Batas banding wajib diisi seller; untuk uji diisi 3 hari dari sekarang (WIB).
    const batas = new Date(Date.now() + 7 * 3600_000 + 3 * 86400_000).toISOString().slice(0, 16);
    await page.$eval('[name="batasBanding"]', (el, v) => ((el as HTMLInputElement).value = v), batas);
    await ketik("klaimSeller", m.klaimSeller);
    for (const [i, c] of m.chat.entries()) {
      if (i > 0) {
        const tombol = await page.$$("button[type=button]");
        for (const t of tombol) if ((await t.evaluate((e) => e.textContent ?? "")).includes("Tambah pesan")) await klik(t);
      }
      const dari = await page.$$('select[id*="-chat-dari-"]');
      const isi = await page.$$('[id*="-chat-isi-"]');
      await dari[i].select(c.dari);
      await isi[i].type(c.isi);
    }
    await page.$eval('[name="pernyataanData"]', (e) => (e as HTMLElement).click());
    await Promise.all([page.waitForFunction(() => location.search.includes("kasus="), { timeout: 30_000 }), page.$eval("button[type=submit]", (e) => (e as HTMLElement).click())]);
    const id = new URL(page.url()).searchParams.get("kasus");
    if (!id) throw new Error("Kasus tidak terbuat (tidak ada ?kasus= setelah kirim).");
    return id;
  }

  /** Klik tombol di dalam dialog penutup berdasarkan teksnya (klik DOM, lihat catatan klik() di atas). */
  async function klikTombolDialog(page: Page, teks: string) {
    await page.waitForFunction(
      (t) => [...document.querySelectorAll("dialog[open] button")].some((b) => b.textContent?.trim() === t && !(b as HTMLButtonElement).disabled),
      { timeout: 30_000 },
      teks,
    );
    await page.evaluate((t) => {
      const b = [...document.querySelectorAll("dialog[open] button")].find((x) => x.textContent?.trim() === t);
      (b as HTMLButtonElement).click();
    }, teks);
  }

  /**
   * Tahap 7A: setiap foto melewati alat penutup. Foto kasus uji sintetis (tanpa data pribadi), jadi:
   * jenis lain langsung "Lihat hasil"; label resi dibuka seluruhnya dengan satu bukaan selebar foto (seret dari sudut
   * ke sudut), supaya isi foto yang dibaca model sama dengan putaran sebelum tahap 7A.
   */
  async function lewatiPenutup(page: Page, jenis: string) {
    await page.waitForSelector("dialog[open] [data-lapisan-tutup]", { timeout: 30_000 });
    if (jenis === "label_resi") {
      const kotak = await (await page.$("dialog[open] [data-lapisan-tutup]"))!.boundingBox();
      if (!kotak) throw new Error("Lapisan penutup tidak terlihat.");
      await page.mouse.move(kotak.x + 1, kotak.y + 1);
      await page.mouse.down();
      await page.mouse.move(kotak.x + kotak.width / 2, kotak.y + kotak.height / 2, { steps: 4 });
      await page.mouse.move(kotak.x + kotak.width - 1, kotak.y + kotak.height - 1, { steps: 4 });
      await page.mouse.up();
    }
    await klikTombolDialog(page, "Lihat hasil");
    await page.waitForSelector("dialog[open] [data-pratinjau-tutup]", { timeout: 30_000 });
    await klikTombolDialog(page, "Unggah foto ini");
  }

  async function unggahFoto(page: Page, m: MasukanKasus) {
    await page.waitForSelector('select[aria-describedby$="-jenis-bantuan"]');
    for (const [i, f] of m.foto.entries()) {
      await page.select('select[aria-describedby$="-jenis-bantuan"]', f.jenis);
      const input = await page.waitForSelector('input[type=file]:not([disabled])');
      await input!.uploadFile(f.path);
      await lewatiPenutup(page, f.jenis);
      await page.waitForFunction((n) => document.body.innerText.includes(`Foto B${n} tersimpan.`), { timeout: 60_000 }, i + 1);
      await page.waitForFunction(() => !document.body.innerText.includes("Mengunggah…"), { timeout: 30_000 });
    }
  }

  /** Tangkapan layar, salinan MHTML Ruang sidang, dan salinan baris database. Galat di sini tidak mengubah hasil. */
  async function simpanSalinan(page: Page, m: MasukanKasus, h: HasilMentah, rincian: Awaited<ReturnType<typeof bacaRincian>> | null) {
    const nama = `${m.id}_${h.status}_p${++nomorSalinan}`;
    try {
      await page.setViewport({ width: 1440, height: 900 });
      await page.goto(`${o.baseUrl}/kasus/${h.kasusId}`, { waitUntil: "networkidle2" });
      await page.waitForFunction(() => [...document.images].every((i) => i.complete), { timeout: 20_000 }).catch(() => {});
      if (o.folderTangkapan) {
        mkdirSync(o.folderTangkapan, { recursive: true });
        await page.screenshot({ path: join(o.folderTangkapan, `${nama}.png`) as `${string}.png`, fullPage: true });
        catat(`${m.id}: tangkapan ${nama}.png`);
      }
      if (o.folderSalinan) {
        mkdirSync(o.folderSalinan, { recursive: true });
        const cdp = await page.createCDPSession();
        const { data } = (await cdp.send("Page.captureSnapshot", { format: "mhtml" })) as { data: string };
        await cdp.detach();
        writeFileSync(join(o.folderSalinan, `${nama}.mhtml`), data);
      }
    } catch (e) {
      catat(`${m.id}: tangkapan atau salinan halaman gagal (${(e as Error).message}).`);
    }
    if (o.folderSalinan && rincian) {
      mkdirSync(o.folderSalinan, { recursive: true });
      writeFileSync(join(o.folderSalinan, `${nama}.json`), JSON.stringify({ kode: m.id, ...rincian }, null, 2));
    }
  }

  async function jalankan(m: MasukanKasus): Promise<HasilMentah> {
    if (!browser.connected) {
      // Pernah terjadi "Connection closed" di antara kasus (penyebab tidak tereproduksi). Buka browser baru;
      // ini terjadi sebelum kasus dibuat, jadi tidak ada permintaan model yang terpakai.
      catat(`${m.id}: browser terputus, dibuka ulang.`);
      browser = await luncurkan();
    }
    const konteks = await browser.createBrowserContext();
    const page = await konteks.newPage();
    page.setDefaultTimeout(60_000);
    let kasusId: string | null = null;
    try {
      kasusId = await isiFormulir(page, m);
      catat(`${m.id}: kasus dibuat.`);
      await unggahFoto(page, m);
      catat(`${m.id}: ${m.foto.length} foto tersimpan.`);
      await page.goto(`${o.baseUrl}/kasus/${kasusId}`, { waitUntil: "networkidle2" });
      const setuju = await page.waitForSelector('section[aria-labelledby="judul-periksa"] input[type=checkbox]');
      // Penjaga mode: putaran asli tidak boleh berjalan di server tiruan, dan sebaliknya.
      const labelTiruan = !!(await page.$("[data-mode-tiruan]"));
      if (o.mode === "asli" && labelTiruan) throw new Error("Server berjalan dalam mode tiruan; putaran asli dihentikan.");
      if (o.mode === "tiruan" && !labelTiruan) throw new Error('Label "Mode tiruan" tidak tampil; putaran tiruan dihentikan agar tidak memakai kuota.');
      await klik(setuju!);
      const tombol = await page.$$('section[aria-labelledby="judul-periksa"] button');
      const mulai = Date.now();
      const respons = page.waitForResponse((r) => r.url().endsWith(`/api/kasus/${kasusId}/periksa`) && r.request().method() === "POST");
      for (const t of tombol) if ((await t.evaluate((e) => e.textContent ?? "")).includes("Periksa bukti")) await klik(t);
      const r = await respons;
      if (r.status() === 429) throw new KuotaHabis(((await r.json().catch(() => ({}))) as { pesan?: string }).pesan ?? "Kuota habis.");
      if (r.status() !== 202) throw new Error(`Pemeriksaan tidak dimulai (HTTP ${r.status()}).`);
      const { id: pemeriksaanId } = (await r.json()) as { id: string };

      // Pantau seperti UI (setiap 2 detik) sampai pemeriksaan dan uji argumen selesai, batas 6 menit.
      let belumStabil = 0;
      let kodeJaringan: string | null = null;
      for (;;) {
        await tidur(2000);
        const s = await page.evaluate(async (u) => {
          const x = await fetch(u, { cache: "no-store" });
          return x.ok ? ((await x.json()) as { status: string; statusArgumen: string; kodeGalat: string | null }) : null;
        }, `${o.baseUrl}/api/kasus/${kasusId}/periksa`);
        if (!s) continue;
        const aktif = (STATUS_PEMERIKSAAN_AKTIF as readonly string[]).includes(s.status) || s.statusArgumen === "berjalan";
        if (!aktif && (s.status === "gagal" || s.statusArgumen !== "belum" || ++belumStabil >= 3)) break;
        if (Date.now() - mulai > 360_000) {
          kodeJaringan = "batas_waktu";
          break;
        }
      }
      const h = await bacaHasilPemeriksaan(sql, kasusId, pemeriksaanId, Date.now() - mulai, kodeJaringan, o.model);
      if (h.kodeGalat === "kuota_habis") throw new KuotaHabis("Kuota harian model habis saat pemeriksaan.");
      const rincian = await bacaRincian(sql, kasusId, pemeriksaanId, o.model).catch((e) => {
        catat(`${m.id}: rincian gagal dibaca (${(e as Error).message}).`);
        return null;
      });
      const hasil: HasilMentah = { ...h, id: m.id, kasusId, pemeriksaanId, rincian: rincian?.ringkas };
      await simpanSalinan(page, m, hasil, rincian);
      return hasil;
    } catch (e) {
      if (e instanceof KuotaHabis) throw e;
      const pesan = (e as Error).message ?? "";
      if (/net::|ECONN|fetch failed|Navigation timeout|socket/i.test(pesan)) {
        return { id: m.id, status: "gagal", kodeGalat: "jaringan", kodeGalatArgumen: null, arah: null, kekuatan: null, teks: [], rujukan: [], buktiSah: [], durasiMs: 0, permintaan: { foto: 0, cadangan: 0, agen: 0 } };
      }
      throw e;
    } finally {
      if (o.mode === "tiruan" && kasusId) {
        // Kasus uji tiruan milik skrip ini: dihapus lewat tombol hapus aplikasi dengan sesi yang sama.
        const st = await page
          .evaluate(async (u) => (await fetch(u, { method: "DELETE" })).status, `${o.baseUrl}/api/kasus/${kasusId}`)
          .catch(() => 0);
        catat(`${m.id}: kasus uji tiruan ${st === 200 ? "dihapus" : `GAGAL dihapus (HTTP ${st}), id ${kasusId}`}.`);
      }
      await konteks.close();
    }
  }

  return { jalankan, tungguGiliran, tutup: async () => { if (browser.connected) await browser.close(); } };
}
