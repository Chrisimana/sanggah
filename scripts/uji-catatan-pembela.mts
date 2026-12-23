/**
 * Uji sungguhan instruksi catatan Pembela (tahap 5 proyek, perapian E2): catatan tidak boleh memakai istilah
 * penilaian kekuatan. Hanya Pembela, hanya gemini-3.5-flash-lite, MAKSIMAL 3 permintaan (satu per kasus uji1-3),
 * tanpa perbaikan format dan tanpa coba ulang. Jawaban yang tidak sesuai tidak diulang. Tidak menulis ke database.
 *
 *   npx tsx scripts/uji-catatan-pembela.mts bekukan    -> tulis instruksi dan hash (tidak memanggil Google)
 *   npx tsx scripts/uji-catatan-pembela.mts jalankan   -> panggil Google; hanya seizin pemilik proyek
 *
 * Kunci API dan isi .env.local tidak pernah dicetak atau disimpan. Berkas hasil ditulis dengan flag wx (tidak menimpa).
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { config } from "dotenv";
import { INSTRUKSI_PEMBELA, jalankanPembela, siapkanMasukan, SKEMA_JSON_PEMBELA, type MasukanArgumen } from "../src/lib/agen/argumen";
import { buatKlienGemini, type KlienModel } from "../src/lib/agen/klien-model";
import { konfigurasiDariEnv } from "../src/lib/agen/konfigurasi";
import { buatAnggaran, GalatAgen, type KonteksPanggil } from "../src/lib/agen/pemanggil";
import { catatanPembelaTampil, memakaiIstilahKekuatan } from "../src/lib/catatan-pembela";
import type { IdSyarat, JenisFoto, Kekuatan, StatusSyarat } from "../src/lib/types";

const MODEL = "gemini-3.5-flash-lite";
const BATAS_PERMINTAAN = 3;
const JEDA_MS = 5_000;
const MASUKAN = "uji-ai/2026-12-22_tahap5_masukan-argumen.json";
const BERKAS_INSTRUKSI = "uji-ai/2026-12-23_tahap5d_instruksi.md";
const BERKAS_MENTAH = "uji-ai/2026-12-23_tahap5d_hasil-mentah.json";
const BERKAS_LAPORAN = "uji-ai/2026-12-23_tahap5d_laporan.md";
const CATATAN_PUTARAN =
  "Instruksi catatan Pembela diubah: catatan menyebut foto yang dipakai dan keterbatasannya, tanpa kata kuat, lemah, perlu bukti, atau layak. Jawaban tidak ditolak karena kata itu; tampilan menyembunyikan catatan yang memakainya.";

const cfg = konfigurasiDariEnv({ GEMINI_MODEL_AGEN: MODEL, GEMINI_MODEL_FOTO: "tidak-dipakai" });
const bahanBeku = { CATATAN_PUTARAN, INSTRUKSI_PEMBELA, SKEMA_JSON_PEMBELA, MODEL, BATAS_PERMINTAAN };
const hash = createHash("sha256").update(JSON.stringify(bahanBeku)).digest("hex");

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

function bekukan() {
  const f = "```";
  writeFileSync(
    BERKAS_INSTRUKSI,
    `# Instruksi uji catatan Pembela (2026-12-23, tahap 5d)

Dibekukan sebelum uji. sha256: ${hash}

${CATATAN_PUTARAN}

Model: ${MODEL} saja. Batas: ${BATAS_PERMINTAAN} permintaan (satu per kasus uji1, uji2, uji3), tanpa perbaikan format dan tanpa coba ulang.
Masukan: ${MASUKAN}. Hanya Pembela. Tidak menulis ke database.

## Harapan
Catatan Pembela tidak memakai kata kuat, lemah, perlu bukti, atau layak. Argumen tidak dinilai dalam uji ini.

## Instruksi Pembela
${f}
${INSTRUKSI_PEMBELA}
${f}
`,
    { flag: "wx" },
  );
  console.log(`Instruksi dibekukan: ${BERKAS_INSTRUKSI}\nsha256 ${hash}`);
}

async function jalankan() {
  if (!readFileSync(BERKAS_INSTRUKSI, "utf8").includes(hash)) throw new Error("Instruksi berubah sejak dibekukan. Uji dibatalkan.");
  for (const b of [BERKAS_MENTAH, BERKAS_LAPORAN]) if (existsSync(b)) throw new Error(`${b} sudah ada; tidak ditimpa.`);
  config({ path: ".env.local", quiet: true });
  const kunci = process.env.GEMINI_API_KEY;
  if (!kunci) throw new Error("GEMINI_API_KEY belum diisi.");
  const asli = buatKlienGemini(kunci);
  let dipakai = 0;
  let terakhir = 0;
  const teks: { t: string | null } = { t: null };
  const klien: KlienModel = {
    async kirim(p, sinyal) {
      if (p.model !== MODEL) throw new Error(`Model ${p.model} tidak diizinkan.`);
      const j = await asli.kirim(p, sinyal);
      teks.t = j.teks ?? null;
      return j;
    },
  };
  const data = JSON.parse(readFileSync(MASUKAN, "utf8")) as { kasus: BarisMasukan[] };
  const hasil: Record<string, unknown> = {};
  const panggilan: unknown[] = [];

  for (const nama of ["uji1", "uji2", "uji3"]) {
    const baris = data.kasus.find((k) => k.nama === nama)!;
    const m = siapkanMasukan(keMasukan(baris));
    const ktx: KonteksPanggil = {
      port: {
        klien,
        konfigurasi: { ...cfg, maksUlangan: 0 },
        async jatah(model) {
          if (model !== MODEL || dipakai >= BATAS_PERMINTAAN) throw new GalatAgen("kuota_habis");
          const tunggu = terakhir + JEDA_MS - Date.now();
          if (tunggu > 0) await new Promise((r) => setTimeout(r, tunggu));
          terakhir = Date.now();
          dipakai++;
        },
        tidur: (ms) => new Promise((r) => setTimeout(r, ms)),
        sekarang: () => Date.now(),
      },
      // 1 permintaan utama, 0 ulangan: tanpa perbaikan format dan tanpa coba ulang.
      anggaran: buatAnggaran(1, 0),
      sinyal: AbortSignal.timeout(120_000),
      sisaWaktu: () => 120_000,
      async catatPanggilan(c) {
        panggilan.push({ uji: nama, galat: c.galat, lamaMs: c.lamaMs, token: c.token, teks_mentah: c.galat ? null : teks.t });
      },
      async pesanLangkah() {},
    };
    try {
      const h = await jalankanPembela(m, ktx);
      const tampil = catatanPembelaTampil(h.catatan, h.argumen.length);
      hasil[nama] = {
        status: "selesai",
        argumen: h.argumen,
        catatan: h.catatan,
        catatan_memakai_istilah_kekuatan: memakaiIstilahKekuatan(h.catatan),
        catatan_tampil: tampil.teks,
        argumen_memakai_istilah_kekuatan: h.argumen.filter((a) => memakaiIstilahKekuatan(a.isi)).map((a) => a.kode),
      };
    } catch (e) {
      hasil[nama] = { status: "gagal", kode: e instanceof GalatAgen ? e.kode : "tidak_dikenal" };
    }
    console.log(`${nama}: ${(hasil[nama] as { status: string }).status}; permintaan sejauh ini ${dipakai}`);
  }

  writeFileSync(BERKAS_MENTAH, JSON.stringify({ tanggal: "2026-12-23", model: MODEL, hash_instruksi: hash, permintaan_total: dipakai, panggilan, hasil }, null, 2), { flag: "wx" });
  const baris = [
    "# Laporan uji catatan Pembela (2026-12-23, tahap 5d)",
    "",
    CATATAN_PUTARAN,
    "",
    `Model ${MODEL}, instruksi sha256 ${hash}. Permintaan: ${dipakai} dari batas ${BATAS_PERMINTAAN}. Tanpa ulangan.`,
    "",
  ];
  for (const nama of ["uji1", "uji2", "uji3"]) {
    const h = hasil[nama] as { status: string; kode?: string; argumen?: { kode: string; isi: string; bukti: number[] }[]; catatan?: string; catatan_memakai_istilah_kekuatan?: boolean; catatan_tampil?: string; argumen_memakai_istilah_kekuatan?: string[] };
    baris.push(`## ${nama}`, "");
    if (h.status !== "selesai") {
      baris.push(`Gagal dengan kode ${h.kode}. Tidak diulang.`, "");
      continue;
    }
    baris.push(
      `Catatan memakai istilah kekuatan: ${h.catatan_memakai_istilah_kekuatan ? "YA (disembunyikan tampilan)" : "TIDAK"}.`,
      `Catatan Pembela: ${h.catatan}`,
      `Catatan yang tampil: ${h.catatan_tampil}`,
      `Argumen (${h.argumen!.length}):`,
      ...h.argumen!.map((a) => `- ${a.kode} (${a.bukti.map((n) => `B${n}`).join(", ")}): ${a.isi}`),
      `Argumen yang memakai kata kekuatan (tidak ditolak, tidak disentuh): ${h.argumen_memakai_istilah_kekuatan!.join(", ") || "-"}`,
      "",
    );
  }
  writeFileSync(BERKAS_LAPORAN, baris.join("\n"), { flag: "wx" });
  console.log(`Selesai. Permintaan ${MODEL}: ${dipakai} dari batas ${BATAS_PERMINTAAN}.`);
}

const perintah = process.argv[2];
if (perintah === "bekukan") bekukan();
else if (perintah === "jalankan") await jalankan();
else console.log("Pakai: bekukan | jalankan");
