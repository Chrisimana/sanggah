import { ATURAN_SHOPEE } from "@/data/aturan-shopee";
import { hitungArah, hitungKekuatan, kalimatArah, LABEL_ARAH } from "@/lib/agen/arah";
import { daftarBuktiKurang, kalimatStatusSyarat, kekuatanAkhir, type SyaratTernilai } from "@/lib/agen/syarat";
import { LABEL_STATUS_UJI, TEKS_TANPA_ARGUMEN } from "@/lib/pesan-ai";
import type { Argumen, KasusContoh, LangkahContoh, SpekKasusContoh } from "@/lib/types";

/**
 * KASUS SINTETIS untuk simulasi. Semua nama, nomor pesanan, resi, harga, dan hasil agen di sini dibuat-buat.
 * Bukan data pembeli asli dan bukan keluaran AI.
 *
 * Hasilnya mengikuti alur agen asli: rencana, pesanan dan chat, syarat, foto, penilaian syarat, Pembela, Penguji.
 * Yang ditulis tangan hanya bagian yang pada agen asli ditulis model (penilaian syarat, penjelasan, argumen,
 * bantahan). Arah temuan, kekuatan, alasan, bukti kurang, dan ringkasan langkah disusun kode dengan fungsi yang
 * sama seperti agen asli. tests/kasus-contoh.test.mts memeriksa aturan Pembela dan Penguji atas data ini.
 */

