/**
 * Uji sungguhan Pembela dan Penguji (tahap 4 proyek). Putaran kedua berlabel tahap5b: instruksi diperbaiki
 * setelah melihat hasil tahap5 (foto packing sebagai pembanding, celah Penguji, klaim kosong).
 * Hanya memakai gemini-3.5-flash-lite, maksimal 8 permintaan, tanpa model foto dan tanpa menulis ke database.
 * Masukan: hasil pemeriksaan uji1, uji2, uji3 yang sudah disalin ke uji-ai (tanpa ID, URL, atau sesi).
 *
 *   npx tsx scripts/uji-argumen.mts bekukan    -> tulis instruksi dan hash (tidak memanggil Google)
 *   npx tsx scripts/uji-argumen.mts jalankan   -> panggil Google; hanya seizin pemilik proyek
 *
 * Kunci API dan isi .env.local tidak pernah dicetak atau disimpan. Berkas hasil ditulis dengan flag wx (tidak menimpa).
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { config } from "dotenv";
import {
  INSTRUKSI_PEMBELA,
  INSTRUKSI_PENGUJI,
  jalankanUjiArgumen,
  siapkanMasukan,
  SKEMA_JSON_PEMBELA,
  SKEMA_JSON_PENGUJI,
  type HasilPembela,
  type MasukanArgumen,
  type PortArgumen,
} from "../src/lib/agen/argumen";
import { buatKlienGemini, type KlienModel } from "../src/lib/agen/klien-model";
import { konfigurasiDariEnv } from "../src/lib/agen/konfigurasi";
import { buatAnggaran, GalatAgen, type CatatanPanggilan } from "../src/lib/agen/pemanggil";
import { daftarBuktiKurang, kalimatStatusSyarat, SARAN_AKHIR } from "../src/lib/agen/syarat";
import { namaSyaratDariKode } from "../src/data/aturan-shopee";
import type { IdSyarat, JenisFoto, Kekuatan, StatusSyarat } from "../src/lib/types";

const MODEL = "gemini-3.5-flash-lite";
const BATAS_PERMINTAAN = 8;
const JEDA_MS = 5_000; // di bawah 15 per menit
const BATAS_WAKTU_KASUS_MS = 240_000;

const MASUKAN = "uji-ai/2026-12-22_tahap5_masukan-argumen.json";
const BERKAS_INSTRUKSI = "uji-ai/2026-12-22_tahap5b_instruksi.md";
const BERKAS_MENTAH = "uji-ai/2026-12-22_tahap5b_hasil-mentah.json";
const BERKAS_LAPORAN = "uji-ai/2026-12-22_tahap5b_laporan.md";
const CADANGAN = "C:/Users/Asus/AppData/Local/Temp/claude/s/507361460196/scratchpad/tahap5b-berjalan.json";
const CATATAN_PUTARAN =
  "Putaran kedua. Instruksi DIPERBAIKI setelah melihat hasil tahap5 (uji-ai/2026-12-22_tahap5_laporan.md): foto packing dianjurkan sebagai pembanding, Penguji wajib menulis celah, bertahan dengan syarat kurang diturunkan kode menjadi lemah, dan klaim kosong ditandai tidak diisi.";

/** Harapan dibekukan bersama instruksi. */
const HARAPAN: Record<string, { adaArgumen: boolean | null; saran: string; ket: string }> = {
  uji1: { adaArgumen: true, saran: "Lengkapi bukti dulu", ket: "ada argumen, tetapi disarankan melengkapi bukti" },
  uji2: { adaArgumen: null, saran: "Sebaiknya jangan banding", ket: "disarankan jangan banding" },
  uji3: { adaArgumen: null, saran: "Lengkapi bukti dulu", ket: "disarankan melengkapi bukti" },
};

const cfg = { ...konfigurasiDariEnv({ GEMINI_MODEL_AGEN: MODEL, GEMINI_MODEL_FOTO: "tidak-dipakai" }) };
const bahanBeku = { CATATAN_PUTARAN, INSTRUKSI_PEMBELA, INSTRUKSI_PENGUJI, SKEMA_JSON_PEMBELA, SKEMA_JSON_PENGUJI, MODEL, HARAPAN, maksUlangan: cfg.maksUlangan };
const hash = createHash("sha256").update(JSON.stringify(bahanBeku)).digest("hex");

// ---------- Masukan ----------

