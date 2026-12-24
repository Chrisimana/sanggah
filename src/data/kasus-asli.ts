/**
 * Kasus contoh dengan foto milik tim dan hasil AI asli. DISUSUN scripts/db-contoh-asli.mts dari salinan hasil uji;
 * jangan diubah tangan. Baris database (tahap 8B) disusun dari sumber yang sama.
 * - catatanTim: catatan tim yang tampil terpisah dari jawaban AI.
 * - acuan: waktu pemeriksaan asli selesai; sisa waktu banding contoh dihitung dari waktu ini.
 * - foto: berkas statis di public/ beserta sha256 dan ukuran, untuk memeriksa salinan "Coba periksa sendiri".
 */
export interface FotoKasusAsli {
  nomor: number;
  jenis: "packing" | "label_resi" | "klaim_pembeli" | "barang_retur";
  berkas: string;
  sha256: string;
  ukuran: number;
  tipe: "image/webp";
}
export interface KasusAsli {
  slug: string;
  judul: string;
  catatanTim: string;
  acuan: string;
  batasBanding: string;
  foto: readonly FotoKasusAsli[];
}

export const CATATAN_TIM_CADANGAN = "Saat hasil ini dibuat, model foto utama sengaja dibatasi, jadi model cadangan yang membaca foto.";

export const KASUS_ASLI: readonly KasusAsli[] = [
  {
    "slug": "tutup-botol-hilang",
    "judul": "Tutup dan sedotan botol tidak kembali",
    "catatanTim": CATATAN_TIM_CADANGAN,
    "acuan": "2026-12-24T15:00:49.923Z",
    "batasBanding": "2026-12-27T14:59:00.000Z",
    "foto": [
      {
        "nomor": 1,
        "jenis": "packing",
        "berkas": "/kasus-asli/tutup-botol-hilang-b1.webp",
        "sha256": "6f07e41c7642a818ead51d4c73879e5d8f57d94fc9eedbb5ea3425fa7e8e76bf",
        "ukuran": 33226,
        "tipe": "image/webp"
      },
      {
        "nomor": 2,
        "jenis": "barang_retur",
        "berkas": "/kasus-asli/tutup-botol-hilang-b2.webp",
        "sha256": "3b6e426d2df8006eb845736282d07f6d8a1b35ba6432b17861c19cf7843c2f64",
        "ukuran": 37510,
        "tipe": "image/webp"
      },
      {
        "nomor": 3,
        "jenis": "barang_retur",
        "berkas": "/kasus-asli/tutup-botol-hilang-b3.webp",
        "sha256": "1382f23d4dbc37fd973b2a54f3663c87dd7d11f5e16042f6cba86c46c92a441a",
        "ukuran": 61742,
        "tipe": "image/webp"
      },
      {
        "nomor": 4,
        "jenis": "label_resi",
        "berkas": "/kasus-asli/tutup-botol-hilang-b4.webp",
        "sha256": "e10ad8f05e07910ba8a95f89acf6166f02bc4ca0316b9295de1f313adfe2555d",
        "ukuran": 102262,
        "tipe": "image/webp"
      }
    ]
  },
  {
    "slug": "tutup-botol-terlepas",
    "judul": "Tutup botol terlepas, tetapi ada",
    "catatanTim": CATATAN_TIM_CADANGAN,
    "acuan": "2026-12-24T14:59:23.401Z",
    "batasBanding": "2026-12-27T14:58:00.000Z",
    "foto": [
      {
        "nomor": 1,
        "jenis": "packing",
        "berkas": "/kasus-asli/tutup-botol-terlepas-b1.webp",
        "sha256": "6f07e41c7642a818ead51d4c73879e5d8f57d94fc9eedbb5ea3425fa7e8e76bf",
        "ukuran": 33226,
        "tipe": "image/webp"
      },
      {
        "nomor": 2,
        "jenis": "barang_retur",
        "berkas": "/kasus-asli/tutup-botol-terlepas-b2.webp",
        "sha256": "26cb95cf06ecd4a39f5bab08476950b2d6629096c45c0b275de9cb36f19fa621",
        "ukuran": 74066,
        "tipe": "image/webp"
      },
      {
        "nomor": 3,
        "jenis": "barang_retur",
        "berkas": "/kasus-asli/tutup-botol-terlepas-b3.webp",
        "sha256": "dfdc01efa0a34be8d390d2d89e65429262c943d241adec7217ce7d233b4af512",
        "ukuran": 33934,
        "tipe": "image/webp"
      },
      {
        "nomor": 4,
        "jenis": "label_resi",
        "berkas": "/kasus-asli/tutup-botol-terlepas-b4.webp",
        "sha256": "e10ad8f05e07910ba8a95f89acf6166f02bc4ca0316b9295de1f313adfe2555d",
        "ukuran": 102262,
        "tipe": "image/webp"
      }
    ]
  },
  {
    "slug": "botol-berbeda",
    "judul": "Botol yang kembali bukan yang dikirim",
    "catatanTim": CATATAN_TIM_CADANGAN,
    "acuan": "2026-12-24T15:40:26.152Z",
    "batasBanding": "2026-12-27T15:38:00.000Z",
    "foto": [
      {
        "nomor": 1,
        "jenis": "packing",
        "berkas": "/kasus-asli/botol-berbeda-b1.webp",
        "sha256": "6f07e41c7642a818ead51d4c73879e5d8f57d94fc9eedbb5ea3425fa7e8e76bf",
        "ukuran": 33226,
        "tipe": "image/webp"
      },
      {
        "nomor": 2,
        "jenis": "barang_retur",
        "berkas": "/kasus-asli/botol-berbeda-b2.webp",
        "sha256": "0b90ab26eb97e6d365124debd725071bdd4a3721dca64aed9c981a36a0a9f4ba",
        "ukuran": 28980,
        "tipe": "image/webp"
      },
      {
        "nomor": 3,
        "jenis": "label_resi",
        "berkas": "/kasus-asli/botol-berbeda-b3.webp",
        "sha256": "e10ad8f05e07910ba8a95f89acf6166f02bc4ca0316b9295de1f313adfe2555d",
        "ukuran": 102262,
        "tipe": "image/webp"
      }
    ]
  }
];

export const kasusAsliDariSlug = (slug: string) => KASUS_ASLI.find((k) => k.slug === slug) ?? null;
