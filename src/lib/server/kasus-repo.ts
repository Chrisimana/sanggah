import "server-only";
import { rapikanAlasanLama, teksBuktiKurang } from "@/lib/agen/syarat";
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, or, sql, type SQL } from "drizzle-orm";
import { ambilDb, schema } from "@/db/klien";
import {
  dariDbJenis,
  dariDbKekuatan,
  dariDbStatusLangkah,
  dariDbStatusPemeriksaan,
  dariDbStatusSyarat,
} from "@/db/peta";
import type {
  Argumen,
  CatatanRiwayat,
  IdBukti,
  IdentitasBarangTampil,
  IdSyarat,
  InfoPersetujuan,
  Kasus,
  KategoriRetur,
  Kekuatan,
  Pemeriksaan,
  RiwayatKasus,
  StatusKasus,
  SyaratBukti,
} from "@/lib/types";
import { tandaiMacet } from "./macet";
import { argumenKeputusan, keadaanKeputusan, keKeputusan, syaratPemeriksaanTerlihat } from "./keputusan-repo";
import { hitungStatusKasus } from "@/lib/keputusan";
import { pisahIsiBantahan } from "@/lib/isi-bantahan";
import { urlBaca } from "./storage";
import { adalahModelCadangan, batasPemeriksaanDariEnv } from "@/lib/agen/konfigurasi";
import { hitungIdentitas, skemaIdentitasTersimpan, tandaiKlaim } from "@/lib/agen/periksa-foto";
import { modeAiTiruan } from "@/lib/agen/klien-tiruan";
import { bisaLanjutkanArgumen, bisaLanjutkanPemeriksaan } from "@/lib/status-pemeriksaan";
import { susunCatatanRiwayat } from "@/lib/riwayat";
import { kasusAsliDariSlug } from "@/data/kasus-asli";
import { WAKTU_SIMULASI } from "@/lib/waktu";
import { MAKS_KASUS_PER_SESI } from "./batas-kasus";
import type { InfoHasilAsli, JenisContoh } from "@/lib/types";

/**
 * Semua pembacaan kasus melewati syarat visibilitas di bawah:
 * kasus contoh terlihat oleh semua; kasus pengunjung hanya oleh sesinya dan selama belum kedaluwarsa.
 * Pemeriksaan: hasil contoh bersama (sesi_id NULL) atau milik sesi sendiri.
 */

export const MAKS_FOTO = 6;
export { MAKS_KASUS_AKTIF_GLOBAL, MAKS_KASUS_PER_SESI, UMUR_KASUS_JAM } from "./batas-kasus";
/** Reservasi unggah yang belum dikonfirmasi tetap dihitung selama ini. */
export const UMUR_RESERVASI_MENIT = 60;

const POLA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const { kasus, bukti, pemeriksaan } = schema;

export function syaratKasusTerlihat(sesiId: string | null): SQL {
  if (!sesiId) return eq(kasus.contoh, true);
  return or(
    eq(kasus.contoh, true),
    and(eq(kasus.sesiId, sesiId), gt(kasus.kedaluwarsaPada, sql`now()`)),
  )!;
}

export const syaratSlotTerpakai = sql`(${bukti.status} = 'sah' OR (${bukti.status} = 'menunggu_unggah' AND ${bukti.dibuatPada} > now() - make_interval(mins => ${UMUR_RESERVASI_MENIT})))`;

const iso = (d: Date | null) => (d ? d.toISOString() : null);

export function idAlamat(k: { id: string; slug: string | null }) {
  return k.slug ?? k.id;
}

/** Status kasus, keputusan, dan persetujuan untuk satu sesi. */
async function keadaanTampil(sesiId: string | null, kasusId: string) {
  const kd = await keadaanKeputusan(ambilDb(), sesiId, kasusId);
  const status = hitungStatusKasus({
    terbaru: kd.terbaru,
    acuan: kd.acuan,
    aktif: kd.aktif,
    persetujuanUsang: !!kd.persetujuan?.usang,
  });
  return { kd, status };
}

