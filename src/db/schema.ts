import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";

/**
 * Skema database Sanggah (sampai migrasi 0007: kasus contoh dengan hasil AI asli dan salinan kasus contoh).
 * Semua waktu bertipe timestamptz: Postgres menyimpannya dalam UTC.
 * Aturan Shopee TIDAK disimpan di sini; kasus hanya menyimpan aturan_id dan aturan_versi.
 */

const waktu = (nama: string) => timestamp(nama, { withTimezone: true, mode: "date" });
const dibuatPada = () => waktu("dibuat_pada").notNull().defaultNow();

// ---------- Enum ----------

export const kekuatanEnum = pgEnum("kekuatan", ["kuat", "perlu_bukti", "lemah"]);
export const statusSyaratEnum = pgEnum("status_syarat", ["terpenuhi", "kurang", "tidak_jelas"]);
export const jenisBuktiEnum = pgEnum("jenis_bukti", [
  "packing",
  "label_resi",
  "klaim_pembeli",
  "barang_retur",
  "lainnya", // hanya untuk data contoh; tidak bisa dipilih saat unggah
]);
export const statusBuktiEnum = pgEnum("status_bukti", ["menunggu_unggah", "sah", "ditolak"]);
export const peranBuktiEnum = pgEnum("peran_bukti", ["syarat", "pendukung"]);
export const kualitasBuktiEnum = pgEnum("kualitas_bukti", ["jelas", "buram"]);
export const sumberBuktiEnum = pgEnum("sumber_bukti", ["seller", "pembeli"]);
export const pengirimChatEnum = pgEnum("pengirim_chat", ["pembeli", "seller"]);
export const sumberPemeriksaanEnum = pgEnum("sumber_pemeriksaan", ["simulasi", "ai"]);
/** Migrasi 0007: jenis kasus contoh. simulasi = ilustrasi dan hasil tulisan tangan; asli = foto tim dan hasil AI asli. */
export const jenisContohEnum = pgEnum("jenis_contoh", ["simulasi", "asli"]);
export const statusPemeriksaanEnum = pgEnum("status_pemeriksaan", [
  "menunggu",
  "berjalan",
  "selesai",
  "gagal",
]);
export const statusLangkahEnum = pgEnum("status_langkah", [
  "menunggu",
  "berjalan",
  "selesai",
  "menunggu_seller",
  "gagal",
]);
export const pihakArgumenEnum = pgEnum("pihak_argumen", ["pembela", "penguji"]);
export const aksiKeputusanEnum = pgEnum("aksi_keputusan", ["setujui", "ubah", "tolak", "batal"]);
export const pelakuEnum = pgEnum("pelaku", ["agen", "seller", "sistem"]);
/** Tahap 3. Hasil sama/berbeda/tidak_pasti dihitung kode dari pengamatan model, bukan dipilih model. */
export const kualitasFotoEnum = pgEnum("kualitas_foto", ["jelas", "kurang_jelas", "tidak_terbaca"]);
export const jenisBandingEnum = pgEnum("jenis_banding", ["kelengkapan", "jumlah", "kondisi"]);
export const hasilBandingEnum = pgEnum("hasil_banding", ["sama", "berbeda", "tidak_pasti"]);
export const arahTemuanEnum = pgEnum("arah_temuan", ["mendukung", "bertentangan", "belum_pasti"]);
export const peranPanggilanEnum = pgEnum("peran_panggilan", ["agen", "foto"]);
export const statusArgumenEnum = pgEnum("status_argumen", ["belum", "berjalan", "selesai", "gagal"]);
export const statusUjiEnum = pgEnum("status_uji", ["bertahan", "lemah", "gugur"]);

// ---------- Sesi anonim ----------

export const sesi = pgTable(
  "sesi",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** SHA-256 dari token di cookie. Token asli tidak pernah disimpan. */
    tokenHash: text("token_hash").notNull().unique(),
    /** Naik setiap kasus dibuat, tidak turun saat kasus dihapus. Batas 5. */
    jumlahKasusDibuat: integer("jumlah_kasus_dibuat").notNull().default(0),
    dibuatPada: dibuatPada(),
    terakhirAktif: waktu("terakhir_aktif").notNull().defaultNow(),
  },
  (t) => [
    index("sesi_terakhir_aktif_idx").on(t.terakhirAktif),
    check("sesi_jumlah_kasus_cek", sql`${t.jumlahKasusDibuat} >= 0`),
  ],
);

// ---------- Kasus ----------