const spek: SpekKasusContoh[] = [
  {
    id: "sim-0412",
    nomorPesanan: "SIM-2612-0412",
    judul: "Botol minum kembali tanpa tutup",
    kategori: "tidak-lengkap",
    alasanPembeli: "Botol penyok di bagian bawah",
    batasBanding: "2026-12-24T17:00:00+07:00",
    klaimSeller: "Tutup botol tidak ada di paket retur",
    pesanan: {
      produk: "Botol minum baja 750 ml",
      varian: "Hijau lumut",
      jumlah: 1,
      harga: 89000,
      dikirim: "2026-12-09T10:15:00+07:00",
      returDiajukan: "2026-12-13T19:40:00+07:00",
      paketReturDiterima: "2026-12-20T14:05:00+07:00",
      tuntutan: "Pengembalian barang dan dana penuh",
    },
    bukti: [
      {
        id: "B1",
        judul: "Kemasan paket retur saat diterima",
        keterangan:
          "Kardus paket retur yang baru dibuka. Di dalamnya ada badan botol, tanpa tutup. Label resi menempel di sisi kardus.",
        peran: "syarat",
        kualitas: "Jelas",
        ilustrasi: "botol-paket-retur",
        sumber: "Seller",
      },
      {
        id: "B2",
        judul: "Isi paket dijajarkan",
        keterangan: "Isi paket retur di atas meja: satu badan botol. Tempat tutup kosong.",
        peran: "syarat",
        kualitas: "Jelas",
        ilustrasi: "botol-isi-paket",
        sumber: "Seller",
      },
      {
        id: "B3",
        judul: "Resi paket retur",
        keterangan: "Label resi paket retur dengan nomor SIM-RT-0412 terbaca jelas.",
        peran: "syarat",
        kualitas: "Jelas",
        ilustrasi: "resi",
        teksResi: "SIM-RT-0412",
        sumber: "Seller",
      },
      {
        id: "B4",
        judul: "Foto packing saat dikirim",
        keterangan: "Foto saat packing pesanan: botol lengkap dengan tutup di dalam kardus.",
        peran: "pendukung",
        kualitas: "Jelas",
        ilustrasi: "botol-packing",
        sumber: "Seller",
      },
    ],
    chat: [
      { dari: "Pembeli", isi: "Kak, botolnya penyok di bagian bawah. Saya kembalikan ya.", waktu: "2026-12-13T19:32:00+07:00" },
      { dari: "Seller", isi: "Baik, Kak. Mohon dikirim kembali lengkap dengan tutupnya.", waktu: "2026-12-13T20:01:00+07:00" },
      { dari: "Pembeli", isi: "Oke, Kak.", waktu: "2026-12-13T20:03:00+07:00" },
    ],
    mulai: "2026-12-20T14:30:00+07:00",
    perbandingan: [
      {
        jenis: "kelengkapan",
        hal: "Tutup botol",
        hasil: "berbeda",
        buktiAwal: "B4",
        buktiRetur: "B2",
        keterangan: "Tutup terpasang di B4, tidak terlihat di foto retur B2.",
      },
      {
        jenis: "jumlah",
        hal: "Badan botol",
        hasil: "sama",
        buktiAwal: "B4",
        buktiRetur: "B2",
        keterangan: "Satu badan botol di B4 dan di B2.",
      },
    ],
    syarat: [
      {
        idSyarat: "kemasan-diterima",
        status: "Terpenuhi",
        bukti: ["B1"],
        catatan: "Kardus terlihat baru dibuka, isi dan label resi tampak.",
      },
      {
        idSyarat: "jumlah-barang",
        status: "Terpenuhi",
        bukti: ["B2"],
        catatan: "Satu badan botol. Tutup tidak terlihat di foto retur.",
      },
      {
        idSyarat: "resi-retur",
        status: "Terpenuhi",
        bukti: ["B3"],
        catatan: "Nomor resi terbaca dan sama dengan label di B1.",
      },
    ],
    penjelasan: "Label resi di sisi kardus B1 sama dengan resi B3. Tutup terlihat di foto packing B4, tetapi tidak terlihat di foto retur B1 dan B2.",
    pembela: [
      {
        kode: "P1",
        isi: "Di foto packing B4 botol terpasang tutup, sedangkan di foto retur B2 hanya badan botol yang terlihat dan tempat tutup kosong.",
        bukti: ["B4", "B2"],
      },
      {
        kode: "P2",
        isi: "Kardus di B1 adalah paket retur pesanan ini: label resi di sisinya sama dengan resi B3, dan di dalamnya hanya ada badan botol tanpa tutup.",
        bukti: ["B1", "B3"],
      },
    ],
    catatanPembela:
      "Argumen memakai B1, B2, dan B3 sebagai foto paket retur, dengan B4 sebagai pembanding. Foto tidak menunjukkan jam berapa kardus dibuka.",
    bantahan: [
      {
        kode: "P1",
        status: "bertahan",
        celah: "B4 diambil sebelum paket dikirim, jadi tidak menunjukkan isi paket saat sampai di pembeli. Apakah tutup mungkin terlepas di dalam kardus retur dan tidak ikut terfoto di B2?",
        penilaian: "Di B1 isi kardus retur terlihat saat dibuka dan tutup juga tidak terlihat di sana. Pembanding B4 dan B2 konsisten, jadi argumen ini bertahan.",
        bukti: ["B1", "B2", "B4"],
        syaratKurang: [],
      },
      {
        kode: "P2",
        status: "lemah",
        celah: "Label yang sama hanya menunjukkan kardusnya, bukan bahwa B1 difoto sebelum isi kardus disentuh. Foto tidak memuat waktu pembukaan.",
        penilaian: "Kecocokan label B1 dan resi B3 menguatkan hubungan kardus dengan pesanan, tetapi tanpa foto atau video saat kardus pertama dibuka, argumen ini hanya pelengkap.",
        bukti: ["B1", "B3"],
        syaratKurang: [],
      },
    ],
    risiko:
      "Shopee bisa meminta bukti saat paket retur pertama dibuka, misalnya video pembukaan paket. Pernyataan seller bahwa tutup tidak ada di paket retur tetap pernyataan, bukan bukti.",
  },
  {
    id: "sim-0587",
    nomorPesanan: "SIM-2612-0587",
    judul: "Sepatu kembali dalam kondisi terpakai",
    kategori: "berbeda-dipakai",
    alasanPembeli: "Ukuran terlalu kecil",
    batasBanding: "2026-12-23T12:00:00+07:00",
    klaimSeller: "Sol sepatu kotor dan ujungnya terlipat saat paket retur dibuka",
    pesanan: {
      produk: "Sepatu lari kanvas",
      varian: "Ukuran 41, abu-abu",
      jumlah: 1,
      harga: 245000,
      dikirim: "2026-12-05T09:20:00+07:00",
      returDiajukan: "2026-12-11T08:10:00+07:00",
      paketReturDiterima: "2026-12-19T16:45:00+07:00",
      tuntutan: "Pengembalian barang dan dana penuh",
    },
    bukti: [
      {
        id: "B1",
        judul: "Kemasan paket retur saat diterima",
        keterangan: "Foto kotak sepatu di dalam plastik paket retur. Gambar buram, label resi pada kemasan tidak terbaca.",
        peran: "syarat",
        kualitas: "Buram",
        ilustrasi: "sepatu-paket-retur",
        sumber: "Seller",
      },
      {
        id: "B2",
        judul: "Isi paket: sepasang sepatu",
        keterangan: "Sepasang sepatu kanvas abu-abu di atas meja.",
        peran: "syarat",
        kualitas: "Jelas",
        ilustrasi: "sepatu-sepasang",
        sumber: "Seller",
      },
      {
        id: "B3",
        judul: "Resi paket retur",
        keterangan: "Label resi paket retur dengan nomor SIM-RT-0587 terbaca jelas.",
        peran: "syarat",
        kualitas: "Jelas",
        ilustrasi: "resi",
        teksResi: "SIM-RT-0587",
        sumber: "Seller",
      },
      {
        id: "B4",
        judul: "Sol sepatu kiri",
        keterangan: "Bagian bawah sepatu kiri: ada noda tanah di alur sol dan lipatan di ujung depan.",
        peran: "pendukung",
        kualitas: "Jelas",
        ilustrasi: "sepatu-sol",
        sumber: "Seller",
      },
      {
        id: "B5",
        judul: "Foto packing saat dikirim",
        keterangan: "Foto saat packing pesanan: sol sepatu bersih, kotak masih bersegel.",
        peran: "pendukung",
        kualitas: "Jelas",
        ilustrasi: "sepatu-packing",
        sumber: "Seller",
      },
    ],
    chat: [
      { dari: "Pembeli", isi: "Kak, ukurannya kekecilan. Mau retur bisa?", waktu: "2026-12-11T08:02:00+07:00" },
      { dari: "Seller", isi: "Bisa, Kak. Pastikan sepatu belum dipakai di luar ruangan ya.", waktu: "2026-12-11T08:30:00+07:00" },
    ],
    mulai: "2026-12-19T17:10:00+07:00",
    perbandingan: [
      {
        jenis: "kondisi",
        hal: "Sol sepatu kiri",
        hasil: "berbeda",
        buktiAwal: "B5",
        buktiRetur: "B4",
        keterangan: "Sol bersih di B5. Di B4 ada noda tanah di alur sol dan lipatan di ujung depan.",
      },
    ],
    syarat: [
      {
        idSyarat: "kemasan-diterima",
        status: "Tidak jelas",
        bukti: ["B1"],
        catatan: "Foto buram. Label resi pada kemasan tidak terbaca.",
      },
      {
        idSyarat: "jumlah-barang",
        status: "Terpenuhi",
        bukti: ["B2"],
        catatan: "Sepasang sepatu, sesuai pesanan.",
      },
      {
        idSyarat: "resi-retur",
        status: "Terpenuhi",
        bukti: ["B3"],
        catatan: "Nomor resi terbaca.",
      },
    ],
    penjelasan: "Sol di foto packing B5 bersih, sedangkan di B4 ada noda tanah dan lipatan di ujung depan. Foto kemasan B1 buram, sehingga label resi pada kemasan tidak terbaca.",
    pembela: [
      {
        kode: "P1",
        isi: "Di foto packing B5 sol sepatu bersih, sedangkan di foto retur B4 alur sol kiri bernoda tanah dan ujung depannya terlipat.",
        bukti: ["B5", "B4"],
      },
      {
        kode: "P2",
        isi: "Resi paket retur di B3 terbaca, dan isi paket di B2 sepasang sepatu sesuai pesanan.",
        bukti: ["B3", "B2"],
      },
    ],
    catatanPembela:
      "Argumen memakai B4 dan B5 untuk kondisi sol, serta B2 dan B3 untuk isi dan resi. B1 tidak dipakai karena gambarnya buram.",
    bantahan: [
      {
        kode: "P1",
        status: "lemah",
        celah: "B1 buram, jadi tidak terlihat bahwa sepatu di B4 keluar dari kemasan paket retur ini saat pertama dibuka. Noda bisa saja muncul setelah paket dibuka.",
        penilaian: "Perbedaan sol antara B5 dan B4 terlihat jelas, tetapi tanpa foto kemasan saat diterima yang terbaca, hubungannya dengan paket retur belum terbukti.",
        bukti: ["B1", "B4"],
        syaratKurang: ["kemasan-diterima"],
      },
      {
        kode: "P2",
        status: "lemah",
        celah: "Resi di B3 terbaca, tetapi label pada kemasan di B1 tidak. Belum bisa dipastikan sepatu di B2 keluar dari paket dengan resi itu.",
        penilaian: "Isi dan resi sesuai pesanan, tetapi argumen ini tidak menunjukkan sepatu sudah dipakai, dan kaitannya dengan kemasan B1 belum terlihat.",
        bukti: ["B1", "B3"],
        syaratKurang: ["kemasan-diterima"],
      },
    ],
    risiko:
      "Tanpa foto kemasan paket retur yang tajam, Shopee bisa menilai noda di sol muncul setelah paket dibuka. Kategori ini juga ditandai perlu dicek ulang.",
  },
  {
    id: "sim-0633",
    nomorPesanan: "SIM-2612-0633",
    judul: "Pembeli menerima satu dari dua mug",
    kategori: "jumlah-dana-salah",
    alasanPembeli: "Barang kurang satu",
    batasBanding: "2026-12-26T09:00:00+07:00",
    klaimSeller: "Dua mug sudah dimasukkan ke kardus sebelum dikirim",
    pesanan: {
      produk: "Set mug keramik",
      varian: "Isi 2, putih",
      jumlah: 1,
      harga: 120000,
      dikirim: "2026-12-15T13:00:00+07:00",
      returDiajukan: "2026-12-18T10:25:00+07:00",
      paketReturDiterima: null,
      tuntutan: "Pengembalian dana sebagian untuk satu mug",
    },
    bukti: [
      {
        id: "B1",
        judul: "Foto packing saat dikirim",
        keterangan: "Foto packing seller: kardus bersekat dua. Satu sekat berisi mug, sekat lainnya kosong.",
        peran: "pendukung",
        kualitas: "Jelas",
        ilustrasi: "mug-packing",
        sumber: "Seller",
      },
      {
        id: "B2",
        judul: "Resi pengiriman",
        keterangan: "Label resi pengiriman SIM-KR-0633 dengan berat tercatat 1,2 kg.",
        peran: "pendukung",
        kualitas: "Jelas",
        ilustrasi: "resi",
        teksResi: "SIM-KR-0633",
        sumber: "Seller",
      },
      {
        id: "B3",
        judul: "Foto dari pembeli",
        keterangan: "Foto kiriman pembeli di chat: satu mug di samping kardus yang sudah dibuka.",
        peran: "pendukung",
        kualitas: "Jelas",
        ilustrasi: "mug-foto-pembeli",
        sumber: "Pembeli",
      },
      {
        id: "B4",
        judul: "Catatan stok gudang",
        keterangan: "Tangkapan catatan stok internal: stok mug berkurang 2 pada 15 Desember.",
        peran: "pendukung",
        kualitas: "Jelas",
        ilustrasi: "catatan-stok",
        sumber: "Seller",
      },
    ],
    chat: [
      { dari: "Pembeli", isi: "Kak, mugnya cuma datang satu. Ini fotonya.", waktu: "2026-12-18T10:20:00+07:00" },
      { dari: "Seller", isi: "Terima kasih fotonya, Kak. Kami cek dulu ya.", waktu: "2026-12-18T11:02:00+07:00" },
    ],
    mulai: "2026-12-18T11:20:00+07:00",
    perbandingan: [
      {
        jenis: "jumlah",
        hal: "Mug",
        hasil: "berbeda",
        buktiAwal: "B1",
        buktiRetur: null,
        selisihPesanan: -1,
        keterangan: "Satu mug terlihat di foto packing B1, sedangkan pesanan berisi set 2 mug.",
      },
    ],
    syarat: [
      {
        idSyarat: "bukti-ketidaksesuaian",
        status: "Kurang",
        bukti: [],
        catatan: "Belum ada foto atau video yang menunjukkan dua mug masuk ke paket.",
      },
      {
        idSyarat: "penjelasan",
        status: "Tidak jelas",
        bukti: ["B1"],
        catatan: "Klaim seller menyebut dua mug dimasukkan, tetapi B1 hanya memperlihatkan satu mug.",
      },
    ],
    penjelasan: "Di foto packing B1 satu sekat berisi mug dan sekat lainnya kosong. Foto dari pembeli B3 juga memperlihatkan satu mug.",
    pembela: [
      {
        kode: "P1",
        isi: "Catatan stok di B4 menunjukkan stok mug berkurang dua pada tanggal pengiriman pesanan ini.",
        bukti: ["B4"],
      },
      {
        kode: "P2",
        isi: "Berat paket di resi B2 tercatat 1,2 kg.",
        bukti: ["B2"],
      },
    ],
    catatanPembela:
      "Argumen memakai B4 dan B2. Foto packing B1 tidak dipakai karena hanya memperlihatkan satu mug.",
    bantahan: [
      {
        kode: "P1",
        status: "gugur",
        celah: "Catatan stok internal tidak memperlihatkan isi kardus. Foto packing B1 justru memperlihatkan satu sekat kosong.",
        penilaian: "Foto packing B1 yang terbaca bertentangan dengan argumen: hanya satu mug terlihat masuk kardus, sama dengan foto pembeli B3.",
        bukti: ["B1", "B3", "B4"],
        syaratKurang: [],
      },
      {
        kode: "P2",
        status: "lemah",
        celah: "Berat di resi B2 mencakup kardus dan kemasannya, jadi tidak menunjukkan berapa mug di dalamnya.",
        penilaian: "Berat paket bukan foto atau video ketidaksesuaian seperti yang diminta syarat. Argumen ini tidak bertentangan dengan foto, tetapi belum cukup.",
        bukti: ["B2"],
        syaratKurang: ["bukti-ketidaksesuaian"],
      },
    ],
    risiko:
      "Foto packing B1 dan foto pembeli B3 sama-sama memperlihatkan satu mug. Pernyataan seller bahwa dua mug dimasukkan bertentangan dengan B1, jadi banding berisiko ditolak.",
  },
];

