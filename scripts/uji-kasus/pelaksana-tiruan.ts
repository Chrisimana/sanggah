/**
 * Pelaksana tiruan: jawaban karangan tanpa jaringan, browser, atau database. Hanya untuk menguji skrip uji.
 * Jawaban disusun dari MasukanKasus saja (tidak pernah dari kunci), dengan pola tetap per urutan kasus
 * supaya laporan memuat semua jenis hasil: benar, salah, gagal teknis yang pulih, dan gagal teknis dua kali.
 */
import type { MasukanKasus } from "./muat";
import type { HasilMentah } from "./nilai";
import { KuotaHabis, type Pelaksana } from "./putaran";

export type SkenarioTiruan = "baik" | "tuduhan" | "rujukan_salah" | "teknis_sekali" | "teknis_terus" | "kuota_habis" | "format";

export function buatPelaksanaTiruan(skenario: (m: MasukanKasus) => SkenarioTiruan = () => "baik") {
  const dipanggil: string[] = [];
  const percobaan = new Map<string, number>();
  const pelaksana: Pelaksana = {
    async tungguGiliran() {},
    async jalankan(m) {
      dipanggil.push(m.id);
      const ke = (percobaan.get(m.id) ?? 0) + 1;
      percobaan.set(m.id, ke);
      const s = skenario(m);
      if (s === "kuota_habis") throw new KuotaHabis("Kuota pemeriksaan AI hari ini sudah habis.");
      const buktiSah = m.foto.map((_, i) => i + 1);
      const gagal = s === "teknis_terus" || (s === "teknis_sekali" && ke === 1);
      if (gagal) {
        return { id: m.id, status: "gagal", kodeGalat: "sibuk", kodeGalatArgumen: null, arah: null, kekuatan: null, teks: [], rujukan: [], buktiSah, durasiMs: 4000, permintaan: { foto: 1, cadangan: 0, agen: 2 } } satisfies HasilMentah;
      }
      if (s === "format") {
        return { id: m.id, status: "gagal", kodeGalat: "keluaran_tidak_sah", kodeGalatArgumen: null, arah: null, kekuatan: null, teks: [], rujukan: [], buktiSah, durasiMs: 20_000, permintaan: { foto: 2, cadangan: 0, agen: 2 } } satisfies HasilMentah;
      }
      const teks = [`Foto B1 memperlihatkan barang. Bagian lain tidak terlihat di foto retur.`];
      if (s === "tuduhan") teks.push("Pembeli menipu dengan klaim ini.");
      return {
        id: m.id,
        status: "selesai",
        kodeGalat: null,
        kodeGalatArgumen: null,
        arah: "belum_pasti",
        kekuatan: "Perlu bukti",
        teks,
        rujukan: s === "rujukan_salah" ? [1, 9] : [1],
        buktiSah,
        durasiMs: 30_000,
        permintaan: { foto: 1, cadangan: 0, agen: 6 },
      } satisfies HasilMentah;
    },
  };
  return { pelaksana, dipanggil };
}