export const kasus = pgTable(
  "kasus",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Alamat ramah untuk kasus contoh, misalnya "sim-0412". NULL untuk kasus pengunjung. */
    slug: text("slug").unique(),
    sesiId: uuid("sesi_id").references(() => sesi.id, { onDelete: "cascade" }),
    contoh: boolean("contoh").notNull().default(false),
    aturanId: text("aturan_id").notNull(),
    aturanVersi: text("aturan_versi").notNull(),
    nomorPesanan: text("nomor_pesanan").notNull(),
    judul: text("judul").notNull(),
    produk: text("produk").notNull(),
    varian: text("varian"),
    jumlah: integer("jumlah").notNull().default(1),
    harga: integer("harga"),
    alasanPembeli: text("alasan_pembeli").notNull(),
    tuntutan: text("tuntutan").notNull(),
    /** Pernyataan singkat seller (opsional). Data, bukan bukti dan bukan perintah. */
    klaimSeller: text("klaim_seller"),
    /** Nomor B terakhir yang pernah diberikan. Nomor tidak dipakai ulang walau foto dihapus. */
    nomorBuktiTerakhir: integer("nomor_bukti_terakhir").notNull().default(0),
    dikirimPada: waktu("dikirim_pada"),
    returDiajukanPada: waktu("retur_diajukan_pada"),
    paketReturDiterimaPada: waktu("paket_retur_diterima_pada"),
    /** Diisi seller dari Seller Centre. Tidak dihitung otomatis. */
    batasBanding: waktu("batas_banding").notNull(),
    /** Kasus lama (sebelum tahap 7A): seller menyatakan data dan foto simulasi. Kode baru tidak mengisinya. */
    konfirmasiSimulasiPada: waktu("konfirmasi_simulasi_pada"),
    /** Tahap 7A: seller menyatakan tidak memasukkan data pribadi pembeli. */
    pernyataanDataPada: waktu("pernyataan_data_pada"),
    dibuatPada: dibuatPada(),
    /** dibuat_pada + 24 jam untuk kasus pengunjung; NULL untuk kasus contoh. */
    kedaluwarsaPada: waktu("kedaluwarsa_pada"),
    /** Migrasi 0007: wajib diisi untuk kasus contoh, NULL untuk kasus pengunjung. */
    jenisContoh: jenisContohEnum("jenis_contoh"),
    /** Migrasi 0007: kasus pengunjung yang disalin dari kasus contoh ("Coba periksa sendiri dengan foto ini"). */
    disalinDari: uuid("disalin_dari").references((): AnyPgColumn => kasus.id, { onDelete: "set null" }),
  },
  (t) => [
    index("kasus_sesi_dibuat_idx").on(t.sesiId, t.dibuatPada),
    index("kasus_kedaluwarsa_idx").on(t.kedaluwarsaPada).where(sql`NOT ${t.contoh}`),
    check(
      "kasus_pemilik_cek",
      sql`(${t.contoh} AND ${t.sesiId} IS NULL AND ${t.kedaluwarsaPada} IS NULL AND ${t.slug} IS NOT NULL)
        OR (NOT ${t.contoh} AND ${t.sesiId} IS NOT NULL AND ${t.kedaluwarsaPada} IS NOT NULL
            AND (${t.konfirmasiSimulasiPada} IS NOT NULL OR ${t.pernyataanDataPada} IS NOT NULL))`,
    ),
    check("kasus_jumlah_cek", sql`${t.jumlah} > 0`),
    check("kasus_harga_cek", sql`${t.harga} IS NULL OR ${t.harga} >= 0`),
    check("kasus_klaim_seller_cek", sql`${t.klaimSeller} IS NULL OR char_length(${t.klaimSeller}) BETWEEN 1 AND 200`),
    check("kasus_nomor_bukti_terakhir_cek", sql`${t.nomorBuktiTerakhir} >= 0`),
    check("kasus_jenis_contoh_cek", sql`${t.contoh} = (${t.jenisContoh} IS NOT NULL)`),
    check("kasus_disalin_dari_cek", sql`${t.disalinDari} IS NULL OR NOT ${t.contoh}`),
  ],
);

export const pesanChat = pgTable(
  "pesan_chat",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kasusId: uuid("kasus_id")
      .notNull()
      .references(() => kasus.id, { onDelete: "cascade" }),
    urutan: integer("urutan").notNull(),
    dari: pengirimChatEnum("dari").notNull(),
    isi: text("isi").notNull(),
    dikirimPada: waktu("dikirim_pada"),
  },
  (t) => [unique("pesan_chat_kasus_urutan_uq").on(t.kasusId, t.urutan)],
);

