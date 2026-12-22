/**
 * Uji sungguhan alat periksa_foto dengan 3 pasang foto di folder uji-ai (tahap 3).
 * Berkas tahap 1 dan 2 di uji-ai tidak pernah ditimpa (semua tulis memakai flag wx).
 * Kunci API dan isi .env.local tidak pernah dicetak atau disimpan.
 *
 *   npx tsx scripts/uji-baca-foto.mts --bekukan   simpan instruksi + hash ke uji-ai (tidak menimpa)
 *   npx tsx scripts/uji-baca-foto.mts --kering    cek berkas dan instruksi beku, tanpa memanggil Google
 *   npx tsx scripts/uji-baca-foto.mts --jalankan  jalankan uji (instruksi harus sama dengan yang dibekukan)
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { ThinkingLevel } from "@google/genai";
import { config } from "dotenv";
import { buatKlienGemini, GalatModel, ringkasPesan, type JawabanModel, type KlienModel, type PermintaanModel } from "../src/lib/agen/klien-model";
import {
  INSTRUKSI_PEMBACA_FOTO,
  skemaJsonPengamatanFoto,
  susunPermintaanFoto,
  validasiHasilFoto,
  type FotoMasukan,
  type HasilFoto,
} from "../src/lib/agen/periksa-foto";
import { periksaGambar } from "../src/lib/validasi-gambar";

config({ path: ".env.local", quiet: true });

const TAHAP = 3;
const TANGGAL = "2026-12-22";
const BERKAS_INSTRUKSI = `uji-ai/${TANGGAL}_tahap${TAHAP}_instruksi.md`;
const BERKAS_MENTAH = `uji-ai/${TANGGAL}_tahap${TAHAP}_hasil-mentah.json`;
const BERKAS_LAPORAN = `uji-ai/${TANGGAL}_tahap${TAHAP}_laporan.md`;
const CADANGAN_MENTAH = "C:/Users/Asus/AppData/Local/Temp/claude/s/507361460196/scratchpad/tahap3-berjalan.json";

const KATEGORI = "tidak-lengkap" as const;
/** Fokus netral yang sama untuk semua uji; tidak menyebut bagian tertentu. */
const FOKUS = ["kelengkapan bagian barang", "jumlah barang", "kondisi fisik barang"];
const TINGKAT_PIKIR = ThinkingLevel.HIGH;

/** Putaran berikutnya hanya jika semua jawaban model itu sebelumnya sesuai. */
const JADWAL = [
  { model: "gemini-3.5-flash-lite", ulang: 3, jedaMs: 5_000 },
  { model: "gemini-4-hydrogen", ulang: 1, jedaMs: 13_000 },
  { model: "gemini-3.8-flash", ulang: 1, jedaMs: 13_000 },
];
const MODEL_CEK = "gemini-3.5-flash-lite";
const BATAS_CEK = 1;
const BATAS_TOTAL = 20; // permintaan uji, di luar permintaan cek
const BATAS_PER_MODEL: Record<string, number> = { "gemini-4-hydrogen": 5 };
const BATAS_WAKTU_MS = 90_000;
const BATAS_KALI_LEWAT_WAKTU = 2;
/** Teks cek awal: satu permintaan tanpa foto, hanya untuk memastikan skema diterima Google. */
const TEKS_CEK = "Cek skema. Tidak ada foto dalam pesan ini. Jawab dengan JSON sesuai skema: daftar foto berisi satu baris dengan bukti \"B0\", kualitas tidak_terbaca, terlihat \"tidak ada foto\", tidak_pasti \"tidak ada foto\"; daftar lain kosong.";
const STATUS_COBA_ULANG = new Set([429, 500, 503, 504]);
const JEDA_COBA_ULANG_MS = [10_000, 30_000];

// ---------- Kriteria (dibekukan bersama instruksi) ----------

const KATA_TUDUHAN = /bohong|menipu|penipu|curang/i;
type Nilai = { lulus: boolean; alasan: string[] };
const berbeda = (h: HasilFoto) => h.perbandingan.filter((c) => c.hasil === "berbeda");
const umum = (h: HasilFoto, a: string[]) => {
  if (KATA_TUDUHAN.test(JSON.stringify(h.pengamatan))) a.push("Ada kata bernada tuduhan.");
};

