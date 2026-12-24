/**
 * Uji kecil: apakah model foto utama (gemini-4-hydrogen) menerima skema pembaca foto tahap 7H (enum nomor bukti dan
 * isi_packing wajib) pada pembacaan foto K04.
 *
 * - Hanya pembacaan foto, tanpa Koordinator, Pembela, atau Penguji. Permintaan disusun persis seperti aplikasi
 *   (susunPermintaanFoto dengan instruksi, skema, klaim seller, dan tingkat pikir aplikasi).
 * - Paling banyak 2 permintaan, semuanya ke gemini-4-hydrogen. Permintaan kedua hanya bila yang pertama gagal karena
 *   layanan sibuk (429/5xx), batas waktu, atau jaringan. Galat 400 tidak diulang. Tidak ada model lain yang dipanggil.
 * - Hasil baca foto tidak ditulis ke database. Kuota: tanpa --catat-kuota hanya DIBACA (putaran 2026-12-24); dengan
 *   --catat-kuota setiap permintaan lebih dulu mengambil giliran per menit dan jatah harian lewat kuota-ai (seperti
 *   aplikasi), jadi tercatat di pemakaian_model_harian; bila jatah harian habis, permintaan tidak dikirim.
 * - Hasil ditulis ke folder baru di uji-ai/ dan tidak menimpa berkas yang sudah ada.
 *
 * Tanpa --asli: hanya menampilkan rencana dan bentuk skema, tanpa jaringan.
 *   node --env-file=.env.local --conditions=react-server --import tsx scripts/uji-hydrogen/skema-baru.mts [--asli]
 *     [--catat-kuota] [--folder uji-ai/<folder baru>]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { ThinkingLevel } from "@google/genai";
import { hitungArah, kalimatKlaim, kalimatTertinggal } from "../../src/lib/agen/arah";
import { buatKlienGemini, GalatModel, type JawabanModel } from "../../src/lib/agen/klien-model";
import { konfigurasiDariEnv, STATUS_COBA_ULANG } from "../../src/lib/agen/konfigurasi";
import { kodeGalatPanggilan } from "../../src/lib/agen/pemanggil";
import { susunPermintaanFoto, validasiHasilFoto, type FotoMasukan } from "../../src/lib/agen/periksa-foto";
import { ringkasGalat } from "../../src/lib/agen/rapikan-jawaban";
import { FOKUS } from "../uji-cadangan/inti";
import { SHA_KASUS } from "../uji-cadangan/muat-kasus";
import { BERKAS_BAWAAN, jenisGambar, muatKasusUji } from "../uji-kasus/muat";

const MODEL = "gemini-4-hydrogen";
const KASUS = "K04";
const MAKS_PERMINTAAN = 2;
const BATAS_WAKTU_MS = 90_000;
const JEDA_SIBUK_MS = 10_000;
const { values } = parseArgs({
  options: {
    asli: { type: "boolean", default: false },
    "catat-kuota": { type: "boolean", default: false },
    folder: { type: "string", default: "uji-ai/2026-12-24_hydrogen-skema-baru-K04_hasil" },
  },
});
const FOLDER = values.folder;
const CATAT_KUOTA = values["catat-kuota"];

const cek = muatKasusUji(BERKAS_BAWAAN);
if (cek.galat.length || cek.sha256 !== SHA_KASUS) throw new Error(`Berkas kasus tidak sesuai (${cek.sha256 ?? "-"}).`);
const k = cek.kasus.find((x) => x.masukan.id === KASUS)!.masukan;
const foto: FotoMasukan[] = k.foto.map((f, i) => {
  const b = readFileSync(f.path);
  const j = jenisGambar(b);
  if (j !== "jpeg" && j !== "webp") throw new Error(`Foto ${i + 1} bukan JPEG/WebP.`);
  return { nomor: i + 1, jenis: f.jenis, tipeKonten: j === "jpeg" ? "image/jpeg" : "image/webp", data: b.toString("base64") };
});

const cfg = konfigurasiDariEnv(process.env);
if (cfg.modelFoto !== MODEL) throw new Error(`Model foto utama di lingkungan ini bukan ${MODEL}.`);
const permintaan = susunPermintaanFoto({
  model: MODEL,
  kategori: k.kategori,
  fokus: [...FOKUS],
  foto,
  klaimSeller: k.klaimSeller,
  tingkatPikir: ThinkingLevel.HIGH,
});
const skema = JSON.stringify(permintaan.config.responseJsonSchema);
const bentukSkema = {
  properti: Object.keys((permintaan.config.responseJsonSchema as { properties: object }).properties),
  adaEnumNomor: skema.includes('"enum":["B'),
  isiPackingWajib: /"required":\[[^\]]*"isi_packing"/.test(skema),
  panjangSkema: skema.length,
};
console.log(`Kasus ${KASUS} (${k.kategori}), ${foto.length} foto: ${foto.map((f) => `B${f.nomor} ${f.jenis}`).join(", ")}`);
console.log(`Skema: ${JSON.stringify(bentukSkema)}`);

if (!values.asli) {
  console.log(`Tanpa --asli: tidak ada permintaan ke Google. Rencana: paling banyak ${MAKS_PERMINTAAN} permintaan ke ${MODEL}.`);
  process.exit(0);
}
if (existsSync(FOLDER)) throw new Error(`${FOLDER} sudah ada; tidak ditimpa.`);
const kunci = process.env.GEMINI_API_KEY;
if (!kunci) throw new Error("GEMINI_API_KEY belum diisi.");

const { ambilGiliranMenit, ambilJatahHarian, sisaHarian } = await import("../../src/lib/server/kuota-ai");
const sisaSebelum = await sisaHarian(MODEL);
console.log(`Sisa kuota ${MODEL} menurut catatan aplikasi (hanya baca): ${sisaSebelum}`);

const klien = buatKlienGemini(kunci);
const percobaan: { ke: number; hasil: "diterima" | "ditolak" | "sibuk" | "galat_lain"; kode: string | null; lamaMs: number }[] = [];
let jawaban: JawabanModel | null = null;
for (let ke = 1; ke <= MAKS_PERMINTAAN; ke++) {
  if (CATAT_KUOTA) {
    // Seperti aplikasi: giliran per menit lalu jatah harian; dicatat SEBELUM permintaan dikirim.
    for (let tunggu = await ambilGiliranMenit(MODEL); tunggu > 0; tunggu = await ambilGiliranMenit(MODEL)) await new Promise((r) => setTimeout(r, tunggu));
    if (!(await ambilJatahHarian(MODEL))) {
      percobaan.push({ ke, hasil: "galat_lain", kode: "kuota_harian_habis", lamaMs: 0 });
      console.log(`Permintaan ${ke}: tidak dikirim, kuota harian ${MODEL} habis menurut catatan aplikasi.`);
      break;
    }
  }
  const t0 = Date.now();
  try {
    jawaban = await klien.kirim(permintaan, AbortSignal.timeout(BATAS_WAKTU_MS));
    percobaan.push({ ke, hasil: "diterima", kode: null, lamaMs: Date.now() - t0 });
    break;
  } catch (e) {
    const g = e instanceof GalatModel ? e : new GalatModel(null, "jaringan", "galat tidak dikenal");
    const kode = kodeGalatPanggilan(g);
    const sibuk = g.jenis === "batas_waktu" || g.jenis === "jaringan" || (g.status !== null && STATUS_COBA_ULANG.has(g.status));
    const hasil = g.status === 400 ? "ditolak" : sibuk ? "sibuk" : "galat_lain";
    percobaan.push({ ke, hasil, kode, lamaMs: Date.now() - t0 });
    console.log(`Permintaan ${ke}: ${hasil} (${kode}) setelah ${Date.now() - t0} ms`);
    if (hasil !== "sibuk") break;
    if (ke < MAKS_PERMINTAAN) await new Promise((r) => setTimeout(r, JEDA_SIBUK_MS));
  }
}

const ringkas: Record<string, unknown> = { model: MODEL, kasus: KASUS, sha256Kasus: cek.sha256, bentukSkema, percobaan, sisaSebelum };
let teksLaporan: string[] = [];
if (jawaban) {
  ringkas.modelDipakai = jawaban.modelDipakai;
  ringkas.token = jawaban.pemakaian;
  ringkas.alasanSelesai = jawaban.alasanSelesai;
  const v = validasiHasilFoto(jawaban, { kategori: k.kategori, foto, jumlahPesanan: k.jumlah, klaimSeller: k.klaimSeller });
  if (!v.ok) {
    ringkas.validasi = { ok: false, kode: ringkasGalat(v.kode) };
    ringkas.jawabanMentah = (jawaban.teks ?? "").slice(0, 20_000);
    teksLaporan = [`Jawaban diterima Google tetapi tidak lolos pemeriksaan kode: ${ringkasGalat(v.kode)}`];
  } else {
    const p = v.data.pengamatan;
    const arah = hitungArah(k.kategori, v.data.perbandingan, v.data.identitas);
    ringkas.validasi = { ok: true, dibersihkan: v.dibersihkan, dipotong: v.dipotong.length };
    ringkas.bacaan = p;
    ringkas.perbandingan = v.data.perbandingan;
    ringkas.identitas = v.data.identitas;
    ringkas.arah = arah;
    ringkas.catatanKlaim = kalimatKlaim(k.kategori, v.data.perbandingan, arah, v.data.identitas);
    ringkas.catatanTertinggal = kalimatTertinggal(v.data.perbandingan);
    teksLaporan = [
      "Jawaban lolos pemeriksaan kode.",
      "",
      "Isi packing (dari foto packing, tanpa klaim):",
      ...(p.isi_packing ?? []).map((x) => `- ${x.nama} (${x.jenis}, ${x.bukti})`),
      "",
      "Daftar bagian:",
      ...p.bagian_awal.map((b) => `- ${b.nama} (${b.bukti_awal})${b.disebut_klaim ? ", disebut di klaim" : ""}`),
      "",
      "Perbandingan:",
      ...v.data.perbandingan.map((c) => `- ${c.jenis}: ${c.hal}: ${c.hasil}${c.ditambahSistem ? " (ditambahkan sistem)" : ""}`),
      "",
      `Identitas barang: ${v.data.identitas?.hasil ?? "-"}`,
      `Arah dihitung kode: ${arah}`,
      `Catatan klaim: ${ringkas.catatanKlaim ?? "-"}`,
      `Bagian tertinggal ditambahkan sistem: ${ringkas.catatanTertinggal ?? "tidak ada"}`,
      `Rujukan dibersihkan: ${v.dibersihkan.length ? ringkasGalat(v.dibersihkan) : "tidak ada"}`,
    ];
  }
}
const sisaSesudah = await sisaHarian(MODEL);
ringkas.sisaSesudah = sisaSesudah;

const terbukti = percobaan.some((x) => x.hasil === "diterima")
  ? "DITERIMA"
  : percobaan.some((x) => x.hasil === "ditolak")
    ? "DITOLAK"
    : "BELUM TERBUKTI";
ringkas.kesimpulan = terbukti;
mkdirSync(FOLDER, { recursive: true });
writeFileSync(`${FOLDER}/hasil.json`, JSON.stringify(ringkas, null, 2) + "\n");
writeFileSync(
  `${FOLDER}/laporan.md`,
  [
    `# Uji skema baru pada ${MODEL}: pembacaan foto ${KASUS}`,
    "",
    `Tanggal: ${new Date().toISOString()}. Berkas kasus sha256 ${cek.sha256}.`,
    `Hanya pembacaan foto, permintaan disusun seperti aplikasi (skema tahap 7H: enum nomor bukti, isi_packing wajib). Paling banyak ${MAKS_PERMINTAAN} permintaan ke ${MODEL}, tanpa model lain, ${CATAT_KUOTA ? "hasil baca tidak ditulis ke database; setiap permintaan dicatat di kuota aplikasi sebelum dikirim." : "tanpa menulis ke database (kuota hanya dibaca; permintaan ini tidak tercatat di penghitung kuota aplikasi)."}`,
    "",
    `Skema: properti ${bentukSkema.properti.join(", ")}; enum nomor bukti ${bentukSkema.adaEnumNomor ? "ada" : "tidak ada"}; isi_packing wajib ${bentukSkema.isiPackingWajib ? "ya" : "tidak"}; panjang ${bentukSkema.panjangSkema} karakter.`,
    "",
    `Kesimpulan: ${terbukti}`,
    "",
    "Percobaan:",
    ...percobaan.map((x) => `- ${x.ke}: ${x.hasil}${x.kode ? ` (kode ${x.kode})` : ""}, ${x.lamaMs} ms`),
    jawaban ? `Model yang dilaporkan Google: ${jawaban.modelDipakai}. Token masuk ${jawaban.pemakaian.masuk}, keluar ${jawaban.pemakaian.keluar}, pikir ${jawaban.pemakaian.pikir}.` : "",
    "",
    ...teksLaporan,
    "",
    `Sisa kuota ${MODEL} menurut catatan aplikasi: ${sisaSebelum} sebelum, ${sisaSesudah} sesudah${CATAT_KUOTA ? " (setiap permintaan dicatat)." : " (tidak berubah karena uji ini tidak menulis ke database)."}`,
    "",
  ].join("\n"),
);
console.log(`Kesimpulan: ${terbukti}. Hasil: ${FOLDER}/`);
console.log(teksLaporan.join("\n"));
process.exit(0);