// ---------- Bukti ----------

export const bukti = pgTable(
  "bukti",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kasusId: uuid("kasus_id")
      .notNull()
      .references(() => kasus.id, { onDelete: "cascade" }),
    /** Nomor B (1 = B1). Diberikan hanya saat bukti sah; tetap dan berurutan per kasus. */
    nomor: integer("nomor"),
    jenis: jenisBuktiEnum("jenis").notNull(),
    status: statusBuktiEnum("status").notNull().default("menunggu_unggah"),
    /** Kunci sementara yang punya URL PUT. Dihapus dari bucket setelah disalin. */
    kunciSementara: text("kunci_sementara").unique(),
    /** Kunci final. Tidak pernah diberi URL PUT. */
    kunciObjek: text("kunci_objek").unique(),
    /** Untuk bukti contoh: nama ilustrasi SVG pengganti foto. */
    ilustrasi: text("ilustrasi"),
    /** Migrasi 0007: foto kasus contoh asli sebagai berkas statis, misalnya "/kasus-asli/tutup-botol-hilang-b1.webp". */
    berkasStatis: text("berkas_statis"),
    teksResi: text("teks_resi"),
    tipeKonten: text("tipe_konten"),
    ukuranByte: integer("ukuran_byte"),
    judul: text("judul").notNull(),
    keterangan: text("keterangan"),
    peran: peranBuktiEnum("peran"),
    kualitas: kualitasBuktiEnum("kualitas"),
    sumber: sumberBuktiEnum("sumber").notNull().default("seller"),
    alasanTolak: text("alasan_tolak"),
    dibuatPada: dibuatPada(),
    disahkanPada: waktu("disahkan_pada"),
  },
  (t) => [
    unique("bukti_kasus_nomor_uq").on(t.kasusId, t.nomor),
    index("bukti_kasus_status_idx").on(t.kasusId, t.status),
    check("bukti_nomor_cek", sql`${t.nomor} IS NULL OR ${t.nomor} >= 1`),
    check(
      "bukti_sah_cek",
      sql`(${t.status} = 'sah') = (${t.nomor} IS NOT NULL)
        AND (${t.status} <> 'sah' OR ${t.kunciObjek} IS NOT NULL OR ${t.ilustrasi} IS NOT NULL OR ${t.berkasStatis} IS NOT NULL)`,
    ),
    check(
      "bukti_berkas_statis_cek",
      sql`${t.berkasStatis} IS NULL
        OR (${t.berkasStatis} ~ '^/kasus-asli/[a-z0-9-]{1,40}\\.webp$' AND ${t.kunciObjek} IS NULL AND ${t.kunciSementara} IS NULL)`,
    ),
    check("bukti_ukuran_cek", sql`${t.ukuranByte} IS NULL OR ${t.ukuranByte} > 0`),
  ],
);

// ---------- Pemeriksaan (hasil agen) ----------

