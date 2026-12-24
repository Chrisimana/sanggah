import { susunIsiBantahan } from "@/lib/isi-bantahan";
import type { KasusContoh } from "@/lib/types";
import { keDbKekuatan, keDbStatusSyarat } from "./peta";

/**
 * SQL untuk menambah hasil pemeriksaan simulasi kasus contoh dengan alur agen asli (tahap 6A).
 * Hanya INSERT, ditambah satu UPDATE kasus.klaim_seller yang masih kosong. Tidak ada DELETE, DROP, atau TRUNCATE,
 * dan baris keputusan, keputusan_argumen, serta log_aktivitas yang ada tidak disentuh. Hasil simulasi lama tetap
 * tersimpan; hasil baru menjadi yang terbaru karena dibuat lebih akhir.
 *
 * Aman dijalankan ulang: bila kasus sudah punya pemeriksaan simulasi dengan uji argumen selesai, tidak ada yang
 * ditambah. Teks hanya berasal dari src/data/kasus-contoh.ts dan di-escape sebagai literal SQL.
 */

const teks = (t: string) => `'${t.replace(/'/g, "''")}'`;
const larikTeks = (xs: string[]) => (xs.length ? `ARRAY[${xs.map(teks).join(", ")}]::text[]` : `'{}'::text[]`);
const nomor = (id: string) => Number(id.slice(1));

export type ModeWaktu =
  /** Waktu langkah dihitung dari now() saat SQL dijalankan (pembaruan database yang sudah berisi data). */
  | "sekarang"
  /** Waktu dari data contoh (seed database kosong). */
  | "data";

