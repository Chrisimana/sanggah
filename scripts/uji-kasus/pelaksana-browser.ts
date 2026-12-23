/**
 * Pelaksana asli: alur yang sama dengan pengguna, lewat browser.
 *   1. Konteks browser baru (cookie kosong) per kasus = sesi uji baru. Batas kuota sesi tidak dilonggarkan.
 *   2. Isi formulir /kasus/baru dan kirim (server action buatKasus).
 *   3. Unggah foto satu per satu lewat pengunggah di langkah foto (pengecil foto di browser, pesan slot, PUT, konfirmasi).
 *   4. Buka ruang sidang, centang persetujuan, tekan "Periksa bukti".
 *   5. Pantau GET /api/kasus/[id]/periksa seperti UI, lalu baca hasil dari database (HANYA BACA).
 *
 * Kunci jawaban tidak pernah masuk ke sini: fungsi jalankan hanya menerima MasukanKasus.
 * Tidak ada perubahan pada aplikasi, route khusus uji, atau batas kuota.
 */
import { neon } from "@neondatabase/serverless";
import puppeteer, { type Browser, type Page } from "puppeteer-core";
import { STATUS_PEMERIKSAAN_AKTIF } from "../../src/lib/status-pemeriksaan";
import { BATAS_PER_MENIT_BAWAAN } from "./jeda";
import type { MasukanKasus } from "./muat";
import type { HasilMentah } from "./nilai";
import { KuotaHabis, type Pelaksana } from "./putaran";

const KEKUATAN_DB = { kuat: "Kuat", perlu_bukti: "Perlu bukti", lemah: "Lemah" } as const;
const tidur = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface OpsiBrowser {
  baseUrl: string;
  edge: string;
  databaseUrl: string;
  modelFoto: string;
  modelAgen: string;
  tampil?: boolean;
  catat?: (pesan: string) => void;
}