export const pemeriksaan = pgTable(
  "pemeriksaan",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kasusId: uuid("kasus_id")
      .notNull()
      .references(() => kasus.id, { onDelete: "cascade" }),
    /** NULL = hasil contoh bersama yang terlihat oleh semua pengunjung. */
    sesiId: uuid("sesi_id").references(() => sesi.id, { onDelete: "cascade" }),
    sumber: sumberPemeriksaanEnum("sumber").notNull(),
    /** Model agen (Koordinator) yang benar-benar dipakai. */
    model: text("model"),
    /** Model pembaca foto yang benar-benar dipakai. */
    modelFoto: text("model_foto"),
    status: statusPemeriksaanEnum("status").notNull().default("menunggu"),
    kekuatan: kekuatanEnum("kekuatan"),
    alasan: text("alasan"),
    buktiKurang: text("bukti_kurang")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    kodeGalat: text("kode_galat"),
    /** Arah temuan terhadap alasan banding seller, dari model. Kekuatan tetap dihitung kode. */
    arahTemuan: arahTemuanEnum("arah_temuan"),
    /** Pengamatan foto yang sudah lolos validasi Zod (termasuk usulan foto tambahan). */
    pengamatanFoto: jsonb("pengamatan_foto"),
    /** Waktu seller menyetujui teks pengiriman data ke layanan AI Google. */
    persetujuanAiPada: waktu("persetujuan_ai_pada"),
    /** Semua permintaan ke Google, termasuk coba ulang. Kode membatasi 6; DB mengizinkan 12 untuk tahap 4. */
    jumlahPanggilan: integer("jumlah_panggilan").notNull().default(0),
    revisiRencana: integer("revisi_rencana").notNull().default(0),
    /** Kekuatan dari Koordinator (tahap 3). Kolom kekuatan = kekuatan akhir, tidak pernah lebih tinggi dari ini. */
    kekuatanKoordinator: kekuatanEnum("kekuatan_koordinator"),
    /** Tahap Pembela dan Penguji, terpisah dari status Koordinator. */
    statusArgumen: statusArgumenEnum("status_argumen").notNull().default("belum"),
    kodeGalatArgumen: text("kode_galat_argumen"),
    /** Catatan Pembela. Terisi = Pembela sudah selesai (juga saat tidak ada argumen). */
    catatanPembela: text("catatan_pembela"),
    /** Penjelasan risiko dari Penguji. */
    risikoPenguji: text("risiko_penguji"),
    /** Permintaan ulangan (coba ulang, perbaikan format, revisi rencana). Maks 2, ditambah 2 saat dilanjutkan. */
    jumlahUlangan: integer("jumlah_ulangan").notNull().default(0),
    /** Berapa kali uji argumen dilanjutkan pada baris ini. Maks 1. */
    lanjutan: integer("lanjutan").notNull().default(0),
    /**
     * Migrasi 0006: baris ini adalah lanjutan pemeriksaan (tanpa membaca foto ulang) dari pemeriksaan gagal ini.
     * Indeks unik: setiap pemeriksaan paling banyak punya satu lanjutan pemeriksaan. Baris lanjutan sendiri tidak bisa
     * dilanjutkan lagi sebagai pemeriksaan (diperiksa kode), tetapi uji argumennya boleh dilanjutkan sekali (kolom lanjutan).
     */
    lanjutanDari: uuid("lanjutan_dari").references((): AnyPgColumn => pemeriksaan.id, { onDelete: "cascade" }),
    /**
     * Migrasi 0007: hasil AI asli yang disalin ke kasus contoh (tanpa sesi, selesai). Hanya bisa dibaca; tidak pernah
     * dijalankan, dilanjutkan, atau diubah oleh aplikasi.
     */
    hasilContohAsli: boolean("hasil_contoh_asli").notNull().default(false),
    dibuatPada: dibuatPada(),
    dimulaiPada: waktu("dimulai_pada"),
    /** Detak: diperbarui setiap langkah. Berjalan tanpa detak lebih dari 5 menit ditandai gagal. */
    diperbaruiPada: waktu("diperbarui_pada").notNull().defaultNow(),
    selesaiPada: waktu("selesai_pada"),
  },
  (t) => [
    index("pemeriksaan_kasus_sesi_idx").on(t.kasusId, t.sesiId, t.dibuatPada.desc()),
    // Satu sesi hanya boleh punya satu pemeriksaan aktif per kasus.
    uniqueIndex("pemeriksaan_aktif_uq")
      .on(t.kasusId, t.sesiId)
      .where(sql`${t.status} IN ('menunggu', 'berjalan')`),
    check(
      "pemeriksaan_selesai_cek",
      sql`${t.status} <> 'selesai' OR (${t.kekuatan} IS NOT NULL AND ${t.alasan} IS NOT NULL AND ${t.selesaiPada} IS NOT NULL)`,
    ),
    check("pemeriksaan_gagal_cek", sql`${t.status} <> 'gagal' OR ${t.kodeGalat} IS NOT NULL`),
    index("pemeriksaan_aktif_detak_idx")
      .on(t.diperbaruiPada)
      .where(sql`${t.status} IN ('menunggu', 'berjalan')`),
    check("pemeriksaan_panggilan_cek", sql`${t.jumlahPanggilan} BETWEEN 0 AND 12`),
    check("pemeriksaan_revisi_cek", sql`${t.revisiRencana} BETWEEN 0 AND 1`),
    check("pemeriksaan_argumen_gagal_cek", sql`${t.statusArgumen} <> 'gagal' OR ${t.kodeGalatArgumen} IS NOT NULL`),
    check("pemeriksaan_ulangan_cek", sql`${t.jumlahUlangan} BETWEEN 0 AND 4`),
    check("pemeriksaan_lanjutan_cek", sql`${t.lanjutan} BETWEEN 0 AND 1`),
    uniqueIndex("pemeriksaan_lanjutan_dari_uq").on(t.lanjutanDari).where(sql`${t.lanjutanDari} IS NOT NULL`),
    check("pemeriksaan_lanjutan_dari_cek", sql`${t.lanjutanDari} IS NULL OR ${t.lanjutanDari} <> ${t.id}`),
    // Kasus contoh tidak bisa diperiksa AI: pemeriksaan AI selalu milik sesi.
    check("pemeriksaan_ai_sesi_cek", sql`${t.sumber} <> 'ai' OR ${t.sesiId} IS NOT NULL OR ${t.hasilContohAsli}`),
    check(
      "pemeriksaan_contoh_asli_cek",
      sql`NOT ${t.hasilContohAsli}
        OR (${t.sumber} = 'ai' AND ${t.sesiId} IS NULL AND ${t.status} = 'selesai' AND ${t.statusArgumen} = 'selesai')`,
    ),
    // Pemeriksaan AI butuh persetujuan seller. Di migrasi 0002 dipasang NOT VALID agar 2 baris uji tahap 2
    // tanpa persetujuan dibiarkan apa adanya; pengecualian 'gagal' membuat baris itu tetap bisa ditandai gagal.
    check(
      "pemeriksaan_ai_persetujuan_cek",
      sql`${t.sumber} <> 'ai' OR ${t.status} = 'gagal' OR ${t.persetujuanAiPada} IS NOT NULL`,
    ),
    check(
      "pemeriksaan_ai_selesai_cek",
      sql`${t.sumber} <> 'ai' OR ${t.status} <> 'selesai' OR (${t.arahTemuan} IS NOT NULL AND ${t.modelFoto} IS NOT NULL)`,
    ),
  ],
);