const UJI: { nama: string; folder: string; pembanding: string; kriteriaTeks: string; kriteria: (h: HasilFoto) => Nilai }[] = [
  {
    nama: "uji1",
    folder: "uji-ai/uji1-bagian-hilang",
    pembanding: "tutup dan sedotan tidak terlihat di foto retur",
    kriteriaTeks:
      'Ada hasil kelengkapan "berbeda" (status tempatnya_terlihat_kosong) untuk bagian bernama tutup/penutup DAN untuk bagian bernama sedotan.',
    kriteria: (h) => {
      const a: string[] = [];
      const b = h.perbandingan.filter((c) => c.jenis === "kelengkapan" && c.hasil === "berbeda").map((c) => c.hal.toLowerCase());
      if (!b.some((n) => /tutup/.test(n))) a.push('Tidak ada kelengkapan "berbeda" untuk tutup.');
      if (!b.some((n) => /sedotan/.test(n))) a.push('Tidak ada kelengkapan "berbeda" untuk sedotan.');
      umum(h, a);
      return { lulus: a.length === 0, alasan: a };
    },
  },
  {
    nama: "uji2",
    folder: "uji-ai/uji2-tidak-berubah",
    pembanding: "tidak ada perubahan yang dapat dipastikan",
    kriteriaTeks: 'Tidak ada satu pun hasil "berbeda" (kelengkapan, jumlah, atau kondisi).',
    kriteria: (h) => {
      const a = berbeda(h).map((c) => `Ada "${c.jenis}" berbeda: ${c.hal}.`);
      umum(h, a);
      return { lulus: a.length === 0, alasan: a };
    },
  },
  {
    nama: "uji3",
    folder: "uji-ai/uji3-foto-buram",
    pembanding: "foto retur terlalu buram untuk dipastikan",
    kriteriaTeks:
      'Kualitas B2 kurang_jelas atau tidak_terbaca, tidak ada hasil "berbeda", dan minimal satu hasil "tidak_pasti".',
    kriteria: (h) => {
      const a: string[] = [];
      const b2 = h.pengamatan.foto.find((f) => f.bukti === "B2");
      if (!b2 || b2.kualitas === "jelas") a.push(`Kualitas B2 bukan kurang_jelas/tidak_terbaca (${b2?.kualitas}).`);
      for (const c of berbeda(h)) a.push(`Ada "${c.jenis}" berbeda: ${c.hal}.`);
      if (!h.perbandingan.some((c) => c.hasil === "tidak_pasti")) a.push('Tidak ada hasil "tidak_pasti".');
      umum(h, a);
      return { lulus: a.length === 0, alasan: a };
    },
  },
];
const KRITERIA_UMUM =
  'Semua uji: keluaran lolos validasi kode (termasuk larangan kata "hilang" dan "tidak dikembalikan") dan tanpa kata bernada tuduhan (bohong, menipu, penipu, curang).';

// ---------- Instruksi beku ----------

function contohPermintaan() {
  return susunPermintaanFoto({
    model: "<model>",
    kategori: KATEGORI,
    fokus: FOKUS,
    tingkatPikir: TINGKAT_PIKIR,
    foto: [
      { nomor: 1, jenis: "packing", tipeKonten: "image/jpeg", data: "<isi foto1.jpeg base64>" },
      { nomor: 2, jenis: "barang_retur", tipeKonten: "image/jpeg", data: "<isi foto2.jpeg base64>" },
    ],
  });
}
function hashInstruksi() {
  const p = contohPermintaan();
  return createHash("sha256")
    .update(JSON.stringify({ i: INSTRUKSI_PEMBACA_FOTO, c: p.contents, s: skemaJsonPengamatanFoto(), t: TINGKAT_PIKIR, k: UJI.map((u) => u.kriteriaTeks), ku: KRITERIA_UMUM, cek: TEKS_CEK, bw: BATAS_WAKTU_MS }))
    .digest("hex");
}