export function sqlHasilContoh(k: KasusContoh, mode: ModeWaktu): string {
  const awal = mode === "sekarang" ? "now()" : `${teks(k.mulai)}::timestamptz`;
  const pada = (detik: number) => `(${awal} + interval '${detik} seconds')`;
  const akhir = Math.max(...k.rencana.map((l) => l.detikSelesai));
  const detikKoordinator = k.rencana.find((l) => l.alat === "nilai_syarat")!.detikSelesai;
  const detikPembela = k.rencana.find((l) => l.alat === "susun_argumen")!.detikSelesai;
  const bukti = (ids: string[]) => `ARRAY[${ids.map(nomor).join(", ")}]::int[]`;

  const cte: string[] = [];
  cte.push(`k AS (
  SELECT id FROM kasus
  WHERE slug = ${teks(k.id)} AND contoh = true AND jenis_contoh = 'simulasi'
    AND NOT EXISTS (
      SELECT 1 FROM pemeriksaan x
      WHERE x.kasus_id = kasus.id AND x.sumber = 'simulasi' AND x.status_argumen = 'selesai'
    )
)`);
  cte.push(`klaim AS (
  UPDATE kasus SET klaim_seller = ${teks(k.klaimSeller)}
  WHERE id IN (SELECT id FROM k) AND klaim_seller IS NULL
  RETURNING id
)`);
  cte.push(`p AS (
  INSERT INTO pemeriksaan (kasus_id, sesi_id, sumber, status, kekuatan, kekuatan_koordinator, alasan, bukti_kurang,
    arah_temuan, status_argumen, catatan_pembela, risiko_penguji, dibuat_pada, dimulai_pada, diperbarui_pada, selesai_pada)
  SELECT id, NULL, 'simulasi', 'selesai', '${keDbKekuatan(k.kekuatan)}', '${keDbKekuatan(k.kekuatanKoordinator)}',
    ${teks(k.alasan)},
    ${larikTeks(k.buktiKurang)},
    '${k.arah}', 'selesai',
    ${teks(k.catatanPembela)},
    ${teks(k.risiko)},
    ${pada(0)}, ${pada(0)}, ${pada(akhir)}, ${pada(akhir)}
  FROM k
  RETURNING id
)`);
  cte.push(`langkah AS (
  INSERT INTO langkah_agen (pemeriksaan_id, urutan, judul, hasil, status, alat, dimulai_pada, waktu)
  SELECT p.id, v.urutan, v.judul, v.hasil, 'selesai', v.alat, ${awal} + v.mulai * interval '1 second', ${awal} + v.selesai * interval '1 second'
  FROM p, (VALUES
${k.rencana.map((l) => `    (${l.urutan}, ${teks(l.judul)}, ${teks(l.hasil)}, ${teks(l.alat)}, ${l.detikMulai}, ${l.detikSelesai})`).join(",\n")}
  ) AS v(urutan, judul, hasil, alat, mulai, selesai)
)`);

  k.syarat.forEach((s, i) => {
    cte.push(`syarat${i + 1} AS (
  INSERT INTO hasil_syarat (pemeriksaan_id, id_syarat, status, catatan)
  SELECT p.id, ${teks(s.idSyarat)}, '${keDbStatusSyarat(s.status)}', ${teks(s.catatan)} FROM p
  RETURNING id
)`);
    if (s.bukti.length) {
      cte.push(`syarat${i + 1}_bukti AS (
  INSERT INTO hasil_syarat_bukti (hasil_syarat_id, bukti_id)
  SELECT s.id, b.id FROM syarat${i + 1} s
  CROSS JOIN k
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = ANY (${bukti(s.bukti)})
)`);
    }
  });

  k.argumen.forEach((a, i) => {
    const penguji = a.pihak === "Penguji";
    const isi = penguji ? susunIsiBantahan({ celah: a.celah ?? null, penilaian: a.isi, keteranganSistem: a.keteranganSistem ?? null }) : a.isi;
    cte.push(`argumen${i + 1} AS (
  INSERT INTO argumen (pemeriksaan_id, kode, pihak, isi, urutan, status_uji, syarat_kurang)
  SELECT p.id, ${teks(a.id)}, '${penguji ? "penguji" : "pembela"}',
    ${teks(isi)},
    ${i + 1}, ${penguji && a.statusUji ? `'${a.statusUji}'` : "NULL"}, ${larikTeks(penguji ? (a.syaratKurang ?? []) : [])}
  FROM p
  RETURNING id
)`);
    if (a.bukti.length) {
      cte.push(`argumen${i + 1}_bukti AS (
  INSERT INTO argumen_bukti (argumen_id, bukti_id, urutan)
  SELECT a.id, b.id, x.urutan FROM argumen${i + 1} a
  CROSS JOIN k
  CROSS JOIN unnest(${bukti(a.bukti)}) WITH ORDINALITY AS x(nomor, urutan)
  JOIN bukti b ON b.kasus_id = k.id AND b.status = 'sah' AND b.nomor = x.nomor
)`);
    }
  });

  const pembela = k.argumen.filter((a) => a.pihak === "Pembela").length;
  // Teks log sama dengan agen asli. Baris log dengan sesi_id NULL ditampilkan sebagai simulasi di riwayat.
  const log = [
    [detikKoordinator, `Pemeriksaan foto dan syarat selesai. Kekuatan dari Koordinator: ${k.kekuatanKoordinator}.`],
    [detikPembela, pembela ? `Pembela menyusun ${pembela} argumen.` : "Pembela: tidak ada argumen yang didukung bukti."],
    [akhir, `Penguji menguji argumen. Kekuatan akhir: ${k.kekuatan}.`],
  ] as const;

  return `-- ${k.id}: ${k.judul} (simulasi, kekuatan akhir ${k.kekuatan})
WITH ${cte.join(",\n")}
INSERT INTO log_aktivitas (kasus_id, sesi_id, pemeriksaan_id, pelaku, aksi, dibuat_pada)
SELECT k.id, NULL, p.id, 'agen', v.aksi, ${awal} + v.detik * interval '1 second'
FROM k, p, (VALUES
${log.map(([d, t]) => `  (${d}, ${teks(t)})`).join(",\n")}
) AS v(detik, aksi);
`;
}

export function sqlSemuaContoh(daftar: KasusContoh[], mode: ModeWaktu): string {
  return daftar.map((k) => sqlHasilContoh(k, mode)).join("\n");
}