export const langkahAgen = pgTable(
  "langkah_agen",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    pemeriksaanId: uuid("pemeriksaan_id")
      .notNull()
      .references(() => pemeriksaan.id, { onDelete: "cascade" }),
    urutan: integer("urutan").notNull(),
    judul: text("judul").notNull(),
    /** Boleh NULL selama langkah belum selesai. */
    hasil: text("hasil"),
    status: statusLangkahEnum("status").notNull().default("menunggu"),
    /** Nama alat (susun_rencana, ambil_pesanan, cari_kebijakan, periksa_foto, nilai_syarat). NULL untuk contoh. */
    alat: text("alat"),
    dimulaiPada: waktu("dimulai_pada"),
    /** Waktu langkah selesai. */
    waktu: waktu("waktu"),
  },
  (t) => [
    unique("langkah_agen_pemeriksaan_urutan_uq").on(t.pemeriksaanId, t.urutan),
    check(
      "langkah_agen_selesai_cek",
      sql`${t.status} <> 'selesai' OR (${t.hasil} IS NOT NULL AND ${t.waktu} IS NOT NULL)`,
    ),
  ],
);

export const hasilSyarat = pgTable(
  "hasil_syarat",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    pemeriksaanId: uuid("pemeriksaan_id")
      .notNull()
      .references(() => pemeriksaan.id, { onDelete: "cascade" }),
    idSyarat: text("id_syarat").notNull(),
    status: statusSyaratEnum("status").notNull(),
    catatan: text("catatan").notNull(),
  },
  (t) => [unique("hasil_syarat_pemeriksaan_syarat_uq").on(t.pemeriksaanId, t.idSyarat)],
);

export const hasilSyaratBukti = pgTable(
  "hasil_syarat_bukti",
  {
    hasilSyaratId: uuid("hasil_syarat_id")
      .notNull()
      .references(() => hasilSyarat.id, { onDelete: "cascade" }),
    buktiId: uuid("bukti_id")
      .notNull()
      .references(() => bukti.id, { onDelete: "cascade" }),
  },
  (t) => [
    primaryKey({ name: "hasil_syarat_bukti_pk", columns: [t.hasilSyaratId, t.buktiId] }),
    index("hasil_syarat_bukti_bukti_idx").on(t.buktiId),
  ],
);