export async function buatPelaksanaBrowser(o: OpsiBrowser): Promise<Pelaksana & { tutup(): Promise<void> }> {
  const sql = neon(o.databaseUrl);
  const browser: Browser = await puppeteer.launch({ executablePath: o.edge, headless: !o.tampil, args: ["--no-first-run"] });
  const catat = o.catat ?? (() => {});

  async function tungguGiliran() {
    // Jeda supaya satu pemeriksaan terburuk muat di batas per menit aplikasi (hydrogen 5, flash-lite 15).
    for (;;) {
      const [r] = await sql`
        SELECT count(*) FILTER (WHERE model = ${o.modelFoto})::int AS foto,
               count(*) FILTER (WHERE model = ${o.modelAgen})::int AS agen
        FROM panggilan_model WHERE dibuat_pada > now() - interval '60 seconds'`;
      if (r.foto + 3 <= BATAS_PER_MENIT_BAWAAN.foto && r.agen + 8 <= BATAS_PER_MENIT_BAWAAN.agen) return;
      catat(`Menunggu batas per menit (foto ${r.foto}, agen ${r.agen} dalam 60 detik terakhir).`);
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
        for (const t of tombol) if ((await t.evaluate((e) => e.textContent ?? "")).includes("Tambah pesan")) await t.click();
      }
      const dari = await page.$$('select[id*="-chat-dari-"]');
      const isi = await page.$$('[id*="-chat-isi-"]');
      await dari[i].select(c.dari);
      await isi[i].type(c.isi);
    }
    await page.click('[name="konfirmasiSimulasi"]');
    await Promise.all([page.waitForFunction(() => location.search.includes("kasus="), { timeout: 30_000 }), page.click("button[type=submit]")]);
    const id = new URL(page.url()).searchParams.get("kasus");
    if (!id) throw new Error("Kasus tidak terbuat (tidak ada ?kasus= setelah kirim).");
    return id;
  }

  async function unggahFoto(page: Page, m: MasukanKasus) {
    await page.waitForSelector('select[aria-describedby$="-jenis-bantuan"]');
    for (const [i, f] of m.foto.entries()) {
      await page.select('select[aria-describedby$="-jenis-bantuan"]', f.jenis);
      const input = await page.waitForSelector('input[type=file]:not([disabled])');
      await input!.uploadFile(f.path);
      await page.waitForFunction((n) => document.body.innerText.includes(`Foto B${n} tersimpan.`), { timeout: 60_000 }, i + 1);
      await page.waitForFunction(() => !document.body.innerText.includes("Mengunggah…"), { timeout: 30_000 });
    }
  }

  async function bacaHasil(kasusId: string, pemeriksaanId: string, durasiMs: number, kodeGalatJaringan: string | null): Promise<HasilMentah> {
    const [p] = await sql`
      SELECT status::text, kode_galat, kode_galat_argumen, arah_temuan::text AS arah, kekuatan::text, alasan, bukti_kurang,
             catatan_pembela, risiko_penguji
      FROM pemeriksaan WHERE id = ${pemeriksaanId}`;
    const teks = await sql`
      SELECT hasil AS t FROM langkah_agen WHERE pemeriksaan_id = ${pemeriksaanId} AND hasil IS NOT NULL
      UNION ALL SELECT catatan FROM hasil_syarat WHERE pemeriksaan_id = ${pemeriksaanId}
      UNION ALL SELECT isi FROM argumen WHERE pemeriksaan_id = ${pemeriksaanId}
      UNION ALL SELECT syarat_kurang FROM argumen WHERE pemeriksaan_id = ${pemeriksaanId} AND syarat_kurang IS NOT NULL
      UNION ALL SELECT terlihat || ' ' || tidak_pasti FROM temuan_foto WHERE pemeriksaan_id = ${pemeriksaanId}
      UNION ALL SELECT keterangan FROM perbandingan_foto WHERE pemeriksaan_id = ${pemeriksaanId}`;
    const rujukan = await sql`
      SELECT b.nomor FROM argumen a JOIN argumen_bukti ab ON ab.argumen_id = a.id JOIN bukti b ON b.id = ab.bukti_id
      WHERE a.pemeriksaan_id = ${pemeriksaanId}
      UNION SELECT b.nomor FROM hasil_syarat h JOIN hasil_syarat_bukti hb ON hb.hasil_syarat_id = h.id JOIN bukti b ON b.id = hb.bukti_id
      WHERE h.pemeriksaan_id = ${pemeriksaanId}`;
    const sah = await sql`SELECT nomor FROM bukti WHERE kasus_id = ${kasusId} AND status = 'sah' AND nomor IS NOT NULL`;
    const [n] = await sql`
      SELECT count(*) FILTER (WHERE peran = 'foto')::int AS foto, count(*) FILTER (WHERE peran = 'agen')::int AS agen
      FROM panggilan_model WHERE pemeriksaan_id = ${pemeriksaanId}`;
    return {
      id: "",
      status: p.status === "selesai" ? "selesai" : "gagal",
      kodeGalat: p.status === "selesai" ? null : (kodeGalatJaringan ?? p.kode_galat ?? "galat_internal"),
      kodeGalatArgumen: p.kode_galat_argumen,
      arah: p.arah,
      kekuatan: p.kekuatan ? KEKUATAN_DB[p.kekuatan as keyof typeof KEKUATAN_DB] : null,
      teks: [p.alasan, p.bukti_kurang, p.catatan_pembela, p.risiko_penguji, ...teks.map((r) => r.t)].filter((x): x is string => !!x),
      rujukan: rujukan.map((r) => r.nomor as number),
      buktiSah: sah.map((r) => r.nomor as number),
      durasiMs,
      permintaan: { foto: n.foto, agen: n.agen },
    };
  }

  async function jalankan(m: MasukanKasus): Promise<HasilMentah> {
    const konteks = await browser.createBrowserContext();
    const page = await konteks.newPage();
    page.setDefaultTimeout(60_000);
    try {
      const kasusId = await isiFormulir(page, m);
      catat(`${m.id}: kasus dibuat.`);
      await unggahFoto(page, m);
      catat(`${m.id}: ${m.foto.length} foto tersimpan.`);
      await page.goto(`${o.baseUrl}/kasus/${kasusId}`, { waitUntil: "networkidle2" });
      const setuju = await page.waitForSelector('section[aria-labelledby="judul-periksa"] input[type=checkbox]');
      await setuju!.click();
      const tombol = await page.$$('section[aria-labelledby="judul-periksa"] button');
      const mulai = Date.now();
      const respons = page.waitForResponse((r) => r.url().endsWith(`/api/kasus/${kasusId}/periksa`) && r.request().method() === "POST");
      for (const t of tombol) if ((await t.evaluate((e) => e.textContent ?? "")).includes("Periksa bukti")) await t.click();
      const r = await respons;
      if (r.status() === 429) throw new KuotaHabis(((await r.json().catch(() => ({}))) as { pesan?: string }).pesan ?? "Kuota habis.");
      if (r.status() !== 202) throw new Error(`Pemeriksaan tidak dimulai (HTTP ${r.status()}).`);
      const { id: pemeriksaanId } = (await r.json()) as { id: string };

      // Pantau seperti UI (setiap 2 detik), batas 6 menit.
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
      const h = await bacaHasil(kasusId, pemeriksaanId, Date.now() - mulai, kodeJaringan);
      if (h.kodeGalat === "kuota_habis") throw new KuotaHabis("Kuota harian model habis saat pemeriksaan.");
      return { ...h, id: m.id };
    } catch (e) {
      if (e instanceof KuotaHabis) throw e;
      const pesan = (e as Error).message ?? "";
      if (/net::|ECONN|fetch failed|Navigation timeout|socket/i.test(pesan)) {
        return { id: m.id, status: "gagal", kodeGalat: "jaringan", kodeGalatArgumen: null, arah: null, kekuatan: null, teks: [], rujukan: [], buktiSah: [], durasiMs: 0, permintaan: { foto: 0, agen: 0 } };
      }
      throw e;
    } finally {
      await konteks.close();
    }
  }

  return { jalankan, tungguGiliran, tutup: () => browser.close() };
}