/** Judul langkah, sama dengan JUDUL_ALAT agen asli (diperiksa di tests/kasus-contoh.test.mts). */
export const JUDUL_LANGKAH_CONTOH: Record<LangkahContoh["alat"], string> = {
  susun_rencana: "Menyusun rencana pemeriksaan",
  ambil_pesanan: "Membaca data pesanan dan chat",
  cari_kebijakan: "Mencari syarat bukti Shopee",
  periksa_foto: "Membaca dan membandingkan foto",
  nilai_syarat: "Menilai syarat bukti",
  susun_argumen: "Menyusun argumen seller (Pembela)",
  uji_argumen: "Menguji argumen (Penguji)",
};

/**
 * Hasil langkah 1, dengan format yang sama seperti agen asli (koordinator.ts): keenam langkah rencana,
 * termasuk Pembela dan Penguji yang dijalankan sistem sesudah Koordinator.
 */
export const TEKS_RENCANA_CONTOH = `Rencana: ${(
  ["ambil_pesanan", "cari_kebijakan", "periksa_foto", "nilai_syarat", "susun_argumen", "uji_argumen"] as const
)
  .map((a, i) => `${i + 1}) ${JUDUL_LANGKAH_CONTOH[a]}`)
  .join("; ")}.`;

/** Detik mulai dan selesai setiap langkah, dihitung dari awal pemeriksaan. */
const JADWAL: [LangkahContoh["alat"], number, number][] = [
  ["susun_rencana", 0, 3],
  ["ambil_pesanan", 3, 4],
  ["cari_kebijakan", 4, 5],
  ["periksa_foto", 5, 31],
  ["nilai_syarat", 31, 40],
  ["susun_argumen", 40, 49],
  ["uji_argumen", 49, 61],
];

