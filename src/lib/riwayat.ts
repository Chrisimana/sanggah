import { nomorLangkahTampil, nomorPercobaan } from "./langkah-ulang";
import type { CatatanRiwayat, PelakuRiwayat } from "./types";

/**
 * Penyusun catatan riwayat untuk TAMPILAN. Data di database tidak diubah dan tidak dihapus.
 *
 * Agen menulis log ringkas (log_aktivitas) untuk tahap yang juga tersimpan sebagai langkah agen (langkah_agen).
 * Tanpa penggabungan, tahap itu tampil dua kali. Di sini log agen yang punya pasangan langkah pada pemeriksaan yang
 * sama digabung ke catatan langkah itu; kalimat log hanya ditambahkan bila memuat hal yang belum ada di teks langkah.
 * Pemeriksaan di `sembunyikan` (hasil simulasi lama pada kasus contoh) tidak ditampilkan sama sekali.
 */
export interface BarisLog {
  id: number | string;
  waktu: Date;
  pelaku: "agen" | "seller" | "sistem";
  sesiId: string | null;
  pemeriksaanId: string | null;
  aksi: string;
}

export interface BarisLangkah {
  id: string;
  pemeriksaanId: string;
  sumber: "ai" | "simulasi";
  alat: string | null;
  urutan: number;
  judul: string;
  status: string;
  hasil: string | null;
  mulai: Date | null;
  selesai: Date | null;
}

const LABEL_LANGKAH: Record<string, string> = {
  selesai: "selesai",
  gagal: "gagal",
  berjalan: "sedang berjalan",
  menunggu_seller: "menunggu seller",
  menunggu: "belum dijalankan",
};

/** Log agen yang mengulang langkah tertentu, dikenali dari awal kalimatnya (teks ditulis kode, bukan model). */
export function alatUntukLog(aksi: string): string | null {
  if (aksi.startsWith("Pemeriksaan foto dan syarat selesai")) return "nilai_syarat";
  if (aksi.startsWith("Pembela")) return "susun_argumen";
  if (aksi.startsWith("Penguji")) return "uji_argumen";
  return null;
}

const PELAKU: Record<BarisLog["pelaku"], PelakuRiwayat> = { agen: "AI", seller: "Seller", sistem: "Sistem" };

/** Kalimat log yang belum termuat di teks langkah, misalnya "Kekuatan dari Koordinator: Kuat." */
function sisaKalimat(log: string, teksLangkah: string): string {
  // "Kekuatan akhir dihitung sistem: Kuat" dan "Kekuatan akhir: Kuat" berarti sama; begitu juga "dari Koordinator".
  const samakan = (s: string) => s.toLowerCase().replace(/ (dihitung sistem|dari koordinator)/g, "");
  const langkah = samakan(teksLangkah);
  return log
    .split(/(?<=\.)\s+/)
    .map((k) => k.trim())
    .filter((k) => k && !langkah.includes(samakan(k.replace(/\.$/, ""))))
    .filter((k) => !/^(Pemeriksaan foto dan syarat selesai|Pembela menyusun \d+ argumen|Penguji menguji argumen)\.?$/.test(k))
    .join(" ");
}

export function susunCatatanRiwayat(
  log: BarisLog[],
  langkah: BarisLangkah[],
  sembunyikan: ReadonlySet<string> = new Set(),
): CatatanRiwayat[] {
  const langkahTampil = langkah.filter((l) => !sembunyikan.has(l.pemeriksaanId) && (l.selesai ?? l.mulai));
  const kunci = (pemeriksaanId: string, alat: string) => `${pemeriksaanId}:${alat}`;
  // Satu alat bisa punya beberapa percobaan: log dipasangkan ke percobaan terakhir yang sudah mulai saat log ditulis.
  const pasangan = new Map<string, BarisLangkah[]>();
  for (const l of [...langkahTampil].sort((a, b) => a.urutan - b.urutan)) {
    if (!l.alat) continue;
    const k = kunci(l.pemeriksaanId, l.alat);
    pasangan.set(k, [...(pasangan.get(k) ?? []), l]);
  }
  const pasanganUntuk = (k: string, waktu: Date): BarisLangkah | undefined => {
    const daftar = pasangan.get(k);
    if (!daftar) return undefined;
    const sudahMulai = daftar.filter((l) => (l.mulai ?? l.selesai)!.getTime() <= waktu.getTime());
    return sudahMulai[sudahMulai.length - 1] ?? daftar[0];
  };
  const tambahan = new Map<string, string[]>();

  const catatan: CatatanRiwayat[] = [];
  for (const b of log) {
    if (b.pemeriksaanId && sembunyikan.has(b.pemeriksaanId)) continue;
    const alat = b.pelaku === "agen" && b.pemeriksaanId ? alatUntukLog(b.aksi) : null;
    const l = alat ? pasanganUntuk(kunci(b.pemeriksaanId!, alat), b.waktu) : undefined;
    if (l) {
      const daftar = tambahan.get(l.id) ?? [];
      daftar.push(b.aksi);
      tambahan.set(l.id, daftar);
      continue;
    }
    catatan.push({
      id: `log-${b.id}`,
      waktu: b.waktu.toISOString(),
      pelaku: PELAKU[b.pelaku],
      simulasi: b.sesiId === null,
      aksi: b.aksi,
    });
  }

  // Langkah yang dijalankan lebih dari sekali: setiap percobaan tetap satu catatan, diberi nomor percobaan.
  const percobaan = nomorPercobaan(langkahTampil);
  // Nomor langkah sama dengan Ruang sidang (dihitung dari semua baris, termasuk yang belum dijalankan).
  const nomor = nomorLangkahTampil(langkah);
  for (const l of langkahTampil) {
    const waktu = (l.selesai ?? l.mulai)!;
    const ke = percobaan.get(l.id);
    let aksi = `Langkah ${nomor.get(l.id) ?? l.urutan}, ${l.judul}${ke ? ` (percobaan ke-${ke})` : ""}: ${LABEL_LANGKAH[l.status] ?? l.status}.${l.hasil ? ` ${l.hasil}` : ""}`;
    for (const t of tambahan.get(l.id) ?? []) {
      const sisa = sisaKalimat(t, aksi);
      if (sisa) aksi += ` ${sisa}`;
    }
    catatan.push({
      id: `langkah-${l.id}`,
      waktu: waktu.toISOString(),
      pelaku: "AI",
      simulasi: l.sumber === "simulasi",
      aksi,
    });
  }
  return catatan;
}