export interface RingkasanKasus {
  id: string;
  contoh: boolean;
  jenisContoh: JenisContoh | null;
  /** Kasus contoh: acuan sisa waktu banding (jam simulasi, atau waktu pemeriksaan asli selesai). */
  waktuAcuan: string | null;
  judul: string;
  nomorPesanan: string;
  kategori: KategoriRetur;
  batasBanding: string;
  kedaluwarsaPada: string | null;
  jumlahBukti: number;
  buktiPertama: Kasus["bukti"][number] | null;
  kekuatan: Kekuatan | null;
  status: StatusKasus;
}

export async function daftarKasusUntuk(sesiId: string | null): Promise<RingkasanKasus[]> {
  const db = ambilDb();
  const daftar = await db
    .select()
    .from(kasus)
    .where(syaratKasusTerlihat(sesiId))
    .orderBy(desc(kasus.contoh), asc(kasus.batasBanding));
  const ids = daftar.map((k) => k.id);
  if (ids.length === 0) return [];

  const semuaBukti = await db
    .select()
    .from(bukti)
    .where(and(inArray(bukti.kasusId, ids), eq(bukti.status, "sah")))
    .orderBy(asc(bukti.nomor));
  return Promise.all(
    daftar.map(async (k) => {
      const milik = semuaBukti.filter((b) => b.kasusId === k.id);
      const { kd, status } = await keadaanTampil(sesiId, k.id);
      const p = kd.acuan ?? kd.terbaru;
      const pertama = milik[0];
      return {
        id: idAlamat(k),
        contoh: k.contoh,
        jenisContoh: k.jenisContoh,
        waktuAcuan: waktuAcuanContoh(k, p),
        judul: k.judul,
        nomorPesanan: k.nomorPesanan,
        kategori: k.aturanId as KategoriRetur,
        batasBanding: k.batasBanding.toISOString(),
        kedaluwarsaPada: iso(k.kedaluwarsaPada),
        jumlahBukti: milik.length,
        buktiPertama: pertama ? await keBukti(pertama) : null,
        kekuatan: p ? dariDbKekuatan(p.kekuatan) : null,
        status,
      };
    }),
  );
}

/**
 * Acuan sisa waktu banding kasus contoh: jam simulasi tetap, atau waktu pemeriksaan asli selesai (kasus contoh asli).
 * NULL untuk kasus pengunjung (memakai jam server).
 */
function waktuAcuanContoh(
  k: typeof kasus.$inferSelect,
  p: Pick<typeof pemeriksaan.$inferSelect, "hasilContohAsli" | "selesaiPada"> | null | undefined,
): string | null {
  if (!k.contoh) return null;
  if (k.jenisContoh === "asli") return p?.hasilContohAsli && p.selesaiPada ? p.selesaiPada.toISOString() : null;
  return WAKTU_SIMULASI;
}

async function keBukti(b: typeof bukti.$inferSelect, milik = false): Promise<Kasus["bukti"][number]> {
  return {
    id: `B${b.nomor}` as IdBukti,
    judul: b.judul,
    keterangan: b.keterangan ?? b.judul,
    jenis: dariDbJenis(b.jenis),
    peran: b.peran,
    kualitas: b.kualitas === "buram" ? "Buram" : b.kualitas === "jelas" ? "Jelas" : null,
    sumber: b.sumber === "pembeli" ? "Pembeli" : "Seller",
    ilustrasi: (b.ilustrasi as Kasus["bukti"][number]["ilustrasi"]) ?? undefined,
    teksResi: b.teksResi ?? undefined,
    // Foto kasus contoh asli: berkas statis tetap (bukan URL bertanda tangan).
    url: b.kunciObjek ? await urlBaca(b.kunciObjek) : (b.berkasStatis ?? undefined),
    uuid: milik ? b.id : undefined,
  };
}

