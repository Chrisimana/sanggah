import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Skema database Sanggah (tahap 2).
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
    dikirimPada: waktu("dikirim_pada"),
    returDiajukanPada: waktu("retur_diajukan_pada"),
    paketReturDiterimaPada: waktu("paket_retur_diterima_pada"),
    /** Diisi seller dari Seller Centre. Tidak dihitung otomatis. */
    batasBanding: waktu("batas_banding").notNull(),
    konfirmasiSimulasiPada: waktu("konfirmasi_simulasi_pada"),
    dibuatPada: dibuatPada(),
    /** dibuat_pada + 24 jam untuk kasus pengunjung; NULL untuk kasus contoh. */
    kedaluwarsaPada: waktu("kedaluwarsa_pada"),
  },
  (t) => [
    index("kasus_sesi_dibuat_idx").on(t.sesiId, t.dibuatPada),
    index("kasus_kedaluwarsa_idx").on(t.kedaluwarsaPada).where(sql`NOT ${t.contoh}`),
    check(
      "kasus_pemilik_cek",
      sql`(${t.contoh} AND ${t.sesiId} IS NULL AND ${t.kedaluwarsaPada} IS NULL AND ${t.slug} IS NOT NULL)
        OR (NOT ${t.contoh} AND ${t.sesiId} IS NOT NULL AND ${t.kedaluwarsaPada} IS NOT NULL AND ${t.konfirmasiSimulasiPada} IS NOT NULL)`,
    ),
    check("kasus_jumlah_cek", sql`${t.jumlah} > 0`),
    check("kasus_harga_cek", sql`${t.harga} IS NULL OR ${t.harga} >= 0`),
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
        AND (${t.status} <> 'sah' OR ${t.kunciObjek} IS NOT NULL OR ${t.ilustrasi} IS NOT NULL)`,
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
    model: text("model"),
    status: statusPemeriksaanEnum("status").notNull().default("menunggu"),
    kekuatan: kekuatanEnum("kekuatan"),
    alasan: text("alasan"),
    buktiKurang: text("bukti_kurang")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    kodeGalat: text("kode_galat"),
    dibuatPada: dibuatPada(),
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
  },
  (t) => [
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
    dibuatPada: dibuatPada(),
  },
  (t) => [
    index("keputusan_sesi_pemeriksaan_idx").on(t.sesiId, t.pemeriksaanId, t.dibuatPada.desc()),
    index("keputusan_pemeriksaan_idx").on(t.pemeriksaanId),
    check(
      "keputusan_ubah_cek",
      sql`(${t.aksi} = 'ubah') = (${t.kekuatanSeller} IS NOT NULL)`,
    ),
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
