/**
 * Menjalankan ulang jawaban pembaca foto yang TERSIMPAN dari putaran versi akhir lewat aturan kode yang sekarang, tanpa
 * Google, tanpa database, dan tanpa mengubah salinan atau hasil lama. Hanya membaca uji-ai/2026-12-24_versi-akhir_hasil/
 * salinan/*.json dan menulis satu laporan baru (tidak menimpa berkas yang sudah ada).
 *
 *   npx tsx scripts/uji-kasus/ulang-aturan.mts
 *
 * Tiga arah per kasus:
 * - tersimpan: arah yang dihitung saat putaran (aturan versi akhir);
 * - aturan baru, jawaban apa adanya: jawaban tersimpan belum punya tanda disebut_klaim (isian itu baru), jadi aturan
 *   klaim tidak berlaku dan aturan lama dipakai. Arah yang berubah di sini berarti aturan lain ikut berubah;
 * - aturan baru, tanda klaim disimulasikan: tanda disebut_klaim yang pada versi baru diisi pembaca foto DISIMULASIKAN di
 *   skrip ini dengan aturan kata yang sederhana dan umum: bagian ditandai bila semua kata khas klaim (tanpa kata umum
 *   seperti "tidak", "ada", "paket", "retur") muncul di nama bagian. Ini perkiraan, bukan jawaban model.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { hitungArah, hitungKekuatan } from "../../src/lib/agen/arah";
import { validasiHasilFoto, type PengamatanFoto } from "../../src/lib/agen/periksa-foto";
import { dariDbStatusSyarat } from "../../src/db/peta";
import type { ArahTemuan, JenisFoto, KategoriRetur } from "../../src/lib/types";

const FOLDER = "uji-ai/2026-12-24_versi-akhir_hasil/salinan";
const KELUAR = "uji-ai/2026-12-24_aturan-klaim_ulang-jawaban-tersimpan.md";

const KATA_UMUM = new Set(["tidak", "ada", "di", "paket", "retur", "yang", "saya", "kirim", "dikirim", "bukan", "lengkap", "dengan", "kembali", "dan", "atau"]);
const kata = (t: string) => t.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean);

/** Simulasi tanda disebut_klaim: semua kata khas klaim ada di nama bagian. */
export function simulasiTanda(p: PengamatanFoto, klaim: string | null): PengamatanFoto {
  const khas = kata(klaim ?? "").filter((w) => !KATA_UMUM.has(w));
  return {
    ...p,
    bagian_awal: p.bagian_awal.map((b) => {
      const nama = new Set(kata(b.nama));
      return { ...b, disebut_klaim: khas.length > 0 && khas.every((w) => nama.has(w)) };
    }),
  };
}

interface Salinan {
  ringkas: { arah: ArahTemuan | null; status: string };
  mentah: {
    kasus: { aturan_id: KategoriRetur; jumlah: number; klaim_seller: string | null };
    bukti: { nomor: number; jenis: JenisFoto; status: string }[];
    pemeriksaan: { arah_temuan: ArahTemuan | null; pengamatan_foto: PengamatanFoto | null };
    syarat: { status: string }[];
  };
}

if (existsSync(KELUAR)) {
  console.log(`Berhenti: ${KELUAR} sudah ada dan tidak ditimpa.`);
  process.exit(1);
}

const berkas = readdirSync(FOLDER).filter((n) => n.endsWith(".json")).sort();
const perKasus = new Map<string, string>();
for (const n of berkas) perKasus.set(n.slice(0, 3), n); // berkas terakhir per kasus (percobaan terakhir)