/** Cari baris kasus yang terlihat oleh sesi. Mengembalikan null jika tidak ada atau bukan haknya. */
export async function cariBarisKasus(sesiId: string | null, alamat: string) {
  const kunci = POLA_UUID.test(alamat) ? eq(kasus.id, alamat) : eq(kasus.slug, alamat);
  const [k] = await ambilDb()
    .select()
    .from(kasus)
    .where(and(kunci, syaratKasusTerlihat(sesiId)))
    .limit(1);
  return k ?? null;
}

export async function ambilKasusUntuk(sesiId: string | null, alamat: string): Promise<Kasus | null> {
  if (alamat.length > 64) return null;
  const k = await cariBarisKasus(sesiId, alamat);
  if (!k) return null;
  if (!k.contoh && sesiId) await tandaiMacet(k.id);
  const db = ambilDb();

  const [barisBukti, chat, slot, { kd, status }, [adaAi]] = await Promise.all([
    db.select().from(bukti).where(and(eq(bukti.kasusId, k.id), eq(bukti.status, "sah"))).orderBy(asc(bukti.nomor)),
    db.select().from(schema.pesanChat).where(eq(schema.pesanChat.kasusId, k.id)).orderBy(asc(schema.pesanChat.urutan)),
    k.contoh
      ? Promise.resolve([{ n: MAKS_FOTO }])
      : db
          .select({ n: sql<number>`count(*)::int` })
          .from(bukti)
          .where(and(eq(bukti.kasusId, k.id), syaratSlotTerpakai)),
    keadaanTampil(sesiId, k.id),
    // Pemeriksaan AI apa pun (juga yang gagal) mengunci foto lama.
    db
      .select({ id: pemeriksaan.id })
      .from(pemeriksaan)
      .where(and(eq(pemeriksaan.kasusId, k.id), eq(pemeriksaan.sumber, "ai")))
      .limit(1),
  ]);
  const milikSaya = !k.contoh && !!sesiId && k.sesiId === sesiId;
  // Kasus salinan: judul dan alamat kasus contoh sumbernya (kasus contoh terlihat oleh semua).
  const [sumberSalinan] = k.disalinDari
    ? await db
        .select({ id: kasus.id, slug: kasus.slug, judul: kasus.judul })
        .from(kasus)
        .where(and(eq(kasus.id, k.disalinDari), eq(kasus.contoh, true)))
        .limit(1)
    : [];

  const kodeBukti = new Map(barisBukti.map((b) => [b.id, `B${b.nomor}` as IdBukti]));
  // Hasil utama: pemeriksaan selesai terbaru. Pemeriksaan lebih baru yang berjalan atau gagal tampil terpisah.
  const utama = kd.acuan ?? kd.terbaru;
  const baru = kd.acuan && kd.terbaru && kd.terbaru.id !== kd.acuan.id ? kd.terbaru : null;
  const [hasil, hasilBaru] = await Promise.all([
    utama ? bangunPemeriksaan(utama, kodeBukti) : null,
    baru ? bangunPemeriksaan(baru, kodeBukti) : null,
  ]);
  const B = (n: number) => `B${n}` as IdBukti;
  const kepAktif = kd.aktif
    ? keKeputusan(kd.aktif, kd.aktif.aksi === "setujui" ? await argumenKeputusan(db, kd.aktif.id) : undefined)
    : null;
  const persetujuan: InfoPersetujuan | null = kd.persetujuan
    ? {
        keputusan: keKeputusan(kd.persetujuan.baris, kd.persetujuan.argumen),
        padaPemeriksaanIni: kd.persetujuan.padaAcuan,
        usang: kd.persetujuan.usang,
        sebab: kd.persetujuan.sebab,
        fotoBaru: kd.persetujuan.fotoBaru.map(B),
      }
    : null;

  return {
    id: idAlamat(k),
    uuid: k.id,
    contoh: k.contoh,
    nomorPesanan: k.nomorPesanan,
    judul: k.judul,
    kategori: k.aturanId as KategoriRetur,
    aturanVersi: k.aturanVersi,
    alasanPembeli: k.alasanPembeli,
    batasBanding: k.batasBanding.toISOString(),
    pesanan: {
      produk: k.produk,
      varian: k.varian,
      jumlah: k.jumlah,
      harga: k.harga,
      dikirim: iso(k.dikirimPada),
      returDiajukan: iso(k.returDiajukanPada),
      paketReturDiterima: iso(k.paketReturDiterimaPada),
      tuntutan: k.tuntutan,
    },
    bukti: await Promise.all(barisBukti.map((b) => keBukti(b, milikSaya))),
    chat: chat.map((c) => ({ dari: c.dari === "pembeli" ? "Pembeli" : "Seller", isi: c.isi, waktu: iso(c.dikirimPada) })),
    pemeriksaan: hasil,
    keputusan: kepAktif,
    pemeriksaanBaru: hasilBaru,
    penilaianSeller: dariDbKekuatan(kd.penilaianSeller),
    persetujuan,
    fotoBelumDiperiksa: kd.fotoBelumDiperiksa.map(B),
    status,
    kedaluwarsaPada: iso(k.kedaluwarsaPada),
    slotFotoTersisa: k.contoh ? 0 : Math.max(0, MAKS_FOTO - (slot[0]?.n ?? 0)),
    batasPeriksaHarian: batasPemeriksaanDariEnv(process.env).perSesi,
    klaimSeller: k.klaimSeller,
    fotoTerkunci: k.contoh || !!adaAi,
    aiTiruan: !k.contoh && modeAiTiruan(),
    jenisContoh: k.jenisContoh,
    waktuAcuan: waktuAcuanContoh(k, utama),
    infoAsli: k.jenisContoh === "asli" ? infoHasilAsli(k, utama) : null,
    disalinDari: sumberSalinan ? { id: idAlamat(sumberSalinan), judul: sumberSalinan.judul } : null,
  };
}