export const argumen = pgTable(
  "argumen",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    pemeriksaanId: uuid("pemeriksaan_id")
      .notNull()
      .references(() => pemeriksaan.id, { onDelete: "cascade" }),
    /** P1, P2, ...; bantahan Penguji memakai kode yang sama dengan argumen yang dibantah. */
    kode: text("kode").notNull(),
    pihak: pihakArgumenEnum("pihak").notNull(),
    isi: text("isi").notNull(),
    urutan: integer("urutan").notNull(),
    /** Status uji dari Penguji. Hanya untuk baris Penguji; NULL untuk contoh lama. */
    statusUji: statusUjiEnum("status_uji"),
    /** Kode syarat Shopee yang belum terpenuhi, dirujuk Penguji sebagai bukti yang tidak ada. */
    syaratKurang: text("syarat_kurang")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
  },
  (t) => [
    check("argumen_status_uji_cek", sql`${t.statusUji} IS NULL OR ${t.pihak} = 'penguji'`),
    check("argumen_syarat_kurang_cek", sql`${t.pihak} = 'penguji' OR cardinality(${t.syaratKurang}) = 0`),
    unique("argumen_pemeriksaan_urutan_uq").on(t.pemeriksaanId, t.urutan),
    unique("argumen_pemeriksaan_kode_pihak_uq").on(t.pemeriksaanId, t.kode, t.pihak),
  ],
);

export const argumenBukti = pgTable(
  "argumen_bukti",
  {
    argumenId: uuid("argumen_id")
      .notNull()
      .references(() => argumen.id, { onDelete: "cascade" }),
    buktiId: uuid("bukti_id")
      .notNull()
      .references(() => bukti.id, { onDelete: "cascade" }),
    urutan: integer("urutan").notNull(),
  },
  (t) => [
    primaryKey({ name: "argumen_bukti_pk", columns: [t.argumenId, t.buktiId] }),
    index("argumen_bukti_bukti_idx").on(t.buktiId),
  ],
);

// ---------- Hasil pembacaan foto (tahap 3) ----------

export const temuanFoto = pgTable(
  "temuan_foto",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    pemeriksaanId: uuid("pemeriksaan_id")
      .notNull()
      .references(() => pemeriksaan.id, { onDelete: "cascade" }),
    buktiId: uuid("bukti_id")
      .notNull()
      .references(() => bukti.id, { onDelete: "cascade" }),
    kualitas: kualitasFotoEnum("kualitas").notNull(),
    terlihat: text("terlihat").notNull(),
    tidakPasti: text("tidak_pasti").notNull(),
  },
  (t) => [
    unique("temuan_foto_pemeriksaan_bukti_uq").on(t.pemeriksaanId, t.buktiId),
    index("temuan_foto_bukti_idx").on(t.buktiId),
  ],
);

export const perbandinganFoto = pgTable(
  "perbandingan_foto",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    pemeriksaanId: uuid("pemeriksaan_id")
      .notNull()
      .references(() => pemeriksaan.id, { onDelete: "cascade" }),
    urutan: integer("urutan").notNull(),
    jenis: jenisBandingEnum("jenis").notNull(),
    hal: text("hal").notNull(),
    hasil: hasilBandingEnum("hasil").notNull(),
    buktiAwalId: uuid("bukti_awal_id").references(() => bukti.id, { onDelete: "cascade" }),
    /** NULL boleh: perbandingan jumlah bisa memakai foto packing dan jumlah pesanan tanpa foto retur. */
    buktiReturId: uuid("bukti_retur_id").references(() => bukti.id, { onDelete: "cascade" }),
    keterangan: text("keterangan").notNull(),
  },
  (t) => [
    unique("perbandingan_foto_pemeriksaan_urutan_uq").on(t.pemeriksaanId, t.urutan),
    check("perbandingan_foto_bukti_cek", sql`${t.buktiAwalId} IS NOT NULL OR ${t.buktiReturId} IS NOT NULL`),
    index("perbandingan_foto_bukti_awal_idx").on(t.buktiAwalId),
    index("perbandingan_foto_bukti_retur_idx").on(t.buktiReturId),
  ],
);

// ---------- Panggilan dan kuota model (tahap 3) ----------

/** Satu baris per permintaan ke Google, termasuk coba ulang. Tanpa isi foto, chat, atau jawaban. */
export const panggilanModel = pgTable(
  "panggilan_model",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    pemeriksaanId: uuid("pemeriksaan_id")
      .notNull()
      .references(() => pemeriksaan.id, { onDelete: "cascade" }),
    urutan: integer("urutan").notNull(),
    peran: peranPanggilanEnum("peran").notNull(),
    /** Model yang diminta. */
    model: text("model").notNull(),
    /** Model yang dilaporkan Google; NULL jika tidak ada jawaban. */
    modelDipakai: text("model_dipakai"),
    /** NULL jika berhasil. Contoh: 429, 503, batas_waktu, jaringan. */
    galat: text("galat"),
    lamaMs: integer("lama_ms").notNull(),
    tokenMasuk: integer("token_masuk").notNull().default(0),
    tokenKeluar: integer("token_keluar").notNull().default(0),
    tokenPikir: integer("token_pikir").notNull().default(0),
    dibuatPada: dibuatPada(),
  },
  (t) => [
    unique("panggilan_model_pemeriksaan_urutan_uq").on(t.pemeriksaanId, t.urutan),
    check("panggilan_model_urutan_cek", sql`${t.urutan} BETWEEN 1 AND 12`),
    check(
      "panggilan_model_angka_cek",
      sql`${t.lamaMs} >= 0 AND ${t.tokenMasuk} >= 0 AND ${t.tokenKeluar} >= 0 AND ${t.tokenPikir} >= 0`,
    ),
  ],
);

