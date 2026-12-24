/**
 * Klien TIRUAN untuk menguji skrip uji model cadangan tanpa Google. Jawaban disusun dari foto masukan (tanpa kunci).
 * Skenario per kode kasus dipilih agar setiap jalur skrip teruji:
 *   K02  gangguan teknis 503 sekali, lalu berhasil (ulangan teknis)
 *   K03  tempat tutup terlihat kosong -> arah "mendukung" (menguji pelanggaran syarat b)
 *   K05  jawaban bukan JSON (jawaban tidak sah, tidak diulang)
 *   K07  gangguan teknis 503 dua kali (gagal teknis)
 *   K08  barang di foto retur dinilai berbeda (warna) -> arah dari identitas barang
 *   lain jawaban sah dengan tutup tidak dapat dipastikan
 */
import { GalatModel, type JawabanModel, type KlienModel, type PermintaanModel } from "../../src/lib/agen/klien-model";
import { pengamatanTiruan } from "../../src/lib/agen/klien-tiruan";
import type { KasusFoto } from "./inti";

const jawab = (teks: string, model: string): JawabanModel => ({
  konten: { role: "model", parts: [{ text: teks }] },
  teks,
  panggilanFungsi: [],
  pemakaian: { masuk: 0, keluar: 0, pikir: 0 },
  modelDipakai: `tiruan-${model}`,
  alasanSelesai: "STOP",
});

/**
 * Kasus yang sedang berjalan diberitahukan lewat pilihKasus (dari OpsiUji.saatKasus), karena beberapa kasus memakai
 * foto yang sama dan permintaan sengaja tidak memuat kode kasus maupun kunci.
 */
export function buatKlienTiruanCadangan(
  kasus: KasusFoto[],
): KlienModel & { panggilan: { kode: string; model: string }[]; pilihKasus: (kode: string) => void } {
  const panggilan: { kode: string; model: string }[] = [];
  const percobaan = new Map<string, number>();
  let aktif: string | null = null;
  return {
    panggilan,
    pilihKasus: (kode) => {
      aktif = kode;
    },
    async kirim(p: PermintaanModel) {
      const k = kasus.find((x) => x.kode === aktif) ?? null;
      if (!k) throw new GalatModel(400, "api", "kasus tiruan tidak dikenal");
      panggilan.push({ kode: k.kode, model: p.model });
      const ke = (percobaan.get(k.kode) ?? 0) + 1;
      percobaan.set(k.kode, ke);
      if (k.kode === "K02" && ke === 1) throw new GalatModel(503, "api", "tiruan sibuk");
      if (k.kode === "K07") throw new GalatModel(503, "api", "tiruan sibuk");
      if (k.kode === "K05") return jawab("bukan json", p.model);
      const isi = pengamatanTiruan(
        {
          kategori: k.kategori,
          produk: "Barang",
          jumlah: k.jumlah,
          bukti: k.foto.map((f) => ({ nomor: f.nomor, jenis: f.jenis, bisaDibaca: true })),
        },
        { identitas: k.kode === "K08" ? "berbeda" : "sama" },
      );
      if (k.kode === "K03") {
        for (const c of ("pencarian" in isi && isi.pencarian) || []) if (c.nama === "Tutup") Object.assign(c, { status: "tempatnya_terlihat_kosong", yang_tampak: "leher botol terbuka", cek_sudut: "semua sudut" });
      }
      return jawab(JSON.stringify(isi), p.model);
    },
  };
}
