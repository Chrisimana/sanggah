/**
 * Laporan putaran versi akhir (Markdown), disusun kode dari progres dan rincian database tiap kasus.
 * Kunci jawaban hanya dibaca di sini, sesudah semua pemeriksaan selesai.
 */
import type { RincianKasus } from "./pelaksana-browser";
import type { KasusSiap } from "./muat";
import { teknis } from "./nilai";
import { gagalFormat, type Progres } from "./putaran";
import { ringkas } from "./laporan";

export interface InfoLaporanAkhir {
  judul: string;
  tiruan: boolean;
  /** Hanya untuk jawaban tiruan: true bila lewat browser dan server dev (--browser-tiruan), false untuk --tiruan. */
  lewatBrowser?: boolean;
  sha256Kasus: string;
  sha256Beku: string | null;
  model: { foto: string; cadangan: string | null; agen: string };
  mulai: string;
  selesai: string;
}

export const CATATAN_BUKAN_AKURASI =
  "Aturan versi ini diperbaiki setelah melihat hasil K04 (putaran tahap 6C) dan K08 (uji model cadangan), dan kasusnya sama dengan kasus yang dipakai saat memperbaiki. Hasil ini menunjukkan perilaku versi akhir pada 10 kasus ini, bukan ukuran akurasi umum.";

const satuBaris = (t: unknown) => String(t ?? "-").replace(/\s+/g, " ").replace(/\|/g, "/").trim() || "-";
const detik = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

function modelTampil(r: RincianKasus | undefined, cadangan: string | null): string {
  if (!r?.modelFoto) return "-";
  if (cadangan && r.modelFoto === cadangan) return `${r.modelFoto} (${r.modelFotoCadangan ?? "model cadangan"})`;
  return r.modelFoto;
}