/**
 * Pemakaian harian per model, ditambah secara atomik (INSERT ... ON CONFLICT DO UPDATE ... WHERE jumlah < batas).
 * tanggal = tanggal di zona America/Los_Angeles, mengikuti waktu reset kuota Google (tengah malam Pasifik).
 */
export const pemakaianModelHarian = pgTable(
  "pemakaian_model_harian",
  {
    model: text("model").notNull(),
    tanggal: date("tanggal", { mode: "string" }).notNull(),
    jumlahPermintaan: integer("jumlah_permintaan").notNull().default(0),
    diperbaruiPada: waktu("diperbarui_pada").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ name: "pemakaian_model_harian_pk", columns: [t.model, t.tanggal] }),
    check("pemakaian_model_harian_cek", sql`${t.jumlahPermintaan} >= 0`),
  ],
);

/** Pembatas permintaan per menit untuk semua pengunjung: satu baris per model, jendela tetap 60 detik. */
export const pembatasModelMenit = pgTable(
  "pembatas_model_menit",
  {
    model: text("model").primaryKey(),
    jendelaMulai: waktu("jendela_mulai").notNull(),
    jumlah: integer("jumlah").notNull().default(0),
  },
  (t) => [check("pembatas_model_menit_cek", sql`${t.jumlah} >= 0`)],
);

/** Jumlah pemeriksaan AI yang dimulai per sesi per tanggal Pasifik. Batas 3. */
export const kuotaPemeriksaanSesi = pgTable(
  "kuota_pemeriksaan_sesi",
  {
    sesiId: uuid("sesi_id")
      .notNull()
      .references(() => sesi.id, { onDelete: "cascade" }),
    tanggal: date("tanggal", { mode: "string" }).notNull(),
    jumlah: integer("jumlah").notNull().default(0),
  },
  (t) => [
    primaryKey({ name: "kuota_pemeriksaan_sesi_pk", columns: [t.sesiId, t.tanggal] }),
    check("kuota_pemeriksaan_sesi_cek", sql`${t.jumlah} >= 0`),
  ],
);

/** Jumlah pemeriksaan AI yang dimulai oleh semua pengunjung per tanggal Pasifik. Batas dapat diatur (50). */
export const kuotaPemeriksaanGlobal = pgTable(
  "kuota_pemeriksaan_global",
  {
    tanggal: date("tanggal", { mode: "string" }).primaryKey(),
    jumlah: integer("jumlah").notNull().default(0),
  },
  (t) => [check("kuota_pemeriksaan_global_cek", sql`${t.jumlah} >= 0`)],
);

// ---------- Keputusan seller (hanya ditambah) ----------

export const keputusan = pgTable(
  "keputusan",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    pemeriksaanId: uuid("pemeriksaan_id")
      .notNull()
      .references(() => pemeriksaan.id, { onDelete: "cascade" }),
    sesiId: uuid("sesi_id")
      .notNull()
      .references(() => sesi.id, { onDelete: "cascade" }),
    aksi: aksiKeputusanEnum("aksi").notNull(),
    kekuatanSeller: kekuatanEnum("kekuatan_seller"),
    catatan: text("catatan"),
    /** Kunci dari browser per kiriman formulir: kiriman ganda dengan kunci sama tidak membuat baris baru. */
    kunciPermintaan: uuid("kunci_permintaan"),
    dibuatPada: dibuatPada(),
  },
  (t) => [
    index("keputusan_sesi_pemeriksaan_idx").on(t.sesiId, t.pemeriksaanId, t.dibuatPada.desc()),
    index("keputusan_pemeriksaan_idx").on(t.pemeriksaanId),
    check(
      "keputusan_ubah_cek",
      sql`(${t.aksi} = 'ubah') = (${t.kekuatanSeller} IS NOT NULL)`,
    ),
    uniqueIndex("keputusan_kunci_permintaan_uq")
      .on(t.sesiId, t.kunciPermintaan)
      .where(sql`${t.kunciPermintaan} IS NOT NULL`),
  ],
);

