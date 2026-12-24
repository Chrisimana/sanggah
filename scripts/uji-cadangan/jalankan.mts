/**
 * Uji pembacaan foto model cadangan gemini-3.6-flash dengan 10 kasus di uji-ai/kasus-uji-final/ (hanya pembaca foto).
 * Tidak membuat kasus dan tidak menulis hasil ke database. Skrip ini memanggil model langsung (tidak lewat aplikasi).
 * Kunci jawaban tidak pernah dikirim ke model. Isi .env.local tidak pernah dicetak.
 *
 * Tambahkan --uji-ulang untuk "uji ulang setelah perbaikan" (K08 lalu K03, maks 4 permintaan, berkas beku dan folder
 * hasil terpisah: lihat UJI_ULANG di inti.ts).
 *
 *   npx tsx scripts/uji-cadangan/jalankan.mts --bekukan
 *       Bekukan instruksi, skema, fokus, batas, dan syarat lulus ke uji-ai/2026-12-24_cadangan-3.6-flash_instruksi.md
 *       beserta sha256-nya. Tidak menimpa berkas yang sudah ada.
 *   npx tsx scripts/uji-cadangan/jalankan.mts --tiruan
 *       Jalankan seluruh alur dengan klien tiruan (tanpa Google, tanpa database). Laporan ke folder baru *_tiruan-*.
 *   node --conditions=react-server --import tsx scripts/uji-cadangan/jalankan.mts --asli --sha256 <hash beku>
 *       HANYA SEIZIN PEMILIK. Memakai kuota nyata gemini-3.6-flash (maks 14 permintaan, dicatat di
 *       pemakaian_model_harian seperti aplikasi), nol permintaan ke gemini-4-hydrogen. Berhenti bila sha256 beku,
 *       sha256 kasus-uji.json, atau sisa kuota tidak sesuai. Hasil ke folder baru, tidak pernah menimpa.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { config } from "dotenv";
import { buatKlienGemini } from "../../src/lib/agen/klien-model";
import {
  bahanBeku,
  hashBeku,
  hashInstruksi,
  jalankanUji,
  MAKS_PERMINTAAN,
  MODEL_DILARANG,
  MODEL_UJI,
  nilai,
  susunLaporan,
  TEKS_SYARAT_LULUS,
  UJI_ULANG,
  type Jatah,
  type Varian,
} from "./inti";
import { muatKasusCadangan, SHA_KASUS } from "./muat-kasus";
import { buatKlienTiruanCadangan } from "./tiruan";

config({ path: ".env.local", quiet: true });


const { values: a } = parseArgs({
  options: {
    bekukan: { type: "boolean", default: false },
    tiruan: { type: "boolean", default: false },
    asli: { type: "boolean", default: false },
    sha256: { type: "string" },
    keluar: { type: "string" },
    "uji-ulang": { type: "boolean", default: false },
  },
});
const varian: Varian = a["uji-ulang"] ? "ulang" : "penuh";
const BERKAS_BEKU = varian === "ulang" ? UJI_ULANG.berkasBeku : "uji-ai/2026-12-24_cadangan-3.6-flash_instruksi.md";
const FOLDER_HASIL = varian === "ulang" ? UJI_ULANG.folderHasil : "uji-ai/2026-12-24_cadangan-3.6-flash_hasil";
const MAKS = varian === "ulang" ? UJI_ULANG.maksPermintaan : MAKS_PERMINTAAN;
const mode = [a.bekukan && "bekukan", a.tiruan && "tiruan", a.asli && "asli"].filter(Boolean);
if (mode.length !== 1) {
  console.log("Pilih tepat satu: --bekukan, --tiruan, atau --asli --sha256 <hash>.");
  process.exit(2);
}

// ---------- Kasus (masukan dan kunci dipisah) ----------
const muat = muatKasusCadangan();
if (muat.galat.length) {
  console.log(`Berhenti: berkas kasus tidak sah atau sha256 berbeda (${muat.galat.join("; ")}).`);
  process.exit(1);
}
// Uji ulang: hanya kasus yang disepakati, dalam urutan yang disepakati.
const kasus = varian === "ulang" ? UJI_ULANG.kasus.map((kode) => muat.kasus.find((k) => k.kode === kode)!) : muat.kasus;
const kunci = muat.kunci;
const hBeku = hashBeku(varian);

if (a.bekukan) {
  if (existsSync(BERKAS_BEKU)) {
    console.log(`Berkas beku sudah ada, tidak ditimpa: ${BERKAS_BEKU}`);
    process.exit(1);
  }
  const b = bahanBeku(varian);
  const f = "```";
  writeFileSync(
    BERKAS_BEKU,
    [
      varian === "ulang"
        ? `# Instruksi beku ${UJI_ULANG.judul}: pembacaan foto ${MODEL_UJI}, ${UJI_ULANG.kasus.join(" lalu ")} (${new Date().toISOString()})`
        : `# Instruksi beku uji pembacaan foto model cadangan ${MODEL_UJI} (${new Date().toISOString()})`,
      "",
      "Dibekukan sebelum uji asli. Selama uji, instruksi, skema, fokus, batas, syarat lulus, dan kunci tidak diubah.",
      varian === "ulang"
        ? "\nAturan pembaca foto (identitas barang) dan aturan arah diperbaiki SETELAH melihat hasil K08 pada uji 10 kasus, jadi uji ini disimpan terpisah dan tidak mengubah hasil uji 10 kasus. Syarat lulus uji 10 kasus tidak dinilai ulang."
        : "",
      "",
      `- sha256 beku (instruksi, skema, fokus, tingkat pikir, batas, syarat lulus): **${hBeku}**`,
      `- sha256 instruksi pembaca foto: ${hashInstruksi()}`,
      `- sha256 kasus-uji.json: ${SHA_KASUS}`,
      varian === "ulang" ? `- Kasus: ${UJI_ULANG.kasus.join(" lalu ")}.` : "- Kasus: K01 sampai K10.",
      `- Model: ${MODEL_UJI}, maksimal ${MAKS} permintaan; ${MODEL_DILARANG.join(", ")}: 0 permintaan.`,
      "- Satu permintaan per kasus; hanya gangguan teknis (429, 5xx, jaringan, batas waktu) diulang, satu kali per kasus.",
      "- Arah dihitung kode (hitungArah) dari perbandingan dan identitas barang yang dihitung kode; kunci tidak dikirim ke model.",
      "",
      "## Syarat lulus (tidak boleh diubah setelah melihat hasil)",
      ...TEKS_SYARAT_LULUS.map((t) => `- ${t}`),
      "",
      "## Fokus",
      b.fokus.map((x) => `- ${x}`).join("\n"),
      "",
      "## Instruksi pembaca foto",
      `${f}text\n${b.instruksi}\n${f}`,
      "",
      "## Skema jawaban",
      `${f}json\n${JSON.stringify(b.skema, null, 2)}\n${f}`,
      "",
    ].join("\n"),
    { flag: "wx" },
  );
  console.log(`Dibekukan: ${BERKAS_BEKU}\nsha256 beku: ${hBeku}`);
  process.exit(0);
}

// ---------- Uji (tiruan atau asli) ----------
const asli = !!a.asli;
if (asli) {
  if (!existsSync(BERKAS_BEKU) || !readFileSync(BERKAS_BEKU, "utf8").includes(`**${hBeku}**`)) {
    console.log("Berhenti: instruksi belum dibekukan atau berbeda dari berkas beku. Jalankan --bekukan dulu (sebelum uji).");
    process.exit(1);
  }
  if (a.sha256 !== hBeku) {
    console.log("Berhenti: --sha256 wajib dan harus sama dengan sha256 beku.");
    process.exit(1);
  }
  if (!process.env.GEMINI_API_KEY) {
    console.log("Berhenti: GEMINI_API_KEY belum diisi di .env.local.");
    process.exit(1);
  }
}

const stempel = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15);
const folder = a.keluar ?? (asli ? FOLDER_HASIL : `uji-ai/2026-12-24_cadangan-3.6-flash_${varian === "ulang" ? "uji-ulang_" : ""}tiruan-${stempel}`);
if (existsSync(folder)) {
  console.log(`Berhenti: folder hasil sudah ada dan tidak ditimpa: ${folder}`);
  process.exit(1);
}

let jatah: Jatah;
let klien;
let saatKasus: ((kode: string) => void) | undefined;
let hydrogenSebelum: number | null = null;
let sisaHarianFn: ((m: string) => Promise<number>) | null = null;
if (asli) {
  const kuota = await import("../../src/lib/server/kuota-ai");
  sisaHarianFn = kuota.sisaHarian;
  const sisa = await kuota.sisaHarian(MODEL_UJI);
  if (sisa < kasus.length) {
    console.log(`Berhenti sebelum mulai: sisa kuota ${MODEL_UJI} hari ini ${sisa}, perlu minimal ${kasus.length}. ${kuota.pesanKuotaHabis()}`);
    process.exit(1);
  }
  hydrogenSebelum = await kuota.sisaHarian(MODEL_DILARANG[0]);
  jatah = {
    async ambil(model) {
      const mulai = Date.now();
      for (;;) {
        const tunggu = await kuota.ambilGiliranMenit(model);
        if (tunggu === 0) break;
        if (Date.now() - mulai > 120_000) return false;
        await new Promise((r) => setTimeout(r, tunggu));
      }
      return kuota.ambilJatahHarian(model);
    },
  };
  klien = buatKlienGemini(process.env.GEMINI_API_KEY!);
} else {
  const dipakai = { n: 0 };
  jatah = { ambil: async () => (dipakai.n++, true) };
  const t = buatKlienTiruanCadangan(kasus);
  klien = t;
  saatKasus = t.pilihKasus;
}

const mulai = new Date().toISOString();
mkdirSync(folder, { recursive: true });
const log: string[] = [];
const catat = (t: string) => {
  log.push(`${new Date().toISOString()} ${t}`);
  console.log(t);
};
catat(`Mode ${asli ? "ASLI" : "tiruan"}, model ${MODEL_UJI}, sha256 beku ${hBeku}.`);
const r = await jalankanUji({ kasus, klien, jatah, catat, saatKasus, maksPermintaan: MAKS, ...(asli ? {} : { tidur: async () => {} }) });
const p = nilai(r.hasil, kunci, r.permintaan);
const laporan = susunLaporan(p, { mode: asli ? "asli" : "tiruan", hashBeku: hBeku, hashKasus: SHA_KASUS, mulai, berhenti: r.berhenti, varian });
let catatanHydrogen = "";
if (asli && sisaHarianFn && hydrogenSebelum !== null) {
  const sesudah = await sisaHarianFn(MODEL_DILARANG[0]);
  catatanHydrogen = `\nSisa kuota ${MODEL_DILARANG[0]} sebelum ${hydrogenSebelum}, sesudah ${sesudah} (skrip ini tidak memanggilnya; perubahan berarti pemakaian lain di aplikasi).\n`;
}
writeFileSync(
  `${folder}/hasil.json`,
  JSON.stringify({ mode: asli ? "asli" : "tiruan", varian, mulai, hashBeku: hBeku, hashKasus: SHA_KASUS, berhenti: r.berhenti, penilaian: p }, null, 2),
  { flag: "wx" },
);
writeFileSync(`${folder}/laporan.md`, laporan + catatanHydrogen, { flag: "wx" });
writeFileSync(`${folder}/log.txt`, log.join("\n") + "\n", { flag: "wx" });
console.log(`\n${laporan}\n\nBerkas: ${folder}/laporan.md`);
process.exit(0);