/** Tanggal, model, dan catatan tim untuk kasus contoh asli. NULL bila hasil aslinya belum ada. */
function infoHasilAsli(k: typeof kasus.$inferSelect, p: typeof pemeriksaan.$inferSelect | null | undefined): InfoHasilAsli | null {
  if (!p?.hasilContohAsli || !p.selesaiPada) return null;
  return {
    tanggal: p.selesaiPada.toISOString(),
    modelFoto: p.modelFoto,
    modelFotoCadangan: adalahModelCadangan(p.modelFoto),
    modelAgen: p.model,
    catatanTim: (k.slug && kasusAsliDariSlug(k.slug)?.catatanTim) || null,
  };
}

/** Bentuk tampilan satu pemeriksaan (langkah, syarat, argumen, temuan foto). */
export async function bangunPemeriksaan(
  p: typeof pemeriksaan.$inferSelect,
  kodeBukti: Map<string, IdBukti>,
): Promise<Pemeriksaan> {
  const db = ambilDb();
  const ai = p.sumber === "ai";
  const [langkah, syarat, syaratBukti, argumen, argumenBukti, temuan, banding] = await Promise.all([
    db.select().from(schema.langkahAgen).where(eq(schema.langkahAgen.pemeriksaanId, p.id)).orderBy(asc(schema.langkahAgen.urutan)),
    db.select().from(schema.hasilSyarat).where(eq(schema.hasilSyarat.pemeriksaanId, p.id)),
    db
      .select({ hasilSyaratId: schema.hasilSyaratBukti.hasilSyaratId, buktiId: schema.hasilSyaratBukti.buktiId })
      .from(schema.hasilSyaratBukti)
      .innerJoin(schema.hasilSyarat, eq(schema.hasilSyarat.id, schema.hasilSyaratBukti.hasilSyaratId))
      .where(eq(schema.hasilSyarat.pemeriksaanId, p.id)),
    db.select().from(schema.argumen).where(eq(schema.argumen.pemeriksaanId, p.id)).orderBy(asc(schema.argumen.urutan)),
    db
      .select({ argumenId: schema.argumenBukti.argumenId, buktiId: schema.argumenBukti.buktiId, urutan: schema.argumenBukti.urutan })
      .from(schema.argumenBukti)
      .innerJoin(schema.argumen, eq(schema.argumen.id, schema.argumenBukti.argumenId))
      .where(eq(schema.argumen.pemeriksaanId, p.id))
      .orderBy(asc(schema.argumenBukti.urutan)),
    ai ? db.select().from(schema.temuanFoto).where(eq(schema.temuanFoto.pemeriksaanId, p.id)) : Promise.resolve([]),
    ai
      ? db.select().from(schema.perbandinganFoto).where(eq(schema.perbandinganFoto.pemeriksaanId, p.id)).orderBy(asc(schema.perbandinganFoto.urutan))
      : Promise.resolve([]),
  ]);
  const kode1 = (id: string | null) => (id ? (kodeBukti.get(id) ?? null) : null);
  const kodeUntuk = (ids: string[]) => ids.map((id) => kodeBukti.get(id)).filter((x): x is IdBukti => !!x);
  return {
    id: p.id,
    sumber: p.sumber,
    status: dariDbStatusPemeriksaan(p.status),
    rencana: langkah.map((l) => ({
      urutan: l.urutan,
      judul: l.judul,
      hasil: l.hasil,
      status: dariDbStatusLangkah(l.status),
      waktu: iso(l.waktu),
      alat: l.alat,
    })),
    syarat: syarat.map(
      (s): SyaratBukti => ({
        idSyarat: s.idSyarat as IdSyarat,
        status: dariDbStatusSyarat(s.status),
        catatan: s.catatan,
        bukti: kodeUntuk(syaratBukti.filter((x) => x.hasilSyaratId === s.id).map((x) => x.buktiId)),
      }),
    ),
    argumen: argumen.map((a): Argumen => {
      const penguji = a.pihak === "penguji";
      const isi = penguji ? pisahIsiBantahan(a.isi) : null;
      return {
        id: a.kode,
        uuid: penguji ? undefined : a.id,
        pihak: penguji ? "Penguji" : "Pembela",
        isi: isi ? isi.penilaian : a.isi,
        celah: isi?.celah ?? null,
        keteranganSistem: isi?.keteranganSistem ?? null,
        bukti: kodeUntuk(argumenBukti.filter((x) => x.argumenId === a.id).map((x) => x.buktiId)),
        statusUji: a.statusUji,
        syaratKurang: a.syaratKurang as IdSyarat[],
      };
    }),
    kekuatan: dariDbKekuatan(p.kekuatan),
    alasan: p.alasan === null ? null : rapikanAlasanLama(p.alasan),
    buktiKurang: p.buktiKurang.map(teksBuktiKurang),
    selesaiPada: iso(p.selesaiPada),
    kodeGalat: p.kodeGalat,
    arah: p.arahTemuan,
    model: p.model,
    modelFoto: p.modelFoto,
    temuanFoto: temuan
      .map((t) => ({ bukti: kode1(t.buktiId), kualitas: t.kualitas, terlihat: t.terlihat, tidakPasti: t.tidakPasti }))
      .filter((t): t is Pemeriksaan["temuanFoto"][number] => t.bukti !== null)
      .sort((a, b) => Number(a.bukti.slice(1)) - Number(b.bukti.slice(1))),
    perbandingan: tandaiKlaim(
      banding.map((c) => ({
        jenis: c.jenis,
        hal: c.hal,
        hasil: c.hasil,
        buktiAwal: kode1(c.buktiAwalId),
        buktiRetur: kode1(c.buktiReturId),
        keterangan: c.keterangan,
      })),
      ai ? p.pengamatanFoto : null,
    ),
    identitas: ai ? identitasDari(p.pengamatanFoto) : null,
    modelFotoCadangan: ai && adalahModelCadangan(p.modelFoto),
    fotoTambahan: fotoTambahanDari(p.pengamatanFoto),
    statusArgumen: p.statusArgumen,
    kodeGalatArgumen: p.kodeGalatArgumen,
    kekuatanKoordinator: dariDbKekuatan(p.kekuatanKoordinator),
    catatanPembela: p.catatanPembela,
    risikoPenguji: p.risikoPenguji,
    lanjutan: p.lanjutan,
    bisaLanjutkan: bisaLanjutkanPemeriksaan(p),
    bisaLanjutkanArgumen: bisaLanjutkanArgumen(p),
    dariLanjutan: p.lanjutanDari !== null,
    detikBerjalan:
      p.sumber === "ai" && p.dimulaiPada && (p.status === "berjalan" || p.statusArgumen === "berjalan")
        ? Math.max(0, Math.floor((Date.now() - p.dimulaiPada.getTime()) / 1_000))
        : null,
  };
}

