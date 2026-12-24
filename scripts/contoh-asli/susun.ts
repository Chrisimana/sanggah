/**
 * Penyusun kasus contoh dengan hasil AI asli (tahap 8A). Fungsi murni, tanpa jaringan dan tanpa database:
 * - membaca salinan hasil uji (JSON baris database dan MHTML halaman Ruang sidang) yang sha256-nya dikunci;
 * - mengeluarkan foto yang benar-benar dikirim ke AI dari MHTML (dicocokkan dengan ukuran byte di baris bukti);
 * - menyusun baris database dengan ID tetap (diturunkan dari slug), lalu SQL data dan SQL mundur.
 *
 * Teks jawaban AI disalin apa adanya dari baris sumber. Yang diganti hanya judul dan nomor pesanan (data buatan, tanpa
 * kode kasus uji), kepemilikan (kasus contoh tanpa sesi), dan lokasi foto (berkas statis).
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

export const CATATAN_TIM_CADANGAN = "Saat hasil ini dibuat, model foto utama sengaja dibatasi, jadi model cadangan yang membaca foto.";

export interface SumberAsli {
  slug: string;
  judul: string;
  nomorPesanan: string;
  /** Awalan berkas salinan (tanpa .json/.mhtml). Hanya untuk skrip; tidak pernah tampil ke pengunjung. */
  salinan: string;
  shaJson: string;
  shaMhtml: string;
}

/** Urutan tampil: K01, K04, K08 (kode kasus uji hanya ada di nama berkas salinan). */
export const SUMBER_ASLI: readonly SumberAsli[] = [
  {
    slug: "tutup-botol-hilang",
    judul: "Tutup dan sedotan botol tidak kembali",
    nomorPesanan: "SIM-ASLI-01",
    salinan: "uji-ai/2026-12-24_uji-ulang-kedua-setelah-perbaikan_hasil/salinan/K01_selesai_p3",
    shaJson: "d53821617430584da5d87182ebf2e1375c7a3117c79d274a7e1dca9d36537353",
    shaMhtml: "71eeea0c1efc077433e697d298470dffb3421e80f3b7b3ab293867b479d57afd",
  },
  {
    slug: "tutup-botol-terlepas",
    judul: "Tutup botol terlepas, tetapi ada",
    nomorPesanan: "SIM-ASLI-02",
    salinan: "uji-ai/2026-12-24_uji-ulang-kedua-setelah-perbaikan_hasil/salinan/K04_selesai_p2",
    shaJson: "5b3917a67601fd29accfb1f299d632a77d8658083f18b61bd01cdd1ce3a16175",
    shaMhtml: "a075db7277e5b79d54cad75fa0b29987697a9173c7baeb30b7c5f0528af6abb8",
  },
  {
    slug: "botol-berbeda",
    judul: "Botol yang kembali bukan yang dikirim",
    nomorPesanan: "SIM-ASLI-03",
    salinan: "uji-ai/2026-12-24_k08-contoh-asli_hasil/salinan/K08_selesai_p1",
    shaJson: "09f5c619f41d66e638826c52c7781bfbaddcec4bd78b949ff604149f23a69974",
    shaMhtml: "37a90766d2fc31752dffd2946e10abf054d69a7e5953cd59a7e35dcb5e925fc0",
  },
];

export const sha256 = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");