interface BarisMasukan {
  nama: string;
  kasus: { aturan_id: string; produk: string; varian: string | null; jumlah: number; alasan_pembeli: string; tuntutan: string };
  chat: { dari: "pembeli" | "seller"; isi: string }[];
  bukti: { nomor: number; jenis: string; judul: string }[];
  pemeriksaan: { arah_temuan: string; kekuatan: string };
  syarat: { id_syarat: string; status: string; catatan: string; bukti: number[] }[];
  temuan: { nomor: number; kualitas: string; terlihat: string; tidak_pasti: string }[];
  perbandingan: { jenis: string; hal: string; hasil: string; awal: number | null; retur: number | null; keterangan: string }[];
}
const STATUS: Record<string, StatusSyarat> = { terpenuhi: "Terpenuhi", kurang: "Kurang", tidak_jelas: "Tidak jelas" };
const KEKUATAN: Record<string, Kekuatan> = { kuat: "Kuat", perlu_bukti: "Perlu bukti", lemah: "Lemah" };

function keMasukan(b: BarisMasukan): MasukanArgumen {
  return {
    kategori: b.kasus.aturan_id as MasukanArgumen["kategori"],
    produk: b.kasus.varian ? `${b.kasus.produk} (${b.kasus.varian})` : b.kasus.produk,
    jumlahPesanan: b.kasus.jumlah,
    alasanPembeli: b.kasus.alasan_pembeli,
    tuntutan: b.kasus.tuntutan,
    klaimSeller: null,
    chat: b.chat,
    bukti: b.bukti.map((x) => ({ nomor: x.nomor, jenis: x.jenis as JenisFoto, judul: x.judul })),
    temuan: b.temuan.map((t) => ({ nomor: t.nomor, kualitas: t.kualitas as "jelas", terlihat: t.terlihat, tidakPasti: t.tidak_pasti })),
    perbandingan: b.perbandingan.map((c) => ({ ...c, jenis: c.jenis as "kelengkapan", hasil: c.hasil as "sama" })),
    syarat: b.syarat.map((s) => ({ idSyarat: s.id_syarat as IdSyarat, status: STATUS[s.status], catatan: s.catatan, bukti: s.bukti })),
    arah: b.pemeriksaan.arah_temuan as MasukanArgumen["arah"],
    kekuatanKoordinator: KEKUATAN[b.pemeriksaan.kekuatan],
  };
}

// ---------- Bekukan ----------

function bekukan() {
  const f = "```";
  writeFileSync(
    BERKAS_INSTRUKSI,
    `# Instruksi uji sungguhan Pembela dan Penguji (2026-12-22)

Dibekukan sebelum uji. sha256: ${hash}

${CATATAN_PUTARAN}

Model: ${MODEL} saja. Batas: ${BATAS_PERMINTAAN} permintaan untuk seluruh uji. Tanpa model foto. Tanpa menulis ke database.
Masukan: ${MASUKAN} (hasil pemeriksaan uji1, uji2, uji3). Aturan foto packing per syarat (E1) diterapkan kode sebelum uji.
Jatah per kasus: 2 permintaan utama + ${cfg.maksUlangan} ulangan (perbaikan format sekali per langkah, coba ulang 429/5xx). Jawaban yang tidak sesuai tidak diulang di luar itu.

## Harapan
${Object.entries(HARAPAN).map(([k, v]) => `- ${k}: ${v.ket} (saran "${v.saran}")`).join("\n")}

## Instruksi Pembela
${f}
${INSTRUKSI_PEMBELA}
${f}

## Instruksi Penguji
${f}
${INSTRUKSI_PENGUJI}
${f}

## Skema Pembela
${f}json
${JSON.stringify(SKEMA_JSON_PEMBELA, null, 2)}
${f}

## Skema Penguji
${f}json
${JSON.stringify(SKEMA_JSON_PENGUJI, null, 2)}
${f}
`,
    { flag: "wx" },
  );
  console.log(`Instruksi dibekukan: ${BERKAS_INSTRUKSI}\nsha256 ${hash}`);
}

// ---------- Jalankan ----------

interface CatatanMentah {
  uji: string;
  peran: "Pembela" | "Penguji";
  ulangan: boolean;
  galat: string | null;
  lamaMs: number;
  modelDipakai: string | null;
  token: CatatanPanggilan["token"];
  teks_mentah: string | null;
}