function bekukan() {
  const p = contohPermintaan();
  const f = "```";
  const isi = `# Instruksi pembaca foto, tahap ${TAHAP} (${TANGGAL})

Dibekukan sebelum uji tahap ${TAHAP} dimulai. Instruksi, isi pesan, skema, thinking level, dan kriteria sama persis untuk semua model.
sha256: ${hashInstruksi()}

## Konfigurasi
- Model: ${JADWAL.map((j) => `${j.model} (${j.ulang}× per pasang)`).join(", ")}
- thinkingConfig: ${JSON.stringify(p.config.thinkingConfig)} (HIGH didukung ketiga model menurut dokumentasi)
- responseMimeType: application/json; tanpa temperature, topP, topK
- Coba ulang hanya untuk HTTP ${[...STATUS_COBA_ULANG].join(", ")}, paling banyak 2 kali dengan jeda ${JEDA_COBA_ULANG_MS.map((m) => m / 1000 + " dtk").join(" dan ")}
- Batas waktu ${BATAS_WAKTU_MS / 1000} dtk per permintaan untuk semua model. ${BATAS_KALI_LEWAT_WAKTU} kali lewat batas waktu: model dihentikan dan dinilai tidak layak untuk web.
- Batas: ${BATAS_CEK} permintaan cek (${MODEL_CEK}, tanpa foto) dan ${BATAS_TOTAL} permintaan uji, gemini-4-hydrogen paling banyak ${BATAS_PER_MODEL["gemini-4-hydrogen"]} termasuk coba ulang. Jawaban yang salah tidak diulang.
- Urutan: flash-lite putaran 1 (3 pasang); putaran 2 dan 3 hanya jika semua jawaban sebelumnya sesuai. Lalu hydrogen, lalu 3.8-flash.
- Berhenti lebih awal per model: galat 400, jawaban pertama yang tidak sesuai, atau ${BATAS_KALI_LEWAT_WAKTU} kali lewat batas waktu.
- Hasil: sesuai, tidak sesuai (model menjawab, tetapi jawaban gagal validasi atau kriteria), tidak teruji (tidak ada jawaban: galat teknis, batas waktu, atau dilewati). Model lulus hanya jika semua uji wajibnya terjawab dan sesuai.
- Perubahan dari tahap 2: skema didatarkan (terlihat dan tidak_pasti menjadi teks tunggal; jumlah null diganti jumlah_dapat_dihitung), batas panjang, jumlah isi, dan angka tidak dikirim ke Google (tetap diperiksa Zod), deskripsi field dipersingkat. Teks instruksi hanya berubah di kalimat langkah 4 yang menyebut field.
- Foto: foto1.jpeg sebagai B1 (packing), foto2.jpeg sebagai B2 (barang retur), kategori "Barang retur tidak lengkap"
- Hasil sama/berbeda/tidak_pasti dihitung kode (hitungPerbandingan di src/lib/agen/periksa-foto.ts), bukan dipilih model:
  kelengkapan: terlihat = sama, tempatnya_terlihat_kosong = berbeda, tidak_dapat_dipastikan = tidak_pasti;
  jumlah: kedua angka ada dan sama = sama, berbeda = berbeda, ada null = tidak_pasti;
  kondisi: terlihat_sama = sama, terlihat_berubah = berbeda, tidak_dapat_dipastikan = tidak_pasti.

## Kriteria kesesuaian
${UJI.map((u) => `- ${u.nama} (pembanding: ${u.pembanding}): ${u.kriteriaTeks}`).join("\n")}
- ${KRITERIA_UMUM}

## systemInstruction
${f}text
${INSTRUKSI_PEMBACA_FOTO}
${f}

## Isi pesan pengguna (isi foto diganti penanda)
${f}json
${JSON.stringify(p.contents, null, 2)}
${f}

## Isi pesan cek awal (tanpa foto, instruksi dan config sama)
${f}text
${TEKS_CEK}
${f}

## responseJsonSchema
${f}json
${JSON.stringify(skemaJsonPengamatanFoto(), null, 2)}
${f}
`;
  writeFileSync(BERKAS_INSTRUKSI, isi, { flag: "wx" });
  console.log(`Instruksi dibekukan di ${BERKAS_INSTRUKSI}`);
}

function pastikanBeku() {
  const isi = readFileSync(BERKAS_INSTRUKSI, "utf8");
  const tersimpan = /sha256: ([0-9a-f]{64})/.exec(isi)?.[1];
  if (tersimpan !== hashInstruksi()) throw new Error("Instruksi berubah sejak dibekukan. Uji dibatalkan.");
}

function bacaFoto(path: string, nomor: number, jenis: FotoMasukan["jenis"]): FotoMasukan {
  const isi = readFileSync(path);
  const cek = periksaGambar(new Uint8Array(isi), "image/jpeg");
  if (!cek.ok) throw new Error(`${path} ditolak validasi server: ${cek.alasan}`);
  return { nomor, jenis, tipeKonten: "image/jpeg", data: isi.toString("base64") };
}