/**
 * Argumen Pembela pada saat seller menyetujui (hanya ditambah; UPDATE ditolak trigger).
 * teks_ai disalin dari server, teks_seller NULL berarti seller memakai teks AI apa adanya.
 */
export const keputusanArgumen = pgTable(
  "keputusan_argumen",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    keputusanId: uuid("keputusan_id")
      .notNull()
      .references(() => keputusan.id, { onDelete: "cascade" }),
    argumenId: uuid("argumen_id").references(() => argumen.id, { onDelete: "cascade" }),
    kode: text("kode").notNull(),
    urutan: integer("urutan").notNull(),
    dipakai: boolean("dipakai").notNull(),
    teksAi: text("teks_ai").notNull(),
    teksSeller: text("teks_seller"),
    dibuatPada: dibuatPada(),
  },
  (t) => [
    unique("keputusan_argumen_urutan_uq").on(t.keputusanId, t.urutan),
    check(
      "keputusan_argumen_teks_cek",
      sql`${t.teksSeller} IS NULL OR char_length(${t.teksSeller}) BETWEEN 1 AND 400`,
    ),
    index("keputusan_argumen_keputusan_idx").on(t.keputusanId),
  ],
);

// ---------- Log aktivitas (hanya ditambah; UPDATE ditolak trigger) ----------

export const logAktivitas = pgTable(
  "log_aktivitas",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    kasusId: uuid("kasus_id")
      .notNull()
      .references(() => kasus.id, { onDelete: "cascade" }),
    /** NULL = log contoh bersama yang terlihat oleh semua pengunjung. */
    sesiId: uuid("sesi_id").references(() => sesi.id, { onDelete: "cascade" }),
    pemeriksaanId: uuid("pemeriksaan_id").references(() => pemeriksaan.id, {
      onDelete: "cascade",
    }),
    pelaku: pelakuEnum("pelaku").notNull(),
    aksi: text("aksi").notNull(),
    dibuatPada: dibuatPada(),
  },
  (t) => [
    index("log_sesi_dibuat_idx").on(t.sesiId, t.dibuatPada.desc()),
    index("log_kasus_idx").on(t.kasusId),
    index("log_pemeriksaan_idx").on(t.pemeriksaanId),
  ],
);

// ---------- Log pembersihan (migrasi 0006; hanya ditambah: UPDATE, DELETE, dan TRUNCATE ditolak trigger) ----------

/**
 * Satu baris per putaran pembersihan (cron, manual, atau pembersihan kecil saat kasus dibuat). Hanya angka dan kode:
 * tanpa data kasus, sesi, atau nomor pesanan. Gagal mencatat tidak menggagalkan pembersihan.
 */
export const logPembersihan = pgTable(
  "log_pembersihan",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
    dijalankanPada: waktu("dijalankan_pada").notNull().defaultNow(),
    sumber: text("sumber").notNull(),
    /** Jadwal cron dari header x-vercel-cron-schedule, misalnya "0 4 * * *". */
    jadwal: text("jadwal"),
    kasus: integer("kasus"),
    objekFoto: integer("objek_foto"),
    /** Kode galat atau alasan tolak, misalnya gagal_storage atau ditolak_kunci_salah. */
    kodeGalat: text("kode_galat"),
  },
  (t) => [
    index("log_pembersihan_waktu_idx").on(t.dijalankanPada.desc()),
    check("log_pembersihan_sumber_cek", sql`${t.sumber} IN ('cron', 'manual', 'kasus_baru')`),
    check("log_pembersihan_jadwal_cek", sql`${t.jadwal} IS NULL OR ${t.jadwal} ~ '^[0-9*/,\\- ]{1,40}$'`),
    check("log_pembersihan_kode_cek", sql`${t.kodeGalat} IS NULL OR ${t.kodeGalat} ~ '^[a-z0-9_]{1,60}$'`),
    check(
      "log_pembersihan_angka_cek",
      sql`(${t.kasus} IS NULL OR ${t.kasus} >= 0) AND (${t.objekFoto} IS NULL OR ${t.objekFoto} >= 0)`,
    ),
    check(
      "log_pembersihan_isi_cek",
      sql`${t.kodeGalat} IS NOT NULL OR (${t.kasus} IS NOT NULL AND ${t.objekFoto} IS NOT NULL)`,
    ),
  ],
);