/** UUID tetap dari slug dan nama baris (bentuk versi 4 agar lolos pola UUID aplikasi). */
export function uuidTetap(...bagian: (string | number)[]): string {
  const h = sha256(`sanggah-contoh-asli:${bagian.join(":")}`);
  const v = (parseInt(h[16], 16) & 0x3) | 0x8;
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${v.toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

// ---------- Nilai SQL ----------

export type Nilai =
  | { j: "teks"; v: string | null }
  | { j: "angka"; v: number | null }
  | { j: "bool"; v: boolean }
  | { j: "waktu"; v: string | null }
  | { j: "json"; v: unknown }
  | { j: "larik_teks"; v: string[] }
  | { j: "uuid"; v: string | null };
const T = (v: unknown): Nilai => ({ j: "teks", v: v === null || v === undefined ? null : String(v) });
const A = (v: unknown): Nilai => ({ j: "angka", v: v === null || v === undefined ? null : Number(v) });
const W = (v: unknown): Nilai => ({ j: "waktu", v: v === null || v === undefined ? null : String(v) });
const U = (v: string | null): Nilai => ({ j: "uuid", v });

export function literal(n: Nilai): string {
  const q = (s: string) => `'${s.replace(/'/g, "''")}'`;
  if (n.v === null || n.v === undefined) return "NULL";
  switch (n.j) {
    case "teks":
      return q(n.v);
    case "angka":
      if (!Number.isInteger(n.v)) throw new Error(`Angka bukan bilangan bulat: ${n.v}`);
      return String(n.v);
    case "bool":
      return n.v ? "true" : "false";
    case "waktu":
      return `${q(new Date(n.v).toISOString())}::timestamptz`;
    case "json":
      return `${q(JSON.stringify(n.v))}::jsonb`;
    case "larik_teks":
      return n.v.length ? `ARRAY[${n.v.map(q).join(", ")}]::text[]` : `'{}'::text[]`;
    case "uuid":
      return `${q(n.v)}::uuid`;
  }
}

export interface Baris {
  tabel: string;
  /** Kolom kunci untuk pemeriksa (biasanya id). */
  kunci: string[];
  kolom: Record<string, Nilai>;
}

// ---------- Salinan sumber ----------

type Rek = Record<string, unknown>;
export interface Salinan {
  ringkas: Rek;
  mentah: { kasus: Rek; bukti: Rek[]; chat: Rek[]; pemeriksaan: Rek; langkah: Rek[]; syarat: Rek[]; temuan: Rek[]; perbandingan: Rek[]; argumen: Rek[]; panggilan: Rek[] };
}

export interface FotoAsli {
  nomor: number;
  jenis: string;
  berkas: string;
  sha256: string;
  ukuran: number;
  tipe: "image/webp";
}

/** Foto WebP di MHTML, dicocokkan ke baris bukti lewat ukuran byte. Gagal bila tidak tepat satu yang cocok. */
export function fotoDariMhtml(mhtml: Buffer, bukti: Rek[], slug: string): { foto: FotoAsli; isi: Buffer }[] {
  const teks = mhtml.toString("latin1");
  const batas = teks.match(/boundary="([^"]+)"/)?.[1];
  if (!batas) throw new Error(`${slug}: MHTML tanpa boundary.`);
  const gambar: Buffer[] = [];
  for (const bagian of teks.split(`--${batas}`)) {
    const i = bagian.indexOf("\r\n\r\n");
    if (i < 0) continue;
    const kepala = bagian.slice(0, i);
    if (!/^Content-Type: image\/webp/im.test(kepala)) continue;
    if (!/^Content-Transfer-Encoding: base64/im.test(kepala)) throw new Error(`${slug}: gambar MHTML bukan base64.`);
    gambar.push(Buffer.from(bagian.slice(i + 4).replace(/\s+/g, ""), "base64"));
  }
  return bukti
    .filter((b) => b.status === "sah")
    .map((b) => {
      const cocok = [...new Map(gambar.filter((g) => g.length === b.ukuran_byte).map((g) => [sha256(g), g])).values()];
      if (cocok.length !== 1) throw new Error(`${slug}: B${b.nomor} cocok dengan ${cocok.length} gambar MHTML.`);
      if (b.tipe_konten !== "image/webp") throw new Error(`${slug}: B${b.nomor} bukan WebP.`);
      const isi = cocok[0];
      if (isi.subarray(0, 4).toString("latin1") !== "RIFF" || isi.subarray(8, 12).toString("latin1") !== "WEBP") {
        throw new Error(`${slug}: B${b.nomor} bukan berkas WebP.`);
      }
      return {
        foto: { nomor: Number(b.nomor), jenis: String(b.jenis), berkas: `/kasus-asli/${slug}-b${b.nomor}.webp`, sha256: sha256(isi), ukuran: isi.length, tipe: "image/webp" as const },
        isi,
      };
    });
}

export function bacaSalinan(s: SumberAsli, akar = "."): { salinan: Salinan; mhtml: Buffer } {
  const json = readFileSync(`${akar}/${s.salinan}.json`);
  const mhtml = readFileSync(`${akar}/${s.salinan}.mhtml`);
  if (sha256(json) !== s.shaJson) throw new Error(`${s.slug}: sha256 salinan JSON berbeda.`);
  if (sha256(mhtml) !== s.shaMhtml) throw new Error(`${s.slug}: sha256 salinan MHTML berbeda.`);
  return { salinan: JSON.parse(json.toString("utf8")) as Salinan, mhtml };
}

// ---------- Baris database ----------

export interface KasusAsliTersusun {
  sumber: SumberAsli;
  foto: { foto: FotoAsli; isi: Buffer }[];
  baris: Baris[];
  /** Waktu pemeriksaan asli selesai (acuan sisa waktu banding). */
  acuan: string;
  batasBanding: string;
}

export function susunKasusAsli(s: SumberAsli, salinan: Salinan, mhtml: Buffer): KasusAsliTersusun {
  const m = salinan.mentah;
  const p = m.pemeriksaan;
  if (p.status !== "selesai" || p.status_argumen !== "selesai" || p.sumber !== "ai") throw new Error(`${s.slug}: pemeriksaan sumber belum selesai.`);
  if (p.lanjutan_dari !== null) throw new Error(`${s.slug}: pemeriksaan sumber adalah lanjutan.`);
  const foto = fotoDariMhtml(mhtml, m.bukti, s.slug);
  const id = (tabel: string, i: string | number = 0) => uuidTetap(s.slug, tabel, i);
  const kasusId = id("kasus");
  const pemId = id("pemeriksaan");
  const buktiSah = m.bukti.filter((b) => b.status === "sah");
  const idBukti = new Map<string, string>(buktiSah.map((b) => [String(b.id), id("bukti", Number(b.nomor))]));
  const idDariNomor = new Map<number, string>(buktiSah.map((b) => [Number(b.nomor), id("bukti", Number(b.nomor))]));
  const petaBukti = (lama: unknown): string | null => {
    if (lama === null || lama === undefined) return null;
    const baru = idBukti.get(String(lama));
    if (!baru) throw new Error(`${s.slug}: rujukan bukti ${String(lama)} tidak dikenal.`);
    return baru;
  };
  const k = m.kasus;
  const baris: Baris[] = [];
  baris.push({
    tabel: "kasus",
    kunci: ["id"],
    kolom: {
      id: U(kasusId),
      slug: T(s.slug),
      sesi_id: U(null),
      contoh: { j: "bool", v: true },
      jenis_contoh: T("asli"),
      aturan_id: T(k.aturan_id),
      aturan_versi: T(k.aturan_versi),
      nomor_pesanan: T(s.nomorPesanan),
      judul: T(s.judul),
      produk: T(k.produk),
      varian: T(k.varian),
      jumlah: A(k.jumlah),
      harga: A(k.harga),
      alasan_pembeli: T(k.alasan_pembeli),
      tuntutan: T(k.tuntutan),
      klaim_seller: T(k.klaim_seller),
      nomor_bukti_terakhir: A(k.nomor_bukti_terakhir),
      dikirim_pada: W(k.dikirim_pada),
      retur_diajukan_pada: W(k.retur_diajukan_pada),
      paket_retur_diterima_pada: W(k.paket_retur_diterima_pada),
      batas_banding: W(k.batas_banding),
      konfirmasi_simulasi_pada: W(null),
      pernyataan_data_pada: W(null),
      kedaluwarsa_pada: W(null),
      disalin_dari: U(null),
      dibuat_pada: W(k.dibuat_pada),
    },
  });
  for (const c of m.chat) {
    baris.push({
      tabel: "pesan_chat",
      kunci: ["id"],
      kolom: { id: U(id("chat", Number(c.urutan))), kasus_id: U(kasusId), urutan: A(c.urutan), dari: T(c.dari), isi: T(c.isi), dikirim_pada: W(c.dikirim_pada) },
    });
  }
  for (const b of buktiSah) {
    const f = foto.find((x) => x.foto.nomor === Number(b.nomor))!;
    baris.push({
      tabel: "bukti",
      kunci: ["id"],
      kolom: {
        id: U(idBukti.get(String(b.id))!),
        kasus_id: U(kasusId),
        nomor: A(b.nomor),
        jenis: T(b.jenis),
        status: T("sah"),
        kunci_sementara: T(null),
        kunci_objek: T(null),
        ilustrasi: T(null),
        berkas_statis: T(f.foto.berkas),
        teks_resi: T(b.teks_resi),
        tipe_konten: T(b.tipe_konten),
        ukuran_byte: A(b.ukuran_byte),
        judul: T(b.judul),
        keterangan: T(b.keterangan),
        peran: T(b.peran),
        kualitas: T(b.kualitas),
        sumber: T(b.sumber),
        alasan_tolak: T(null),
        dibuat_pada: W(b.dibuat_pada),
        disahkan_pada: W(b.disahkan_pada),
      },
    });
  }
  baris.push({
    tabel: "pemeriksaan",
    kunci: ["id"],
    kolom: {
      id: U(pemId),
      kasus_id: U(kasusId),
      sesi_id: U(null),
      sumber: T("ai"),
      model: T(p.model),
      model_foto: T(p.model_foto),
      status: T(p.status),
      kekuatan: T(p.kekuatan),
      alasan: T(p.alasan),
      bukti_kurang: { j: "larik_teks", v: (p.bukti_kurang as string[]) ?? [] },
      kode_galat: T(p.kode_galat),
      arah_temuan: T(p.arah_temuan),
      pengamatan_foto: { j: "json", v: p.pengamatan_foto },
      persetujuan_ai_pada: W(p.persetujuan_ai_pada),
      jumlah_panggilan: A(p.jumlah_panggilan),
      revisi_rencana: A(p.revisi_rencana),
      kekuatan_koordinator: T(p.kekuatan_koordinator),
      status_argumen: T(p.status_argumen),
      kode_galat_argumen: T(p.kode_galat_argumen),
      catatan_pembela: T(p.catatan_pembela),
      risiko_penguji: T(p.risiko_penguji),
      jumlah_ulangan: A(p.jumlah_ulangan),
      lanjutan: A(p.lanjutan),
      lanjutan_dari: U(null),
      hasil_contoh_asli: { j: "bool", v: true },
      dibuat_pada: W(p.dibuat_pada),
      dimulai_pada: W(p.dimulai_pada),
      diperbarui_pada: W(p.diperbarui_pada),
      selesai_pada: W(p.selesai_pada),
    },
  });
  for (const l of m.langkah) {
    baris.push({
      tabel: "langkah_agen",
      kunci: ["id"],
      kolom: { id: U(id("langkah", Number(l.urutan))), pemeriksaan_id: U(pemId), urutan: A(l.urutan), judul: T(l.judul), hasil: T(l.hasil), status: T(l.status), alat: T(l.alat), dimulai_pada: W(l.dimulai_pada), waktu: W(l.waktu) },
    });
  }
  for (const [i, sy] of m.syarat.entries()) {
    const sid = id("syarat", String(sy.id_syarat));
    baris.push({ tabel: "hasil_syarat", kunci: ["id"], kolom: { id: U(sid), pemeriksaan_id: U(pemId), id_syarat: T(sy.id_syarat), status: T(sy.status), catatan: T(sy.catatan) } });
    for (const n of (sy.bukti_nomor as number[]) ?? []) {
      const b = idDariNomor.get(n);
      if (!b) throw new Error(`${s.slug}: syarat ${i + 1} merujuk B${n} yang tidak ada.`);
      baris.push({ tabel: "hasil_syarat_bukti", kunci: ["hasil_syarat_id", "bukti_id"], kolom: { hasil_syarat_id: U(sid), bukti_id: U(b) } });
    }
  }
  for (const t of m.temuan) {
    baris.push({
      tabel: "temuan_foto",
      kunci: ["id"],
      kolom: { id: U(id("temuan", Number(t.bukti_nomor))), pemeriksaan_id: U(pemId), bukti_id: U(petaBukti(t.bukti_id)), kualitas: T(t.kualitas), terlihat: T(t.terlihat), tidak_pasti: T(t.tidak_pasti) },
    });
  }
  for (const c of m.perbandingan) {
    baris.push({
      tabel: "perbandingan_foto",
      kunci: ["id"],
      kolom: {
        id: U(id("banding", Number(c.urutan))),
        pemeriksaan_id: U(pemId),
        urutan: A(c.urutan),
        jenis: T(c.jenis),
        hal: T(c.hal),
        hasil: T(c.hasil),
        bukti_awal_id: U(petaBukti(c.bukti_awal_id)),
        bukti_retur_id: U(petaBukti(c.bukti_retur_id)),
        keterangan: T(c.keterangan),
      },
    });
  }
  for (const a of m.argumen) {
    const aid = id("argumen", `${a.pihak}-${a.kode}`);
    baris.push({
      tabel: "argumen",
      kunci: ["id"],
      kolom: {
        id: U(aid),
        pemeriksaan_id: U(pemId),
        kode: T(a.kode),
        pihak: T(a.pihak),
        isi: T(a.isi),
        urutan: A(a.urutan),
        status_uji: T(a.status_uji),
        syarat_kurang: { j: "larik_teks", v: (a.syarat_kurang as string[]) ?? [] },
      },
    });
    for (const [u, n] of ((a.bukti_nomor as number[]) ?? []).entries()) {
      const b = idDariNomor.get(n);
      if (!b) throw new Error(`${s.slug}: argumen ${String(a.kode)} merujuk B${n} yang tidak ada.`);
      baris.push({ tabel: "argumen_bukti", kunci: ["argumen_id", "bukti_id"], kolom: { argumen_id: U(aid), bukti_id: U(b), urutan: A(u + 1) } });
    }
  }
  for (const c of m.panggilan) {
    baris.push({
      tabel: "panggilan_model",
      kunci: ["pemeriksaan_id", "urutan"],
      kolom: {
        pemeriksaan_id: U(pemId),
        urutan: A(c.urutan),
        peran: T(c.peran),
        model: T(c.model),
        model_dipakai: T(c.model_dipakai),
        galat: T(c.galat),
        lama_ms: A(c.lama_ms),
        token_masuk: A(c.token_masuk),
        token_keluar: A(c.token_keluar),
        token_pikir: A(c.token_pikir),
        dibuat_pada: W(c.dibuat_pada),
      },
    });
  }
  return { sumber: s, foto, baris, acuan: new Date(String(p.selesai_pada)).toISOString(), batasBanding: new Date(String(k.batas_banding)).toISOString() };
}

// ---------- SQL ----------

export const TABEL_URUT = ["kasus", "pesan_chat", "bukti", "pemeriksaan", "langkah_agen", "hasil_syarat", "hasil_syarat_bukti", "temuan_foto", "perbandingan_foto", "argumen", "argumen_bukti", "panggilan_model"];

/** INSERT untuk semua kasus (tanpa BEGIN/COMMIT), diawali penjaga yang menolak bila salah satu slug sudah ada. */
export function sqlIsi(kasus: KasusAsliTersusun[]): string {
  const slug = kasus.map((k) => literal(T(k.sumber.slug))).join(", ");
  const bagian = [
    `DO $$ BEGIN\n  IF EXISTS (SELECT 1 FROM kasus WHERE slug IN (${slug})) THEN\n    RAISE EXCEPTION 'Kasus contoh asli sudah ada; tidak ada yang ditambah.';\n  END IF;\nEND $$;`,
  ];
  for (const k of kasus) {
    bagian.push(`-- ${k.sumber.slug}: ${k.sumber.judul}`);
    for (const tabel of TABEL_URUT) {
      const daftar = k.baris.filter((b) => b.tabel === tabel);
      if (!daftar.length) continue;
      const kolom = Object.keys(daftar[0].kolom);
      bagian.push(
        `INSERT INTO ${tabel} (${kolom.join(", ")}) VALUES\n${daftar.map((b) => `  (${kolom.map((c) => literal(b.kolom[c])).join(", ")})`).join(",\n")};`,
      );
    }
  }
  return bagian.join("\n\n") + "\n";
}

export function sqlMundur(kasus: KasusAsliTersusun[]): string {
  const slug = kasus.map((k) => literal(T(k.sumber.slug))).join(", ");
  return `DELETE FROM kasus WHERE contoh AND jenis_contoh = 'asli' AND slug IN (${slug});\n`;
}

export const KEPALA_SQL_ISI = `-- Tahap 8B: tiga kasus contoh dengan foto dan hasil AI asli. Disusun scripts/db-contoh-asli.mts; jangan diubah tangan.
-- JANGAN dijalankan sebelum kode tahap 8A online. Hanya INSERT di satu transaksi; menolak (tanpa mengubah apa pun)
-- bila salah satu slug sudah ada. Teks jawaban AI disalin apa adanya dari salinan hasil uji.
`;
export const KEPALA_SQL_MUNDUR = `-- Tahap 8B, mundur: menghapus tiga kasus contoh asli beserta turunannya (ON DELETE CASCADE), termasuk keputusan
-- pengunjung atas kasus itu. Salinan milik pengunjung tetap ada (disalin_dari menjadi NULL). Foto statis tidak tersentuh.
`;