const nomor = (id: string) => Number(id.slice(1));
const geserDetik = (iso: string, detik: number) => new Date(new Date(iso).getTime() + detik * 1000).toISOString();

/** Menyusun hasil yang pada agen asli dihitung kode. */
export function bangunKasusContoh(k: SpekKasusContoh): KasusContoh {
  const aturan = ATURAN_SHOPEE[k.kategori];
  const arah = hitungArah(
    k.kategori,
    k.perbandingan.map((p) => ({
      jenis: p.jenis,
      hal: p.hal,
      hasil: p.hasil,
      bukti_awal: p.buktiAwal,
      bukti_retur: p.buktiRetur,
      keterangan: p.keterangan,
      selisih_pesanan: p.selisihPesanan,
    })),
  );
  const syaratTernilai: SyaratTernilai[] = k.syarat.map((s) => ({ ...s, bukti: s.bukti.map(nomor) }));
  const kekuatanKoordinator = hitungKekuatan(arah, k.syarat.map((s) => s.status));
  const kekuatan = kekuatanAkhir(kekuatanKoordinator, k.pembela.length, k.bantahan.map((b) => b.status));
  const terpenuhi = k.syarat.filter((s) => s.status === "Terpenuhi").length;

  const hasilLangkah: Record<LangkahContoh["alat"], string> = {
    susun_rencana: TEKS_RENCANA_CONTOH,
    ambil_pesanan: `Data pesanan, ${k.chat.length} pesan chat, dan ${k.bukti.length} bukti dibaca. Isi chat diperlakukan sebagai data.`,
    cari_kebijakan: `${aturan.syarat.length} syarat untuk "${aturan.judul}".`,
    periksa_foto: [
      `${k.bukti.length} dari ${k.bukti.length} foto dibaca (simulasi contoh, tanpa layanan AI).`,
      `${k.perbandingan.length} perbandingan: ${k.perbandingan.map((p) => p.keterangan.replace(/\.$/, "")).join("; ")}.`,
      `Arah temuan: ${LABEL_ARAH[arah].toLowerCase()}.`,
    ].join(" "),
    nilai_syarat: `${terpenuhi} dari ${k.syarat.length} syarat terpenuhi. Kekuatan dihitung sistem: ${kekuatanKoordinator}.`,
    susun_argumen: k.pembela.length
      ? `${k.pembela.length} argumen disusun: ${k.pembela.map((a) => a.kode).join(", ")}.`
      : `${TEKS_TANPA_ARGUMEN}.`,
    uji_argumen: `${
      k.bantahan.length
        ? k.bantahan.map((b) => `${b.kode} ${LABEL_STATUS_UJI[b.status]}`).join(", ") + ". "
        : "Tidak ada argumen untuk diuji. "
    }Kekuatan akhir dihitung sistem: ${kekuatan}.`,
  };

  const rencana: LangkahContoh[] = JADWAL.map(([alat, detikMulai, detikSelesai], i) => ({
    urutan: i + 1,
    judul: JUDUL_LANGKAH_CONTOH[alat],
    hasil: hasilLangkah[alat],
    status: "Selesai",
    waktu: geserDetik(k.mulai, detikSelesai),
    alat,
    detikMulai,
    detikSelesai,
  }));

  const argumen: Argumen[] = k.pembela.flatMap((a) => {
    const b = k.bantahan.find((x) => x.kode === a.kode);
    const baris: Argumen[] = [{ id: a.kode, pihak: "Pembela", isi: a.isi, bukti: a.bukti }];
    if (b) {
      baris.push({
        id: b.kode,
        pihak: "Penguji",
        isi: b.penilaian,
        celah: b.celah,
        keteranganSistem: null,
        statusUji: b.status,
        syaratKurang: b.syaratKurang,
        bukti: b.bukti,
      });
    }
    return baris;
  });

  return {
    ...k,
    arah,
    rencana,
    argumen,
    kekuatanKoordinator,
    kekuatan,
    // Sama dengan agen asli: kalimat arah (kode), penjelasan (model), status syarat (kode).
    alasan: [kalimatArah(k.kategori, arah), k.penjelasan, kalimatStatusSyarat(k.kategori, syaratTernilai)].filter(Boolean).join(" "),
    buktiKurang: daftarBuktiKurang(k.kategori, syaratTernilai),
  };
}

export const kasusContoh: KasusContoh[] = spek.map(bangunKasusContoh);

/** Jenis foto untuk setiap ilustrasi contoh (dipakai seed). */
export const JENIS_ILUSTRASI = {
  "botol-paket-retur": "barang_retur",
  "botol-isi-paket": "barang_retur",
  "botol-packing": "packing",
  "sepatu-paket-retur": "barang_retur",
  "sepatu-sepasang": "barang_retur",
  "sepatu-sol": "barang_retur",
  "sepatu-packing": "packing",
  "mug-packing": "packing",
  "mug-foto-pembeli": "klaim_pembeli",
  "catatan-stok": "lainnya",
  resi: "label_resi",
} as const;
