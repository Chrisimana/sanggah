import type { CatatanRiwayat, Kasus } from "@/lib/types";

/**
 * KASUS SINTETIS untuk simulasi. Semua nama, nomor pesanan, resi, harga,
 * dan hasil agen di sini dibuat-buat. Bukan data pembeli asli dan bukan keluaran AI.
 */

export const kasusContoh: Kasus[] = [
  {
    id: "sim-0412",
    nomorPesanan: "SIM-2612-0412",
    judul: "Botol minum kembali tanpa tutup",
    kategori: "tidak-lengkap",
    alasanPembeli: "Botol penyok di bagian bawah",
    batasBanding: "2026-12-24T17:00:00+07:00",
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
        keterangan:
          "Isi paket retur di atas meja: satu badan botol. Tempat tutup kosong.",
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
        keterangan:
          "Foto saat packing pesanan: botol lengkap dengan tutup di dalam kardus.",
        peran: "pendukung",
        kualitas: "Jelas",
        ilustrasi: "botol-packing",
        sumber: "Seller",
      },
    ],
    chat: [
      {
        dari: "Pembeli",
        isi: "Kak, botolnya penyok di bagian bawah. Saya kembalikan ya.",
        waktu: "2026-12-13T19:32:00+07:00",
      },
      {
        dari: "Seller",
        isi: "Baik, Kak. Mohon dikirim kembali lengkap dengan tutupnya.",
        waktu: "2026-12-13T20:01:00+07:00",
      },
      {
        dari: "Pembeli",
        isi: "Oke, Kak.",
        waktu: "2026-12-13T20:03:00+07:00",
      },
    ],
    rencana: [
      {
        urutan: 1,
        judul: "Cocokkan kategori retur",
        hasil: "Paket retur diterima tanpa tutup. Kategori: barang retur tidak lengkap.",
        status: "Selesai",
        waktu: "2026-12-20T14:30:00+07:00",
      },
      {
        urutan: 2,
        judul: "Cek syarat bukti",
        hasil: "Tiga syarat foto terpenuhi oleh B1, B2, dan B3.",
        status: "Selesai",
        waktu: "2026-12-20T14:31:00+07:00",
      },
      {
        urutan: 3,
        judul: "Uji argumen",
        hasil: "Penguji mengajukan dua bantahan. Keduanya terjawab oleh bukti.",
        status: "Selesai",
        waktu: "2026-12-20T14:33:00+07:00",
      },
      {
        urutan: 4,
        judul: "Serahkan ke seller",
        hasil: "Menunggu keputusan seller.",
        status: "Menunggu seller",
        waktu: "2026-12-20T14:33:00+07:00",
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
        catatan: "Satu badan botol, tutup tidak ada.",
      },
      {
        idSyarat: "resi-retur",
        status: "Terpenuhi",
        bukti: ["B3"],
        catatan: "Nomor resi terbaca dan sama dengan label di B1.",
      },
    ],
    argumen: [
      {
        id: "P1",
        pihak: "Pembela",
        isi: "Paket retur diterima tanpa tutup botol. B1 memperlihatkan isi kardus saat pertama dibuka, dan B2 memperlihatkan hanya badan botol yang kembali.",
        bukti: ["B1", "B2"],
      },
      {
        id: "P1",
        pihak: "Penguji",
        isi: "Apakah B1 benar diambil saat paket retur diterima, bukan setelahnya? Label resi di sisi kardus B1 sama dengan B3, jadi kardus ini memang paket retur tersebut.",
        bukti: ["B1", "B3"],
      },
      {
        id: "P2",
        pihak: "Pembela",
        isi: "Saat dikirim, botol lengkap dengan tutup.",
        bukti: ["B4"],
      },
      {
        id: "P2",
        pihak: "Penguji",
        isi: "B4 hanya bukti pendukung, bukan syarat resmi. Pakai sebagai pelengkap, jangan sebagai alasan utama. Tulis banding secara netral: tutup tidak ada di paket retur, tanpa menyebut penyebabnya.",
        bukti: ["B4"],
      },
    ],
    kekuatan: "Kuat",
    alasan:
      "Ketiga syarat bukti untuk barang retur tidak lengkap terpenuhi dan saling cocok. Label di B1 sama dengan resi B3, dan B2 memperlihatkan tutup tidak ada. Bantahan Penguji tidak menemukan celah yang belum terjawab.",
    buktiKurang: [],
  },
  {
    id: "sim-0587",
    nomorPesanan: "SIM-2612-0587",
    judul: "Sepatu kembali dalam kondisi terpakai",
    kategori: "berbeda-dipakai",
    alasanPembeli: "Ukuran terlalu kecil",
    batasBanding: "2026-12-23T12:00:00+07:00",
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
        keterangan:
          "Foto kotak sepatu di dalam plastik paket retur. Gambar buram, label resi pada kemasan tidak terbaca.",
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
        keterangan:
          "Bagian bawah sepatu kiri: ada noda tanah di alur sol dan lipatan di ujung depan.",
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
      {
        dari: "Pembeli",
        isi: "Kak, ukurannya kekecilan. Mau retur bisa?",
        waktu: "2026-12-11T08:02:00+07:00",
      },
      {
        dari: "Seller",
        isi: "Bisa, Kak. Pastikan sepatu belum dipakai di luar ruangan ya.",
        waktu: "2026-12-11T08:30:00+07:00",
      },
    ],
    rencana: [
      {
        urutan: 1,
        judul: "Cocokkan kategori retur",
        hasil: "Sepatu kembali dengan sol bernoda. Kategori: barang retur berbeda atau sudah dipakai.",
        status: "Selesai",
        waktu: "2026-12-19T17:10:00+07:00",
      },
      {
        urutan: 2,
        judul: "Cek syarat bukti",
        hasil: "Dua syarat terpenuhi. Foto kemasan saat diterima (B1) buram.",
        status: "Selesai",
        waktu: "2026-12-19T17:12:00+07:00",
      },
      {
        urutan: 3,
        judul: "Uji argumen",
        hasil: "Penguji menemukan satu celah: hubungan antara kemasan, resi, dan kondisi sepatu belum terbukti.",
        status: "Selesai",
        waktu: "2026-12-19T17:15:00+07:00",
      },
      {
        urutan: 4,
        judul: "Serahkan ke seller",
        hasil: "Menunggu keputusan seller.",
        status: "Menunggu seller",
        waktu: "2026-12-19T17:15:00+07:00",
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
    argumen: [
      {
        id: "P1",
        pihak: "Pembela",
        isi: "Sol kiri bernoda tanah dan ujung depannya terlipat. Ini tanda sepatu sudah dipakai di luar ruangan.",
        bukti: ["B4"],
      },
      {
        id: "P1",
        pihak: "Penguji",
        isi: "B5 memperlihatkan sol bersih saat packing, tetapi itu bukti pendukung. Tanpa B1 yang jelas, belum terbukti noda sudah ada saat paket retur diterima.",
        bukti: ["B5", "B1"],
      },
      {
        id: "P2",
        pihak: "Pembela",
        isi: "Resi paket retur cocok dengan nomor pesanan.",
        bukti: ["B3"],
      },
      {
        id: "P2",
        pihak: "Penguji",
        isi: "Resi di B3 terbaca, tetapi label pada kemasan di B1 tidak. Belum bisa dipastikan kemasan di B1 adalah paket yang sama.",
        bukti: ["B1", "B3"],
      },
    ],
    kekuatan: "Perlu bukti",
    alasan:
      "Dua dari tiga syarat terpenuhi. Foto kemasan saat diterima (B1) buram, sehingga hubungan antara paket, resi, dan kondisi sepatu belum terbukti. Kategori ini juga ditandai perlu dicek ulang.",
    buktiKurang: [
      "Foto kemasan paket retur saat diterima yang tajam, dengan label resi terbaca (pengganti B1)",
    ],
  },
  {
    id: "sim-0633",
    nomorPesanan: "SIM-2612-0633",
    judul: "Pembeli menerima satu dari dua mug",
    kategori: "jumlah-dana-salah",
    alasanPembeli: "Barang kurang satu",
    batasBanding: "2026-12-26T09:00:00+07:00",
    pesanan: {
      produk: "Set mug keramik",
      varian: "Isi 2, putih",
      jumlah: 1,
      harga: 120000,
      dikirim: "2026-12-15T13:00:00+07:00",
      returDiajukan: "2026-12-18T10:25:00+07:00",
      tuntutan: "Pengembalian dana sebagian untuk satu mug",
    },
    bukti: [
      {
        id: "B1",
        judul: "Foto packing saat dikirim",
        keterangan:
          "Foto packing seller: kardus bersekat dua. Satu sekat berisi mug, sekat lainnya kosong.",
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
      {
        dari: "Pembeli",
        isi: "Kak, mugnya cuma datang satu. Ini fotonya.",
        waktu: "2026-12-18T10:20:00+07:00",
      },
      {
        dari: "Seller",
        isi: "Terima kasih fotonya, Kak. Kami cek dulu ya.",
        waktu: "2026-12-18T11:02:00+07:00",
      },
    ],
    rencana: [
      {
        urutan: 1,
        judul: "Cocokkan kategori retur",
        hasil: "Seller menganggap jumlah barang yang diajukan pembeli salah.",
        status: "Selesai",
        waktu: "2026-12-18T11:20:00+07:00",
      },
      {
        urutan: 2,
        judul: "Cek syarat bukti",
        hasil: "Belum ada foto atau video yang menunjukkan dua mug masuk ke paket.",
        status: "Selesai",
        waktu: "2026-12-18T11:22:00+07:00",
      },
      {
        urutan: 3,
        judul: "Uji argumen",
        hasil: "Foto packing seller (B1) justru memperlihatkan satu mug.",
        status: "Selesai",
        waktu: "2026-12-18T11:24:00+07:00",
      },
      {
        urutan: 4,
        judul: "Serahkan ke seller",
        hasil: "Menunggu keputusan seller.",
        status: "Menunggu seller",
        waktu: "2026-12-18T11:24:00+07:00",
      },
    ],
    syarat: [
      {
        idSyarat: "bukti-ketidaksesuaian",
        status: "Kurang",
        bukti: ["B1"],
        catatan: "Tidak ada bukti yang menunjukkan dua mug dikirim. B1 hanya memuat satu mug.",
      },
      {
        idSyarat: "penjelasan",
        status: "Tidak jelas",
        bukti: ["B4"],
        catatan: "Draf penjelasan menyebut dua mug dikirim, tetapi tidak didukung foto.",
      },
    ],
    argumen: [
      {
        id: "P1",
        pihak: "Pembela",
        isi: "Stok gudang tercatat berkurang dua untuk pesanan ini.",
        bukti: ["B4"],
      },
      {
        id: "P1",
        pihak: "Penguji",
        isi: "Catatan stok internal tidak memperlihatkan isi paket. Foto packing Anda sendiri (B1) hanya memuat satu mug, sama dengan foto pembeli (B3).",
        bukti: ["B4", "B1", "B3"],
      },
      {
        id: "P2",
        pihak: "Pembela",
        isi: "Berat paket di resi 1,2 kg, cukup untuk dua mug.",
        bukti: ["B2"],
      },
      {
        id: "P2",
        pihak: "Penguji",
        isi: "Berat di resi tidak menunjukkan jumlah barang. Ini bukan foto atau video ketidaksesuaian seperti yang diminta syarat.",
        bukti: ["B2"],
      },
    ],
    kekuatan: "Lemah",
    alasan:
      "Syarat utama kategori ini, foto atau video yang menunjukkan ketidaksesuaian, belum ada. Foto packing B1 justru memperlihatkan satu mug, sejalan dengan foto pembeli. Ada kemungkinan mug kedua memang tidak ikut terkirim.",
    buktiKurang: [
      "Foto atau video yang menunjukkan dua mug masuk ke paket",
      "Penjelasan yang sesuai dengan bukti foto",
    ],
  },
];

export function cariKasus(id: string): Kasus | undefined {
  return kasusContoh.find((k) => k.id === id);
}

/** Catatan aksi agen (simulasi) yang sudah ada sejak awal, diturunkan dari rencana agen. */
export const riwayatAgen: CatatanRiwayat[] = kasusContoh.flatMap((k) =>
  k.rencana.map((l) => ({
    id: `${k.id}-agen-${l.urutan}`,
    idKasus: k.id,
    waktu: l.waktu,
    pelaku: "Agen" as const,
    aksi: `${l.judul}: ${l.hasil}`,
  })),
);
