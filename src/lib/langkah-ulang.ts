import type { LangkahAgen } from "./types";

/**
 * Penggabung langkah agen yang dijalankan lebih dari sekali, hanya untuk TAMPILAN Ruang sidang. Data di database tidak
 * diubah. Contoh: Penguji gagal karena layanan sibuk, lalu berhasil lewat Lanjutkan uji argumen. Database menyimpan
 * dua baris langkah; Ruang sidang menampilkan satu langkah dengan keterangan percobaan. Riwayat tetap mencatat setiap
 * percobaan (lihat nomorPercobaan).
 *
 * Kunci penggabungan adalah nama alat. Langkah tanpa alat (kasus contoh) dan susun_rencana ("Merevisi rencana" juga
 * memakai alat itu, tetapi isinya berbeda) tidak digabung.
 */

export interface LangkahDenganPercobaan extends LangkahAgen {
  /** Jumlah percobaan yang benar-benar dijalankan (lebih dari 1 = langkah diulang). */
  percobaan?: number;
  /** Misalnya "Selesai pada percobaan ke-2. Percobaan pertama gagal karena layanan sibuk." */
  keteranganPercobaan?: string;
}

const TIDAK_DIGABUNG = new Set(["susun_rencana"]);

/** Alasan kegagalan dari teks hasil langkah (teks ditulis kode, bukan model). NULL bila tidak dikenali. */
export function alasanGagal(hasil: string | null): string | null {
  const t = hasil ?? "";
  if (/sibuk/i.test(t)) return "layanan sibuk";
  if (/kuota/i.test(t)) return "kuota harian layanan AI habis";
  if (/tidak lolos pemeriksaan/i.test(t)) return "jawabannya tidak lolos pemeriksaan";
  if (/waktu tidak cukup|batas waktu|waktu pekerjaan habis/i.test(t)) return "waktu tidak cukup";
  if (/jatah permintaan/i.test(t)) return "jatah permintaan habis";
  if (/belum bisa dijalankan|belum bisa dibaca|galat layanan/i.test(t)) return "galat layanan AI";
  return null;
}

function kalimatGagal(urutan: number, hasil: string | null, juga: boolean): string {
  const nama = urutan === 1 ? "Percobaan pertama" : `Percobaan ke-${urutan}`;
  const alasan = alasanGagal(hasil);
  return `${nama}${juga ? " juga" : ""} gagal${alasan ? ` karena ${alasan}` : ""}.`;
}

export function keteranganPercobaan(percobaan: Pick<LangkahAgen, "status" | "hasil">[]): string {
  const n = percobaan.length;
  const akhir = percobaan[n - 1];
  const awal =
    akhir.status === "Selesai"
      ? `Selesai pada percobaan ke-${n}.`
      : akhir.status === "Gagal"
        ? `Gagal pada percobaan ke-${n}.`
        : akhir.status === "Berjalan"
          ? `Percobaan ke-${n} sedang berjalan.`
          : `Percobaan ke-${n}: ${akhir.status.toLowerCase()}.`;
  const sebelumnya = percobaan.slice(0, -1).map((p, i) =>
    p.status === "Gagal" ? kalimatGagal(i + 1, p.hasil, akhir.status === "Gagal") : `Percobaan ke-${i + 1}: ${p.status.toLowerCase()}.`,
  );
  return [awal, ...sebelumnya].join(" ");
}

/**
 * Satu langkah per alat, di posisi kemunculan pertamanya, dengan status dan hasil percobaan terakhir. Langkah rencana
 * yang menunggu (belum pernah dijalankan) dibuang bila alat itu sudah dijalankan pada baris lain. Nomor tampil disusun
 * ulang 1, 2, 3 agar tidak ada nomor yang loncat.
 */
export function gabungLangkahUlang(langkah: LangkahAgen[]): LangkahDenganPercobaan[] {
  const urut = [...langkah].sort((a, b) => a.urutan - b.urutan);
  const kelompok = new Map<string, LangkahAgen[]>();
  const kunciUrut: string[] = [];
  for (const l of urut) {
    const kunci = l.alat && !TIDAK_DIGABUNG.has(l.alat) ? `alat:${l.alat}` : `baris:${l.urutan}`;
    if (!kelompok.has(kunci)) {
      kelompok.set(kunci, []);
      kunciUrut.push(kunci);
    }
    kelompok.get(kunci)!.push(l);
  }
  return kunciUrut.map((kunci, i): LangkahDenganPercobaan => {
    const anggota = kelompok.get(kunci)!;
    const jalan = anggota.filter((l) => l.status !== "Menunggu");
    if (jalan.length === 0) return { ...anggota[0], urutan: i + 1 };
    const akhir = jalan[jalan.length - 1];
    if (jalan.length === 1) return { ...akhir, urutan: i + 1 };
    return { ...akhir, urutan: i + 1, percobaan: jalan.length, keteranganPercobaan: keteranganPercobaan(jalan) };
  });
}

/**
 * Nomor percobaan per (pemeriksaan, alat) untuk Riwayat: setiap percobaan tetap satu catatan. Kunci hasil adalah id
 * langkah; langkah yang hanya dijalankan sekali tidak diberi nomor.
 */
export function nomorPercobaan(
  langkah: { id: string; pemeriksaanId: string; alat: string | null; urutan: number }[],
): Map<string, number> {
  const per = new Map<string, { id: string; urutan: number }[]>();
  for (const l of langkah) {
    if (!l.alat || TIDAK_DIGABUNG.has(l.alat)) continue;
    const k = `${l.pemeriksaanId}:${l.alat}`;
    per.set(k, [...(per.get(k) ?? []), l]);
  }
  const hasil = new Map<string, number>();
  for (const daftar of per.values()) {
    if (daftar.length < 2) continue;
    daftar.sort((a, b) => a.urutan - b.urutan).forEach((l, i) => hasil.set(l.id, i + 1));
  }
  return hasil;
}

/**
 * Nomor langkah seperti yang tampil di Ruang sidang (gabungLangkahUlang), per pemeriksaan. Riwayat memakainya agar
 * "Langkah 7 (percobaan ke-1)" dan "Langkah 7 (percobaan ke-2)" sama dengan langkah 7 di Ruang sidang, bukan nomor
 * baris database. Masukan harus memuat semua baris langkah pemeriksaan itu, termasuk yang belum dijalankan.
 */
export function nomorLangkahTampil(
  langkah: { id: string; pemeriksaanId: string; alat: string | null; urutan: number }[],
): Map<string, number> {
  const per = new Map<string, typeof langkah>();
  for (const l of langkah) per.set(l.pemeriksaanId, [...(per.get(l.pemeriksaanId) ?? []), l]);
  const hasil = new Map<string, number>();
  for (const daftar of per.values()) {
    const nomorKunci = new Map<string, number>();
    for (const l of [...daftar].sort((a, b) => a.urutan - b.urutan)) {
      const kunci = l.alat && !TIDAK_DIGABUNG.has(l.alat) ? `alat:${l.alat}` : `baris:${l.urutan}`;
      if (!nomorKunci.has(kunci)) nomorKunci.set(kunci, nomorKunci.size + 1);
      hasil.set(l.id, nomorKunci.get(kunci)!);
    }
  }
  return hasil;
}