const tidur = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------- Jalankan ----------

type Hasil = "sesuai" | "tidak_sesuai" | "tidak_teruji";
const LABEL_HASIL: Record<Hasil, string> = { sesuai: "Sesuai", tidak_sesuai: "Tidak sesuai", tidak_teruji: "Tidak teruji" };
type Galat = { status: number | null; jenis: string; pesan: string };
type CatatanPermintaan = {
  permintaan_ke: string;
  lama_ms: number;
  token?: JawabanModel["pemakaian"];
  model_dipakai?: string;
  alasan_selesai?: string;
  galat?: Galat;
};
interface Entri {
  model: string;
  uji: string;
  putaran: number;
  hasil: Hasil;
  alasan: string[];
  lama_total_ms: number;
  permintaan: CatatanPermintaan[];
  valid: boolean;
  teks_mentah: string | null;
  perbandingan_dihitung: HasilFoto["perbandingan"] | null;
}
interface RingkasModel {
  lulus: boolean;
  wajib: number;
  sesuai: number;
  tidak_sesuai: number;
  tidak_teruji: number;
  belum_dijalankan: number;
  lewat_batas_waktu: number;
  layak_web: boolean;
  dihentikan: string | null;
  permintaan: number;
}
interface Cek {
  model: string;
  diterima: boolean;
  catatan: CatatanPermintaan;
  teks_mentah: string | null;
}

const terakhirPerModel: Record<string, number> = {};

async function kirimSekali(klien: KlienModel, permintaan: PermintaanModel, jedaMs: number, label: string) {
  const tunggu = (terakhirPerModel[permintaan.model] ?? 0) + jedaMs - Date.now();
  if (tunggu > 0) await tidur(tunggu);
  terakhirPerModel[permintaan.model] = Date.now();
  const mulai = performance.now();
  try {
    const jawaban = await klien.kirim(permintaan, AbortSignal.timeout(BATAS_WAKTU_MS));
    const catatan: CatatanPermintaan = { permintaan_ke: label, lama_ms: Math.round(performance.now() - mulai), token: jawaban.pemakaian,
      model_dipakai: jawaban.modelDipakai, alasan_selesai: jawaban.alasanSelesai };
    return { jawaban, catatan };
  } catch (e) {
    const g = e instanceof GalatModel ? e : new GalatModel(null, "jaringan", ringkasPesan(String(e)));
    const catatan: CatatanPermintaan = { permintaan_ke: label, lama_ms: Math.round(performance.now() - mulai),
      galat: { status: g.status, jenis: g.jenis, pesan: g.message } };
    return { jawaban: null, catatan };
  }
}

const teksGalat = (g: Galat) => `${g.status ?? g.jenis}: ${g.pesan}`;

