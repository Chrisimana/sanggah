/**
 * Menjalankan ulang jawaban pembaca foto yang TERSIMPAN lewat aturan kode yang sekarang, tanpa Google, tanpa database, dan
 * tanpa mengubah salinan atau hasil lama. Hanya membaca salinan JSON dari folder hasil yang sudah ada dan menulis satu
 * laporan baru (tidak menimpa berkas yang sudah ada).
 *
 *   npx tsx scripts/uji-kasus/ulang-aturan.mts [--keluar uji-ai/<nama>.md]
 *
 * Sumber: putaran versi akhir (10 kasus) dan uji ulang setelah perbaikan 7G (K04 dan K10).
 * Tiga arah per kasus:
 * - tersimpan: arah yang dihitung saat putaran;
 * - aturan sekarang, jawaban apa adanya: termasuk mode tanpa foto pembanding dan bagian tertinggal dari isi_packing. Jawaban
 *   tersimpan belum punya isi_packing (isian baru 7H), jadi aturan bagian tertinggal tidak berlaku pada jawaban itu;
 * - aturan sekarang, tanda klaim disimulasikan: hanya untuk jawaban tanpa isian disebut_klaim (putaran versi akhir).
 *   Tanda itu DISIMULASIKAN dengan aturan kata yang sederhana dan umum: bagian ditandai bila semua kata khas klaim (tanpa
 *   kata umum seperti "tidak", "ada", "paket", "retur") muncul di nama bagian. Ini perkiraan, bukan jawaban model. Jawaban
 *   yang sudah punya tanda (uji ulang 7G) dipakai apa adanya.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { hitungArah, hitungKekuatan } from "../../src/lib/agen/arah";
import { validasiHasilFoto, type PengamatanFoto } from "../../src/lib/agen/periksa-foto";
import { kalimatTanpaPembanding } from "../../src/lib/foto-dibaca";
import { dariDbStatusSyarat } from "../../src/db/peta";
import type { ArahTemuan, JenisFoto, KategoriRetur } from "../../src/lib/types";

const SUMBER = [
  { nama: "versi akhir", folder: "uji-ai/2026-12-24_versi-akhir_hasil/salinan" },
  { nama: "uji ulang 7G", folder: "uji-ai/2026-12-24_uji-ulang-setelah-perbaikan_hasil/salinan" },
];
const { values: arg } = parseArgs({ options: { keluar: { type: "string", default: "uji-ai/2026-12-24_tahap7h_ulang-jawaban-tersimpan.md" } } });
const KELUAR = arg.keluar!;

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

const baris: string[] = [];
const berubah: string[] = [];
for (const sumber of SUMBER) {
  const berkas = readdirSync(sumber.folder).filter((n) => n.endsWith(".json")).sort();
  const perKasus = new Map<string, string>();
  for (const n of berkas) perKasus.set(n.slice(0, 3), n); // berkas terakhir per kasus (percobaan terakhir)
  for (const [kode, n] of perKasus) {
    const s = JSON.parse(readFileSync(join(sumber.folder, n), "utf8")) as Salinan;
    const { kasus: k, bukti, pemeriksaan: p, syarat } = s.mentah;
    const label = `${kode} (${sumber.nama})`;
    if (!p.pengamatan_foto) {
      baris.push(`| ${label} | ${n} | - | - | - | - | tidak ada jawaban pembaca foto yang tersimpan (pemeriksaan gagal sebelum foto terbaca) |`);
      continue;
    }
    const foto = bukti.filter((b) => b.status === "sah").map((b) => ({ nomor: b.nomor, jenis: b.jenis }));
    const opsi = { kategori: k.aturan_id, foto, jumlahPesanan: k.jumlah, klaimSeller: k.klaim_seller };
    const punyaTanda = p.pengamatan_foto.bagian_awal.some((b) => b.disebut_klaim !== undefined);
    const tanpaPembanding = kalimatTanpaPembanding(k.aturan_id, foto.map((f) => f.jenis));
    const arahDari = (v: ReturnType<typeof validasiHasilFoto>): ArahTemuan | null =>
      !v.ok ? null : tanpaPembanding ? "belum_pasti" : hitungArah(k.aturan_id, v.data.perbandingan, v.data.identitas);
    const v1 = validasiHasilFoto({ teks: JSON.stringify(p.pengamatan_foto) }, opsi);
    const v2 = punyaTanda ? v1 : validasiHasilFoto({ teks: JSON.stringify(simulasiTanda(p.pengamatan_foto, k.klaim_seller)) }, opsi);
    if (!v1.ok || !v2.ok) {
      baris.push(`| ${label} | ${n} | ${p.arah_temuan} | ditolak validator sekarang | - | - | ${JSON.stringify(v1.ok ? [] : v1.kode)} |`);
      berubah.push(label);
      continue;
    }
    const a1 = arahDari(v1)!;
    const a2 = arahDari(v2)!;
    const statusSyarat = syarat.map((x) => dariDbStatusSyarat(x.status as Parameters<typeof dariDbStatusSyarat>[0]));
    const ditandai = v2.data.perbandingan.filter((x) => x.diklaim).map((x) => x.hal);
    const tertinggal = v1.data.perbandingan.filter((x) => x.ditambahSistem).map((x) => x.hal);
    if (a1 !== p.arah_temuan || a2 !== p.arah_temuan) berubah.push(label);
    const catatan = [
      punyaTanda ? "tanda klaim dari jawaban model (tidak disimulasikan)" : "",
      ditandai.length ? `ditandai: ${ditandai.join(", ")}` : k.aturan_id === "tidak-lengkap" ? "tidak ada bagian bertanda klaim" : `kategori ${k.aturan_id}: tanda klaim tidak dipakai`,
      tertinggal.length ? `bagian tertinggal: ${tertinggal.join(", ")}` : "tanpa isi_packing (jawaban lama)",
      tanpaPembanding ? "foto pembanding belum lengkap" : "",
      `bagian didaftar: ${p.pengamatan_foto.bagian_awal.map((b) => b.nama).join(", ") || "-"}`,
    ]
      .filter(Boolean)
      .join("; ");
    const tanda = (x: ArahTemuan) => `${x}${x !== p.arah_temuan ? " (berubah)" : ""}`;
    baris.push(`| ${label} | ${n} | ${p.arah_temuan} | ${tanda(a1)} | ${punyaTanda ? "sama dengan kolom sebelumnya" : tanda(a2)} | ${hitungKekuatan(a2, statusSyarat)} | ${catatan} |`);
  }
}

const sha = (f: string) => createHash("sha256").update(readFileSync(f)).digest("hex");
const teks = [
  "# Jawaban tersimpan lewat aturan sekarang (tanpa Google)",
  "",
  `Dibuat ${new Date().toISOString()} oleh scripts/uji-kasus/ulang-aturan.mts. Sumber: ${SUMBER.map((x) => `${x.folder}/`).join(" dan ")} (tidak diubah).`,
  `sha256 arah.ts ${sha("src/lib/agen/arah.ts").slice(0, 12)}…, periksa-foto.ts ${sha("src/lib/agen/periksa-foto.ts").slice(0, 12)}…, foto-dibaca.ts ${sha("src/lib/foto-dibaca.ts").slice(0, 12)}…`,
  "",
  "Aturan sekarang mencakup mode tanpa foto pembanding (arah belum pasti), bagian tertinggal dari isi_packing, dan arah dengan",
  "tanda klaim. Jawaban tersimpan belum punya isi_packing, jadi aturan bagian tertinggal tidak bisa diuji ulang dengan jawaban",
  "itu. Jawaban putaran versi akhir juga belum punya tanda disebut_klaim: kolom \"tanda disimulasikan\" memakai aturan kata",
  "sederhana di skrip ini (semua kata khas klaim ada di nama bagian), bukan jawaban model. Pada versi baru, daftar bagian dan",
  "tandanya diisi pembaca foto, jadi hasil asli bisa berbeda. Kekuatan di tabel adalah kekuatan Koordinator dari arah kolom",
  "terakhir dan status syarat yang tersimpan (sebelum batas Penguji).",
  "",
  "| Kasus | Salinan | Arah tersimpan | Aturan sekarang, jawaban apa adanya | Aturan sekarang, tanda klaim disimulasikan | Kekuatan Koordinator | Catatan |",
  "|---|---|---|---|---|---|---|",
  ...baris,
  "",
  `Kasus dengan arah yang berubah: ${berubah.length ? berubah.join(", ") : "tidak ada"}.`,
  "",
].join("\n");
writeFileSync(KELUAR, teks);
console.log(teks);