/** Usulan foto tambahan dari pengamatan foto yang tersimpan (sudah divalidasi Zod sebelum disimpan). */
/** Identitas barang dihitung ulang kode dari pengamatan tersimpan. Pengamatan lama tanpa penilaian identitas: NULL. */
function identitasDari(pengamatan: unknown): IdentitasBarangTampil | null {
  const r = skemaIdentitasTersimpan.safeParse(pengamatan);
  if (!r.success) return null;
  const i = hitungIdentitas(r.data);
  return i && { hasil: i.hasil, keterangan: i.keterangan, diabaikan: i.diabaikan };
}

function fotoTambahanDari(pengamatan: unknown): { permintaan: string; terkait: string }[] {
  const daftar = (pengamatan as { foto_tambahan?: unknown } | null)?.foto_tambahan;
  if (!Array.isArray(daftar)) return [];
  return daftar
    .filter((x): x is { permintaan: string; terkait: string } => typeof x?.permintaan === "string" && typeof x?.terkait === "string")
    .slice(0, 6);
}

/**
 * Riwayat per kasus untuk satu sesi: log aktivitas, langkah agen, dan perubahan teks argumen oleh seller.
 * Kasus milik sesi lebih dulu, lalu kasus contoh. Catatan agen pada kasus contoh adalah simulasi.
 */