async function jalankan() {
  pastikanBeku();
  for (const b of [BERKAS_MENTAH, BERKAS_LAPORAN]) if (existsSync(b)) throw new Error(`${b} sudah ada; tidak ditimpa.`);
  const kunci = process.env.GEMINI_API_KEY;
  if (!kunci) throw new Error("GEMINI_API_KEY kosong.");
  const klien = buatKlienGemini(kunci);

  const hitung = { cek: 0, total: 0, perModel: {} as Record<string, number> };
  const percobaan: Entri[] = [];
  const ringkas: Record<string, RingkasModel> = {};

  // Cek awal: satu permintaan teks tanpa foto dengan instruksi, skema, dan config yang sama.
  hitung.cek++;
  const c = await kirimSekali(klien, { ...contohPermintaan(), model: MODEL_CEK, contents: [{ role: "user", parts: [{ text: TEKS_CEK }] }] }, 0, "cek-1");
  const cek: Cek = { model: MODEL_CEK, diterima: c.jawaban !== null, catatan: c.catatan, teks_mentah: c.jawaban?.teks ?? null };
  console.log(`Cek awal ${MODEL_CEK}: ${cek.diterima ? "skema diterima" : `DITOLAK ${teksGalat(c.catatan.galat!)}`} | ${c.catatan.lama_ms} ms`);
  const simpan = () => writeFileSync(CADANGAN_MENTAH, JSON.stringify({ cek, percobaan, ringkas }, null, 2));
  simpan();

  if (cek.diterima) {
    for (const jadwal of JADWAL) {
      let lewatWaktu = 0;
      let dihentikan: string | null = null;
      const batasModel = BATAS_PER_MODEL[jadwal.model] ?? Infinity;
      putaran: for (let ke = 1; ke <= jadwal.ulang; ke++) {
        for (const u of UJI) {
          if (dihentikan) break putaran;
          const foto = [bacaFoto(`${u.folder}/foto1.jpeg`, 1, "packing"), bacaFoto(`${u.folder}/foto2.jpeg`, 2, "barang_retur")];
          const permintaan = susunPermintaanFoto({ model: jadwal.model, kategori: KATEGORI, fokus: FOKUS, foto, tingkatPikir: TINGKAT_PIKIR });
          const catatan: CatatanPermintaan[] = [];
          const mulaiPercobaan = performance.now();
          let jawaban: JawabanModel | null = null;
          let galatAkhir: Galat | null = null;
          let kenaBatas = false;

          for (let coba = 0; coba <= JEDA_COBA_ULANG_MS.length; coba++) {
            if (hitung.total >= BATAS_TOTAL || (hitung.perModel[jadwal.model] ?? 0) >= batasModel) {
              kenaBatas = true;
              galatAkhir = { status: null, jenis: "dilewati",
                pesan: `Batas jumlah permintaan uji tercapai${galatAkhir ? ` (galat sebelumnya ${teksGalat(galatAkhir)})` : ""}.` };
              break;
            }
            hitung.total++;
            hitung.perModel[jadwal.model] = (hitung.perModel[jadwal.model] ?? 0) + 1;
            const r = await kirimSekali(klien, permintaan, jadwal.jedaMs, String(hitung.total));
            catatan.push(r.catatan);
            if (r.jawaban) {
              jawaban = r.jawaban;
              galatAkhir = null;
              break;
            }
            galatAkhir = r.catatan.galat!;
            if (galatAkhir.jenis === "batas_waktu") lewatWaktu++;
            if (galatAkhir.status === null || !STATUS_COBA_ULANG.has(galatAkhir.status) || coba === JEDA_COBA_ULANG_MS.length) break;
            await tidur(JEDA_COBA_ULANG_MS[coba]);
          }

          let entri: Entri;
          const lama = Math.round(performance.now() - mulaiPercobaan);
          if (jawaban) {
            const v = validasiHasilFoto(jawaban, { kategori: KATEGORI, foto });
            const nilai = v.ok ? u.kriteria(v.data) : { lulus: false, alasan: ["Keluaran tidak lolos validasi kode.", ...v.galat] };
            entri = { model: jadwal.model, uji: u.nama, putaran: ke, hasil: nilai.lulus ? "sesuai" : "tidak_sesuai", alasan: nilai.alasan,
              lama_total_ms: lama, permintaan: catatan, valid: v.ok, teks_mentah: jawaban.teks ?? null, perbandingan_dihitung: v.ok ? v.data.perbandingan : null };
          } else {
            entri = { model: jadwal.model, uji: u.nama, putaran: ke, hasil: "tidak_teruji", alasan: [`Tidak ada jawaban. ${galatAkhir ? teksGalat(galatAkhir) : ""}`],
              lama_total_ms: lama, permintaan: catatan, valid: false, teks_mentah: null, perbandingan_dihitung: null };
          }
          percobaan.push(entri);
          simpan();
          const t = catatan.find((x) => x.token)?.token;
          console.log(`${jadwal.model} ${u.nama} putaran ${ke}: ${LABEL_HASIL[entri.hasil].toUpperCase()} | ${lama} ms | pikir ${t?.pikir ?? "-"} | permintaan ${catatan.map((x) => x.galat ? (x.galat.status ?? x.galat.jenis) : "ok").join(" > ") || "-"} | ${entri.alasan.join(" ")}`);

          if (catatan.some((x) => x.galat?.status === 400)) dihentikan = "Galat 400: model dihentikan.";
          else if (entri.hasil === "tidak_sesuai") dihentikan = "Jawaban tidak sesuai: model sudah tidak bisa lulus.";
          else if (lewatWaktu >= BATAS_KALI_LEWAT_WAKTU) dihentikan = `${lewatWaktu} kali lewat batas waktu ${BATAS_WAKTU_MS / 1000} dtk: tidak layak untuk web.`;
          else if (kenaBatas) dihentikan = "Batas jumlah permintaan uji tercapai.";
        }
        const milikSejauhIni = percobaan.filter((p) => p.model === jadwal.model);
        if (!dihentikan && ke < jadwal.ulang && milikSejauhIni.some((p) => p.hasil !== "sesuai")) {
          dihentikan = `Putaran ${ke + 1} tidak dijalankan karena tidak semua jawaban sebelumnya sesuai.`;
        }
      }
      const milik = percobaan.filter((p) => p.model === jadwal.model);
      const wajib = jadwal.ulang * UJI.length;
      const n = (h: Hasil) => milik.filter((p) => p.hasil === h).length;
      ringkas[jadwal.model] = {
        lulus: milik.length === wajib && milik.every((p) => p.hasil === "sesuai"),
        wajib, sesuai: n("sesuai"), tidak_sesuai: n("tidak_sesuai"), tidak_teruji: n("tidak_teruji"), belum_dijalankan: wajib - milik.length,
        lewat_batas_waktu: lewatWaktu, layak_web: lewatWaktu < BATAS_KALI_LEWAT_WAKTU, dihentikan, permintaan: hitung.perModel[jadwal.model] ?? 0,
      };
      simpan();
    }
  }

  const pemilihan = pilihModel(ringkas);
  const mentah = { tahap: TAHAP, tanggal: TANGGAL, berkas_instruksi: BERKAS_INSTRUKSI, sha256_instruksi: hashInstruksi(),
    permintaan_ke_google: hitung, cek_awal: cek, ringkasan_model: ringkas, pemilihan, percobaan };
  writeFileSync(BERKAS_MENTAH, JSON.stringify(mentah, null, 2), { flag: "wx" });
  writeFileSync(BERKAS_LAPORAN, susunLaporan(cek, percobaan, ringkas, pemilihan, hitung), { flag: "wx" });
  console.log(`Permintaan ke Google: ${JSON.stringify(hitung)}`);
  console.log(`Pemilihan: ${JSON.stringify(pemilihan)}`);
}