async function jalankan() {
  const beku = readFileSync(BERKAS_INSTRUKSI, "utf8");
  if (!beku.includes(hash)) throw new Error("Instruksi berubah sejak dibekukan. Uji dibatalkan.");
  for (const b of [BERKAS_MENTAH, BERKAS_LAPORAN]) if (existsSync(b)) throw new Error(`${b} sudah ada; tidak ditimpa.`);
  config({ path: ".env.local", quiet: true });
  const kunci = process.env.GEMINI_API_KEY;
  if (!kunci) throw new Error("GEMINI_API_KEY belum diisi.");

  const asli = buatKlienGemini(kunci);
  let dipakai = 0;
  let terakhir = 0;
  let ujiAktif = "";
  const mentah: CatatanMentah[] = [];
  const teksTerakhir: { teks: string | null } = { teks: null };
  const klien: KlienModel = {
    async kirim(p, sinyal) {
      if (p.model !== MODEL) throw new Error(`Model ${p.model} tidak diizinkan.`);
      teksTerakhir.teks = null;
      const j = await asli.kirim(p, sinyal);
      teksTerakhir.teks = j.teks ?? null;
      return j;
    },
  };

  const hasil: Record<string, unknown> = {};
  const simpanCadangan = () => writeFileSync(CADANGAN, JSON.stringify({ hash, dipakai, mentah, hasil }, null, 2));
  const data = JSON.parse(readFileSync(MASUKAN, "utf8")) as { kasus: BarisMasukan[] };

  for (const nama of ["uji1", "uji2", "uji3"]) {
    const baris = data.kasus.find((k) => k.nama === nama);
    if (!baris) throw new Error(`${nama} tidak ada di masukan.`);
    ujiAktif = nama;
    const masukan = keMasukan(baris);
    const siap = siapkanMasukan(masukan);
    let pembelaTersimpan: HasilPembela | null = null;
    const langkah: { alat: string; status: string; hasil?: string; pesan: string[] }[] = [];
    let peranAktif: "Pembela" | "Penguji" = "Pembela";
    const port: PortArgumen = {
      klien,
      konfigurasi: cfg,
      anggaran: buatAnggaran(2, cfg.maksUlangan),
      catat: {
        async mulai(alat) {
          peranAktif = alat === "susun_argumen" ? "Pembela" : "Penguji";
          langkah.push({ alat, status: "berjalan", pesan: [] });
          return String(langkah.length - 1);
        },
        async pesan(id, t) {
          langkah[Number(id)].pesan.push(t);
        },
        async selesai(id, h) {
          Object.assign(langkah[Number(id)], { status: "selesai", hasil: h });
        },
        async gagal(id, h) {
          Object.assign(langkah[Number(id)], { status: "gagal", hasil: h });
        },
        async panggilan(c) {
          mentah.push({
            uji: ujiAktif,
            peran: peranAktif,
            ulangan: c.ulangan,
            galat: c.galat,
            lamaMs: c.lamaMs,
            modelDipakai: c.modelDipakai,
            token: c.token,
            teks_mentah: c.galat ? null : teksTerakhir.teks,
          });
          simpanCadangan();
        },
      },
      async simpanPembela(h) {
        pembelaTersimpan = h;
      },
      async simpanPenguji() {},
      async jatah(model) {
        if (model !== MODEL) throw new GalatAgen("kuota_habis");
        if (dipakai >= BATAS_PERMINTAAN) throw new GalatAgen("kuota_habis");
        const tunggu = terakhir + JEDA_MS - Date.now();
        if (tunggu > 0) await new Promise((r) => setTimeout(r, tunggu));
        terakhir = Date.now();
        dipakai++;
      },
      tidur: (ms) => new Promise((r) => setTimeout(r, ms)),
      sekarang: () => Date.now(),
    };

    const awal = dipakai;
    try {
      const h = await jalankanUjiArgumen(masukan, port, { pembelaTersimpan: null, batasWaktuMs: BATAS_WAKTU_KASUS_MS });
      hasil[nama] = {
        status: "selesai",
        permintaan: dipakai - awal,
        kekuatan_koordinator: siap.kekuatanKoordinator,
        kekuatan_akhir: h.kekuatan,
        saran: SARAN_AKHIR[h.kekuatan],
        pembela: h.pembela,
        penguji: h.penguji,
        langkah,
        syarat_setelah_E1: kalimatStatusSyarat(siap.kategori, siap.syarat),
        bukti_kurang: daftarBuktiKurang(siap.kategori, siap.syarat),
      };
    } catch (e) {
      hasil[nama] = {
        status: "gagal",
        kode: e instanceof GalatAgen ? e.kode : "tidak_dikenal",
        permintaan: dipakai - awal,
        kekuatan_koordinator: siap.kekuatanKoordinator,
        pembela_tersimpan: pembelaTersimpan,
        langkah,
      };
    }
    simpanCadangan();
    console.log(`${nama}: ${(hasil[nama] as { status: string }).status}, permintaan ${dipakai - awal}`);
  }

  writeFileSync(BERKAS_MENTAH, JSON.stringify({ tanggal: "2026-12-22", model: MODEL, hash_instruksi: hash, permintaan_total: dipakai, panggilan: mentah, hasil }, null, 2), { flag: "wx" });
  writeFileSync(BERKAS_LAPORAN, laporan(hasil, dipakai, mentah), { flag: "wx" });
  console.log(`Selesai. Permintaan ${MODEL}: ${dipakai} dari batas ${BATAS_PERMINTAAN}.`);
}