export async function riwayatPerKasus(sesiId: string | null, hanyaKasus?: string): Promise<RiwayatKasus[]> {
  const db = ambilDb();
  const log = schema.logAktivitas;
  let daftar = await db
    .select()
    .from(kasus)
    .where(syaratKasusTerlihat(sesiId))
    .orderBy(asc(kasus.contoh), desc(kasus.dibuatPada));
  if (hanyaKasus !== undefined) daftar = daftar.filter((k) => idAlamat(k) === hanyaKasus);
  const ids = daftar.map((k) => k.id);
  if (ids.length === 0) return [];

  const syaratLog = sesiId ? or(isNull(log.sesiId), eq(log.sesiId, sesiId))! : isNull(log.sesiId);
  const [barisLog, langkah, simulasi, ubahan] = await Promise.all([
    db
      .select({
        id: log.id,
        kasusId: log.kasusId,
        sesiId: log.sesiId,
        pemeriksaanId: log.pemeriksaanId,
        waktu: log.dibuatPada,
        pelaku: log.pelaku,
        aksi: log.aksi,
      })
      .from(log)
      .where(and(inArray(log.kasusId, ids), syaratLog))
      .orderBy(desc(log.dibuatPada), desc(log.id))
      .limit(600),
    db
      .select({
        id: schema.langkahAgen.id,
        kasusId: pemeriksaan.kasusId,
        pemeriksaanId: schema.langkahAgen.pemeriksaanId,
        alat: schema.langkahAgen.alat,
        sumber: pemeriksaan.sumber,
        urutan: schema.langkahAgen.urutan,
        judul: schema.langkahAgen.judul,
        status: schema.langkahAgen.status,
        hasil: schema.langkahAgen.hasil,
        mulai: schema.langkahAgen.dimulaiPada,
        selesai: schema.langkahAgen.waktu,
      })
      .from(schema.langkahAgen)
      .innerJoin(pemeriksaan, eq(pemeriksaan.id, schema.langkahAgen.pemeriksaanId))
      .where(and(inArray(pemeriksaan.kasusId, ids), syaratPemeriksaanTerlihat(sesiId))),
    db
      .select({ id: pemeriksaan.id, kasusId: pemeriksaan.kasusId })
      .from(pemeriksaan)
      .where(and(inArray(pemeriksaan.kasusId, ids), eq(pemeriksaan.sumber, "simulasi"), isNull(pemeriksaan.sesiId)))
      .orderBy(desc(pemeriksaan.dibuatPada), desc(pemeriksaan.id)),
    sesiId
      ? db
          .select({
            id: schema.keputusanArgumen.id,
            kasusId: pemeriksaan.kasusId,
            waktu: schema.keputusan.dibuatPada,
            kode: schema.keputusanArgumen.kode,
            teksAi: schema.keputusanArgumen.teksAi,
            teksSeller: schema.keputusanArgumen.teksSeller,
          })
          .from(schema.keputusanArgumen)
          .innerJoin(schema.keputusan, eq(schema.keputusan.id, schema.keputusanArgumen.keputusanId))
          .innerJoin(pemeriksaan, eq(pemeriksaan.id, schema.keputusan.pemeriksaanId))
          .where(
            and(
              eq(schema.keputusan.sesiId, sesiId),
              inArray(pemeriksaan.kasusId, ids),
              isNotNull(schema.keputusanArgumen.teksSeller),
              eq(schema.keputusanArgumen.dipakai, true),
            ),
          )
      : Promise.resolve([]),
  ]);

  // Kasus contoh: hanya pemeriksaan simulasi terbaru yang ditampilkan; hasil simulasi lama isinya berbeda.
  // Barisnya tetap ada di database.
  const simulasiLama = new Set<string>();
  const terbaru = new Set<string>();
  for (const p of simulasi) {
    if (terbaru.has(p.kasusId)) simulasiLama.add(p.id);
    else terbaru.add(p.kasusId);
  }

  return Promise.all(
    daftar.map(async (k) => {
      const catatan: CatatanRiwayat[] = susunCatatanRiwayat(
        barisLog.filter((x) => x.kasusId === k.id),
        langkah.filter((x) => x.kasusId === k.id),
        k.contoh ? simulasiLama : new Set(),
      );
      for (const u of ubahan.filter((x) => x.kasusId === k.id)) {
        catatan.push({
          id: `ubah-${u.id}`,
          waktu: u.waktu.toISOString(),
          pelaku: "Seller",
          simulasi: false,
          aksi: `Mengubah teks argumen ${u.kode} saat menyetujui`,
          perubahan: { kode: u.kode, teksAi: u.teksAi, teksSeller: u.teksSeller! },
        });
      }
      catatan.sort((a, b) => b.waktu.localeCompare(a.waktu) || b.id.localeCompare(a.id));
      const { status } = await keadaanTampil(sesiId, k.id);
      return {
        idKasus: idAlamat(k),
        nomorPesanan: k.nomorPesanan,
        judul: k.judul,
        contoh: k.contoh,
        jenisContoh: k.jenisContoh,
        status,
        catatan,
      };
    }),
  );
}

export async function sisaKuotaSesi(sesiId: string | null): Promise<number> {
  if (!sesiId) return MAKS_KASUS_PER_SESI;
  const [s] = await ambilDb()
    .select({ n: schema.sesi.jumlahKasusDibuat })
    .from(schema.sesi)
    .where(eq(schema.sesi.id, sesiId));
  return Math.max(0, MAKS_KASUS_PER_SESI - (s?.n ?? 0));
}