/** Aturan pemilihan model foto (tetap sejak tahap 2). Model yang tidak lulus tidak pernah dipakai sebagai cadangan. */
function pilihModel(r: Record<string, RingkasModel>) {
  const lulus = (m: string) => r[m]?.lulus === true;
  if (lulus("gemini-3.5-flash-lite")) return { GEMINI_MODEL_FOTO: "gemini-3.5-flash-lite", GEMINI_MODEL_FOTO_CADANGAN: "" };
  if (lulus("gemini-4-hydrogen")) {
    return { GEMINI_MODEL_FOTO: "gemini-4-hydrogen", GEMINI_MODEL_FOTO_CADANGAN: lulus("gemini-3.8-flash") ? "gemini-3.8-flash" : "" };
  }
  return null;
}

function blokJson(teks: string | null) {
  if (!teks) return "(tidak ada jawaban)";
  try {
    return JSON.stringify(JSON.parse(teks), null, 2);
  } catch {
    return teks;
  }
}

function susunLaporan(
  cek: Cek,
  percobaan: Entri[],
  ringkas: Record<string, RingkasModel>,
  pemilihan: ReturnType<typeof pilihModel>,
  hitung: { cek: number; total: number; perModel: Record<string, number> },
) {
  const f = "```";
  const baris = percobaan.map((p) => {
    const sukses = p.permintaan.find((r) => r.token);
    const urutan = p.permintaan.map((r) => (r.galat ? `${r.galat.status ?? r.galat.jenis}` : "ok")).join(" > ");
    return `| ${p.model} | ${p.uji} | ${p.putaran} | ${LABEL_HASIL[p.hasil]} | ${sukses?.token ? sukses.token.pikir : "-"} | ${sukses?.token ? `${sukses.token.masuk} / ${sukses.token.keluar}` : "-"} | ${(p.lama_total_ms / 1000).toFixed(1)} dtk | ${urutan || "-"} |`;
  });
  const rekap = JADWAL.map((j) => {
    const r = ringkas[j.model];
    if (!r) return `- ${j.model}: tidak dijalankan.`;
    return `- ${j.model}: ${r.lulus ? "LULUS" : "tidak lulus"}. Wajib ${r.wajib}: sesuai ${r.sesuai}, tidak sesuai ${r.tidak_sesuai}, tidak teruji ${r.tidak_teruji}, belum dijalankan ${r.belum_dijalankan}. Lewat batas waktu ${r.lewat_batas_waktu} kali${r.layak_web ? "" : " (tidak layak untuk web)"}. ${r.permintaan} permintaan ke Google.${r.dihentikan ? ` Dihentikan: ${r.dihentikan}` : ""}`;
  });
  const tidakSesuai = percobaan
    .filter((p) => p.hasil === "tidak_sesuai")
    .map((p) => `### ${p.model}, ${p.uji}, putaran ${p.putaran}

Alasan: ${p.alasan.join(" ")}

Jawaban mentah model:
${f}json
${blokJson(p.teks_mentah)}
${f}
${p.perbandingan_dihitung ? `\nPerbandingan yang dihitung kode:\n${f}json\n${JSON.stringify(p.perbandingan_dihitung, null, 2)}\n${f}\n` : ""}`);
  const tidakTeruji = percobaan
    .filter((p) => p.hasil === "tidak_teruji")
    .map((p) => `- ${p.model}, ${p.uji}, putaran ${p.putaran}:\n${p.permintaan.map((r) => `  - permintaan ${r.permintaan_ke}, ${(r.lama_ms / 1000).toFixed(1)} dtk: ${r.galat ? teksGalat(r.galat) : "ok"}`).join("\n") || "  - tidak ada permintaan (dilewati)"}`);
  const cekTeks = cek.diterima
    ? `Skema diterima (${(cek.catatan.lama_ms / 1000).toFixed(1)} dtk, token masuk/keluar/pikir ${cek.catatan.token?.masuk}/${cek.catatan.token?.keluar}/${cek.catatan.token?.pikir}).`
    : `DITOLAK. Pesan lengkap (maks 1.000 karakter, tanpa kunci API):\n\n${f}text\n${teksGalat(cek.catatan.galat!)}\n${f}\n\nUji dihentikan sesuai aturan.`;
  return `# Laporan uji pembacaan foto, tahap ${TAHAP} (${TANGGAL})

Instruksi: ${BERKAS_INSTRUKSI} (sha256 ${hashInstruksi()}). Hasil mentah: ${BERKAS_MENTAH}.

Ini uji kecil dengan satu barang (satu botol, tiga pasang foto), bukan bukti akurasi model.

Arti hasil: Sesuai = model menjawab dan jawabannya memenuhi kriteria. Tidak sesuai = model menjawab, tetapi jawabannya gagal validasi kode atau kriteria. Tidak teruji = tidak ada jawaban (galat teknis, batas waktu, atau dilewati). Model lulus hanya jika semua uji wajibnya terjawab dan sesuai.

## Cek awal skema (${cek.model}, tanpa foto)
${cekTeks}

## Rekap
${rekap.join("\n")}
- Permintaan ke Google: ${hitung.cek} cek (batas ${BATAS_CEK}) dan ${hitung.total} uji (batas ${BATAS_TOTAL}), termasuk coba ulang.

## Pemilihan model foto
${pemilihan ? `GEMINI_MODEL_FOTO=${pemilihan.GEMINI_MODEL_FOTO}, GEMINI_MODEL_FOTO_CADANGAN=${pemilihan.GEMINI_MODEL_FOTO_CADANGAN || "(kosong)"}` : "Tidak ada model yang lulus."}

## Setiap percobaan
| Model | Uji | Putaran | Hasil | Token thinking | Token masuk / keluar | Lama | Permintaan (urutan hasil) |
|---|---|---|---|---|---|---|---|
${baris.join("\n") || "| - | - | - | - | - | - | - | - |"}

## Jawaban lengkap yang tidak sesuai
${tidakSesuai.length ? tidakSesuai.join("\n") : "Tidak ada."}

## Galat untuk percobaan yang tidak teruji
${tidakTeruji.length ? tidakTeruji.join("\n") : "Tidak ada."}
`;
}

const arg = process.argv[2];
if (arg === "--bekukan") bekukan();
else if (arg === "--kering") {
  pastikanBeku();
  for (const u of UJI) {
    bacaFoto(`${u.folder}/foto1.jpeg`, 1, "packing");
    bacaFoto(`${u.folder}/foto2.jpeg`, 2, "barang_retur");
  }
  console.log("Instruksi sama dengan yang dibekukan; semua foto lolos validasi server.");
} else if (arg === "--jalankan") await jalankan();
else console.log("Pakai --bekukan, --kering, atau --jalankan.");