const baris: string[] = [];
const berubah: string[] = [];
for (const [kode, n] of perKasus) {
  const s = JSON.parse(readFileSync(join(FOLDER, n), "utf8")) as Salinan;
  const { kasus: k, bukti, pemeriksaan: p, syarat } = s.mentah;
  if (!p.pengamatan_foto) {
    baris.push(`| ${kode} | ${n} | - | - | - | - | tidak ada jawaban pembaca foto yang tersimpan (pemeriksaan gagal sebelum foto terbaca) |`);
    continue;
  }
  const foto = bukti.filter((b) => b.status === "sah").map((b) => ({ nomor: b.nomor, jenis: b.jenis }));
  const opsi = { kategori: k.aturan_id, foto, jumlahPesanan: k.jumlah, klaimSeller: k.klaim_seller };
  const v1 = validasiHasilFoto({ teks: JSON.stringify(p.pengamatan_foto) }, opsi);
  const v2 = validasiHasilFoto({ teks: JSON.stringify(simulasiTanda(p.pengamatan_foto, k.klaim_seller)) }, opsi);
  if (!v1.ok || !v2.ok) {
    baris.push(`| ${kode} | ${n} | ${p.arah_temuan} | ditolak validator baru | - | - | ${JSON.stringify(v1.ok ? [] : v1.kode)} |`);
    berubah.push(kode);
    continue;
  }
  const a1 = hitungArah(k.aturan_id, v1.data.perbandingan, v1.data.identitas);
  const a2 = hitungArah(k.aturan_id, v2.data.perbandingan, v2.data.identitas);
  const statusSyarat = syarat.map((x) => dariDbStatusSyarat(x.status as Parameters<typeof dariDbStatusSyarat>[0]));
  const ditandai = v2.data.perbandingan.filter((x) => x.diklaim).map((x) => x.hal);
  if (a1 !== p.arah_temuan || a2 !== p.arah_temuan) berubah.push(kode);
  baris.push(
    `| ${kode} | ${n} | ${p.arah_temuan} | ${a1}${a1 !== p.arah_temuan ? " (berubah)" : ""} | ${a2}${a2 !== p.arah_temuan ? " (berubah)" : ""} | ${hitungKekuatan(a2, statusSyarat)} | ${ditandai.length ? `ditandai: ${ditandai.join(", ")}` : k.aturan_id === "tidak-lengkap" ? "tidak ada bagian yang cocok dengan klaim" : `kategori ${k.aturan_id}: tanda klaim tidak dipakai`} |`,
  );
}

const sha = (f: string) => createHash("sha256").update(readFileSync(f)).digest("hex");
const teks = [
  "# Jawaban tersimpan putaran versi akhir lewat aturan klaim yang baru (tanpa Google)",
  "",
  `Dibuat ${new Date().toISOString()} oleh scripts/uji-kasus/ulang-aturan.mts. Sumber: ${FOLDER}/ (tidak diubah).`,
  `sha256 arah.ts ${sha("src/lib/agen/arah.ts").slice(0, 12)}…, periksa-foto.ts ${sha("src/lib/agen/periksa-foto.ts").slice(0, 12)}…`,
  "",
  "Jawaban tersimpan belum punya isian disebut_klaim, karena isian itu baru. Kolom \"tanda disimulasikan\" memakai aturan kata",
  "sederhana di skrip ini (semua kata khas klaim ada di nama bagian), bukan jawaban model. Pada versi baru tanda itu diisi pembaca",
  "foto, dan daftar bagian juga berubah (ciri kecil yang menempel digabung ke bagian utama), jadi hasil asli bisa berbeda.",
  "Kekuatan di tabel adalah kekuatan Koordinator dari arah baru dan status syarat yang tersimpan (sebelum batas Penguji).",
  "",
  "| Kasus | Salinan | Arah tersimpan | Aturan baru, jawaban apa adanya | Aturan baru, tanda klaim disimulasikan | Kekuatan Koordinator | Catatan |",
  "|---|---|---|---|---|---|---|",
  ...baris,
  "",
  `Kasus dengan arah yang berubah: ${berubah.length ? berubah.join(", ") : "tidak ada"}.`,
  "",
].join("\n");
writeFileSync(KELUAR, teks);
console.log(teks);