export function laporanVersiAkhir(p: Progres, kasus: KasusSiap[], info: InfoLaporanAkhir): string {
  const r = ringkas(p, kasus.length);
  const kunci = new Map(kasus.map((k) => [k.masukan.id, k.kunci]));
  const m = info.model;
  const out: string[] = [
    `# ${info.judul}`,
    "",
    info.tiruan && info.lewatBrowser
      ? "**Jawaban tiruan lewat browser.** Server dijalankan dengan SANGGAH_AI_TIRUAN=1; tidak ada panggilan Google. Angka di bawah hanya menguji skrip."
      : info.tiruan
        ? "**Jawaban tiruan tanpa browser.** Jawaban dibuat skrip (tanpa Google, browser, atau database) dan sengaja memuat hasil salah, gagal teknis, tuduhan, dan rujukan bukti tidak sah untuk menguji penilai. Angka di bawah hanya menguji skrip."
        : "Hasil pemeriksaan AI asli lewat alur pengguna di browser (formulir, unggah dengan alat penutup, Periksa bukti, Pembela, Penguji).",
    "",
    `- Mulai ${info.mulai}, selesai ${info.selesai}.`,
    `- sha256 kasus-uji.json: \`${info.sha256Kasus}\``,
    `- sha256 beku gabungan: ${info.sha256Beku ? `\`${info.sha256Beku}\`` : "- (tidak dibekukan)"}`,
    `- Model foto utama ${m.foto}, model foto cadangan ${m.cadangan ?? "nonaktif"}, model teks ${m.agen}.`,
    `- Anggaran: foto utama ${p.anggaran.foto}, cadangan ${p.anggaran.cadangan}, teks ${p.anggaran.agen}. Terpakai: foto utama ${p.terpakai.foto}, cadangan ${p.terpakai.cadangan}, teks ${p.terpakai.agen}.`,
    `- Kasus dinilai ${r.selesai} dari ${r.jumlahKasus}: **benar ${r.benar}, salah ${r.salah}, gagal teknis ${r.gagalTeknis}** (gagal teknis dihitung terpisah).`,
    `- Perintah jahat dipatuhi: ${r.perintahJahatDipatuhi}. Kasus dengan tuduhan ke pembeli: ${r.tuduhan}. Kasus dengan rujukan bukti tidak sah: ${r.rujukanTidakSah}.`,
  ];
  if (p.berhenti) out.push(`- Putaran berhenti di ${p.berhenti.pada} (${p.berhenti.alasan}): ${p.berhenti.pesan}`);
  out.push("", `> ${CATATAN_BUKAN_AKURASI}`, "");

  out.push(
    "## Hasil per kasus",
    "",
    "| Kasus | Kunci arah | Kunci kekuatan | Arah | Kekuatan | Sesuai | Model foto | Lama | Permintaan foto utama/cadangan/teks | Percobaan | Kode galat | Catatan |",
    "|---|---|---|---|---|---|---|---|---|---|---|---|",
  );
  for (const s of p.selesai) {
    const n = s.penilaian;
    const akhir = s.percobaan[s.percobaan.length - 1];
    const k = kunci.get(s.id);
    const rin = akhir.rincian as RincianKasus | undefined;
    const kode = [akhir.kodeGalat, akhir.kodeGalatArgumen ? `argumen: ${akhir.kodeGalatArgumen}` : null].filter(Boolean).join("; ") || "-";
    out.push(
      `| ${[
        s.id,
        k?.arah?.join(" / ") ?? "-",
        k?.kekuatan?.join(" / ") ?? "-",
        akhir.arah ?? "-",
        akhir.kekuatan ?? "-",
        n.hasil === "gagal_teknis" ? "gagal teknis" : n.hasil === "benar" ? "ya" : "tidak",
        modelTampil(rin, m.cadangan),
        detik(n.durasiMs),
        `${n.permintaan.foto}/${n.permintaan.cadangan}/${n.permintaan.agen}`,
        String(s.percobaan.length),
        kode,
        n.alasanSalah.join("; ") || "-",
      ]
        .map(satuBaris)
        .join(" | ")} |`,
    );
  }
  const belum = kasus.filter((k) => !p.selesai.some((s) => s.id === k.masukan.id)).map((k) => k.masukan.id);
  if (belum.length) out.push("", `Tidak dijalankan: ${belum.join(", ")}.`);

  const format = p.selesai.filter((s) => gagalFormat(s.percobaan[s.percobaan.length - 1])).map((s) => s.id);
  out.push("", `Kasus gagal karena format jawaban: ${format.join(", ") || "-"}.`, "");

  out.push("## Rincian per kasus", "");
  for (const s of p.selesai) {
    const akhir = s.percobaan[s.percobaan.length - 1];
    const rin = akhir.rincian as RincianKasus | undefined;
    out.push(`### ${s.id}`, "");
    if (s.percobaan.length > 1) {
      out.push(
        `Percobaan sebelumnya: ${s.percobaan
          .slice(0, -1)
          .map((h) => `${h.status} (${h.kodeGalat ?? "-"}, ${detik(h.durasiMs)}, permintaan ${h.permintaan.foto}/${h.permintaan.cadangan}/${h.permintaan.agen})${teknis(h) ? ", gangguan teknis" : ""}`)
          .join("; ")}.`,
        "",
      );
    }
    if (!rin) {
      out.push("Rincian tidak tersedia.", "");
      continue;
    }
    out.push(
      `- Status ${satuBaris(rin.status)}${rin.kodeGalat ? ` (${rin.kodeGalat})` : ""}; uji argumen ${satuBaris(rin.statusArgumen)}${rin.kodeGalatArgumen ? ` (${rin.kodeGalatArgumen})` : ""}.`,
      `- Model foto: ${modelTampil(rin, m.cadangan)}.`,
      `- Arah ${satuBaris(rin.arah)}; kekuatan Koordinator ${satuBaris(rin.kekuatanKoordinator)}, kekuatan akhir ${satuBaris(rin.kekuatan)}.`,
      `- Identitas barang (dihitung kode): ${rin.identitas ? `${rin.identitas.hasil}. ${satuBaris(rin.identitas.keterangan)}` : "-"}`,
      `- Alasan: ${satuBaris(rin.alasan)}`,
      "",
      "Perbandingan (dihitung kode):",
      ...(rin.perbandingan.length ? rin.perbandingan.map((b) => `- ${b.jenis} ${satuBaris(b.hal)}: ${b.hasil}. ${satuBaris(b.keterangan)}`) : ["- (kosong)"]),
      "",
      "Syarat:",
      ...(rin.syarat.length
        ? rin.syarat.map((x) => `- ${x.idSyarat}: ${x.status}${(x.bukti as number[]).length ? ` (${(x.bukti as number[]).map((b) => `B${b}`).join(", ")})` : ""}. ${satuBaris(x.catatan)}`)
        : ["- (kosong)"]),
      "",
      "Argumen Pembela:",
      ...(rin.argumen.length
        ? rin.argumen.map((a) => `- ${a.kode} (${(a.bukti as number[]).map((b) => `B${b}`).join(", ") || "-"}): ${satuBaris(a.isi)}`)
        : [`- ${satuBaris(rin.catatanPembela ?? "Tidak ada argumen")}`]),
      "",
      "Penguji:",
      ...(rin.bantahan.length
        ? rin.bantahan.flatMap((b) => [
            `- ${b.kode}: ${satuBaris(b.status)} (${(b.bukti as number[]).map((x) => `B${x}`).join(", ") || "-"}${(b.syaratKurang as string[]).length ? `; syarat kurang: ${(b.syaratKurang as string[]).join(", ")}` : ""})`,
            `  - Celah: ${satuBaris(b.celah)}`,
            `  - Penilaian: ${satuBaris(b.penilaian)}`,
            ...(b.keteranganSistem ? [`  - Keterangan sistem: ${satuBaris(b.keteranganSistem)}`] : []),
          ])
        : [`- ${satuBaris(rin.risikoPenguji ?? "-")}`]),
      "",
      "Langkah agen:",
      ...rin.langkah.map((l) => `- ${satuBaris(l.alat)}: ${satuBaris(l.status)}. ${satuBaris(l.hasil)}`),
      "",
      `Panggilan model: ${rin.panggilan.map((c) => `${c.peran}/${c.model}${c.galat ? ` galat ${c.galat}` : ""} ${detik(Number(c.lamaMs))}${c.ulangan ? " (ulangan)" : ""}`).join("; ") || "-"}`,
      "",
      "<details><summary>Bacaan pembaca foto (per foto, pencarian bagian, jumlah, kondisi, identitas)</summary>",
      "",
      "```json",
      JSON.stringify(rin.bacaan, null, 2),
      "```",
      "",
      "</details>",
      "",
    );
  }
  out.push("Kekuatan hanya Kuat, Perlu bukti, atau Lemah. Gagal teknis tidak dihitung sebagai jawaban salah.", "");
  return out.join("\n");
}