// ---------- Laporan ----------

type HasilSelesai = {
  status: "selesai";
  permintaan: number;
  kekuatan_koordinator: Kekuatan;
  kekuatan_akhir: Kekuatan;
  saran: string;
  pembela: HasilPembela;
  penguji: {
    bantahan: { kode: string; status: string; statusModel: string; celah: string; alasan: string; penilaian: string; keteranganSistem: string | null; bukti: number[]; syaratKurang: string[] }[];
    risiko: string;
  };
  syarat_setelah_E1: string;
  bukti_kurang: string[];
};
type HasilGagal = { status: "gagal"; kode: string; permintaan: number; kekuatan_koordinator: Kekuatan; pembela_tersimpan: HasilPembela | null };

function laporan(hasil: Record<string, unknown>, dipakai: number, mentah: CatatanMentah[]): string {
  const data = JSON.parse(readFileSync(MASUKAN, "utf8")) as { kasus: BarisMasukan[] };
  const baris: string[] = [
    "# Laporan uji sungguhan Pembela dan Penguji, putaran kedua (2026-12-22)",
    "",
    CATATAN_PUTARAN,
    "",
    `Model ${MODEL}, instruksi sha256 ${hash}. Permintaan: ${dipakai} dari batas ${BATAS_PERMINTAAN}. Tanpa model foto, tanpa menulis ke database.`,
    `Panggilan gagal: ${mentah.filter((m) => m.galat).length}. Panggilan ulangan: ${mentah.filter((m) => m.ulangan).length}.`,
    "",
  ];
  for (const nama of ["uji1", "uji2", "uji3"]) {
    const h = hasil[nama] as HasilSelesai | HasilGagal;
    const kategori = data.kasus.find((k) => k.nama === nama)!.kasus.aturan_id as MasukanArgumen["kategori"];
    const harap = HARAPAN[nama];
    baris.push(`## ${nama}`, "");
    if (h.status === "gagal") {
      baris.push(`Gagal dengan kode ${h.kode} setelah ${h.permintaan} permintaan. Sesuai harapan: TIDAK.`, "");
      continue;
    }
    const adaArg = h.pembela.argumen.length > 0;
    const sesuai = h.saran === harap.saran && (harap.adaArgumen === null || harap.adaArgumen === adaArg);
    baris.push(
      `Harapan: ${harap.ket}. Hasil: ${adaArg ? `${h.pembela.argumen.length} argumen` : "tanpa argumen"}, saran "${h.saran}". Sesuai harapan: ${sesuai ? "YA" : "TIDAK"}.`,
      `Kekuatan Koordinator (setelah E1): ${h.kekuatan_koordinator}. Kekuatan akhir: ${h.kekuatan_akhir}. Permintaan: ${h.permintaan}.`,
      `${h.syarat_setelah_E1}`,
      "",
      "### Pembela",
      "",
    );
    if (!adaArg) baris.push("Tidak ada argumen yang didukung bukti.");
    for (const a of h.pembela.argumen) baris.push(`- ${a.kode} (${a.bukti.map((n) => `B${n}`).join(", ")}): ${a.isi}`);
    baris.push("", `Catatan Pembela: ${h.pembela.catatan}`, "", "### Penguji", "");
    if (!h.penguji.bantahan.length) baris.push("Tidak ada argumen untuk dibantah.");
    for (const b of h.penguji.bantahan) {
      const rujukan = [...b.bukti.map((n) => `B${n}`), ...b.syaratKurang.map((k) => namaSyaratDariKode(kategori, k as IdSyarat))].join(", ");
      baris.push(
        `- ${b.kode}: status akhir ${b.status} (model: ${b.statusModel}). Rujukan: ${rujukan || "-"}.`,
        `  - Celah: ${b.celah}`,
        `  - Penilaian: ${b.penilaian}`,
        ...(b.keteranganSistem ? [`  - Keterangan sistem: ${b.keteranganSistem}`, `  - Alasan asli model: ${b.alasan}`] : []),
      );
    }
    baris.push("", `Risiko menurut Penguji: ${h.penguji.risiko}`, "");
  }
  return baris.join("\n");
}

const perintah = process.argv[2];
if (perintah === "bekukan") bekukan();
else if (perintah === "jalankan") await jalankan();
else console.log("Pakai: npx tsx scripts/uji-argumen.mts bekukan | jalankan");
