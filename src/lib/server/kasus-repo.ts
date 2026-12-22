import "server-only";
import { rapikanAlasanLama, teksBuktiKurang } from "@/lib/agen/syarat";
import { and, asc, desc, eq, gt, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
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
  IdSyarat,
  Kasus,
  KategoriRetur,
  Kekuatan,
  Keputusan,
  Pemeriksaan,
  StatusKasus,
  SyaratBukti,
} from "@/lib/types";
import { tandaiMacet } from "./macet";
import { pisahIsiBantahan } from "@/lib/isi-bantahan";
import { urlBaca } from "./storage";

/**
 * Semua pembacaan kasus melewati syarat visibilitas di bawah:
 * kasus contoh terlihat oleh semua; kasus pengunjung hanya oleh sesinya dan selama belum kedaluwarsa.
 * Pemeriksaan: hasil contoh bersama (sesi_id NULL) atau milik sesi sendiri.
 */

export const MAKS_FOTO = 6;
export const MAKS_KASUS_PER_SESI = 5;
export const MAKS_KASUS_AKTIF_GLOBAL = 100;
export const UMUR_KASUS_JAM = 24;
/** Reservasi unggah yang belum dikonfirmasi tetap dihitung selama ini. */
export const UMUR_RESERVASI_MENIT = 60;

const POLA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const { kasus, bukti, pemeriksaan, keputusan } = schema;

export function syaratKasusTerlihat(sesiId: string | null): SQL {
  if (!sesiId) return eq(kasus.contoh, true);
  return or(
    eq(kasus.contoh, true),
    and(eq(kasus.sesiId, sesiId), gt(kasus.kedaluwarsaPada, sql`now()`)),
  )!;
}

function syaratPemeriksaanTerlihat(sesiId: string | null): SQL {
  return sesiId ? or(isNull(pemeriksaan.sesiId), eq(pemeriksaan.sesiId, sesiId))! : isNull(pemeriksaan.sesiId);
}

export const syaratSlotTerpakai = sql`(${bukti.status} = 'sah' OR (${bukti.status} = 'menunggu_unggah' AND ${bukti.dibuatPada} > now() - make_interval(mins => ${UMUR_RESERVASI_MENIT})))`;

const iso = (d: Date | null) => (d ? d.toISOString() : null);

export function idAlamat(k: { id: string; slug: string | null }) {
  return k.slug ?? k.id;
}

export function statusKasus(p: { status: string } | null, kep: Keputusan | null): StatusKasus {
  if (!p) return "Menunggu pemeriksaan";
  if (p.status === "menunggu") return "Menunggu pemeriksaan";
  if (p.status === "berjalan") return "Pemeriksaan berjalan";
  if (p.status === "gagal") return "Pemeriksaan gagal";
  if (!kep) return "Menunggu keputusan";
  return kep.aksi === "Setujui" ? "Disetujui seller" : kep.aksi === "Ubah" ? "Diubah seller" : "Ditolak seller";
}

/** Keputusan aktif sesi untuk beberapa pemeriksaan: baris terbaru, kecuali jika itu "batal". */
async function keputusanAktif(sesiId: string | null, pemeriksaanIds: string[]) {
  const peta = new Map<string, Keputusan>();
  if (!sesiId || pemeriksaanIds.length === 0) return peta;
  const baris = await ambilDb()
    .selectDistinctOn([keputusan.pemeriksaanId])
    .from(keputusan)
    .where(and(eq(keputusan.sesiId, sesiId), inArray(keputusan.pemeriksaanId, pemeriksaanIds)))
    .orderBy(keputusan.pemeriksaanId, desc(keputusan.dibuatPada), desc(keputusan.id));
  for (const b of baris) {
    if (b.aksi === "batal") continue;
    peta.set(b.pemeriksaanId, {
      pemeriksaanId: b.pemeriksaanId,
      aksi: b.aksi === "setujui" ? "Setujui" : b.aksi === "ubah" ? "Ubah" : "Tolak",
      kekuatanSeller: dariDbKekuatan(b.kekuatanSeller) ?? undefined,
      catatan: b.catatan ?? undefined,
      waktu: b.dibuatPada.toISOString(),
    });
  }
  return peta;
}

/** Pemeriksaan terbaru yang terlihat, per kasus. */
async function pemeriksaanTerbaru(sesiId: string | null, kasusIds: string[]) {
  const peta = new Map<string, typeof pemeriksaan.$inferSelect>();
  if (kasusIds.length === 0) return peta;
  const baris = await ambilDb()
    .selectDistinctOn([pemeriksaan.kasusId])
    .from(pemeriksaan)
    .where(and(inArray(pemeriksaan.kasusId, kasusIds), syaratPemeriksaanTerlihat(sesiId)))
    .orderBy(pemeriksaan.kasusId, desc(pemeriksaan.dibuatPada), desc(pemeriksaan.id));
  for (const b of baris) peta.set(b.kasusId, b);
  return peta;
}

export interface RingkasanKasus {
  id: string;
  contoh: boolean;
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
  const periksa = await pemeriksaanTerbaru(sesiId, ids);
  const kep = await keputusanAktif(
    sesiId,
    [...periksa.values()].map((p) => p.id),
  );

  return Promise.all(
    daftar.map(async (k) => {
      const milik = semuaBukti.filter((b) => b.kasusId === k.id);
      const p = periksa.get(k.id) ?? null;
      const pertama = milik[0];
      return {
        id: idAlamat(k),
        contoh: k.contoh,
        judul: k.judul,
        nomorPesanan: k.nomorPesanan,
        kategori: k.aturanId as KategoriRetur,
        batasBanding: k.batasBanding.toISOString(),
        kedaluwarsaPada: iso(k.kedaluwarsaPada),
        jumlahBukti: milik.length,
        buktiPertama: pertama ? await keBukti(pertama) : null,
        kekuatan: p ? dariDbKekuatan(p.kekuatan) : null,
        status: statusKasus(p, p ? (kep.get(p.id) ?? null) : null),
      };
    }),
  );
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
    url: b.kunciObjek ? await urlBaca(b.kunciObjek) : undefined,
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

  const [barisBukti, chat, slot, periksaMap, [adaAi]] = await Promise.all([
    db.select().from(bukti).where(and(eq(bukti.kasusId, k.id), eq(bukti.status, "sah"))).orderBy(asc(bukti.nomor)),
    db.select().from(schema.pesanChat).where(eq(schema.pesanChat.kasusId, k.id)).orderBy(asc(schema.pesanChat.urutan)),
    k.contoh
      ? Promise.resolve([{ n: MAKS_FOTO }])
      : db
          .select({ n: sql<number>`count(*)::int` })
          .from(bukti)
          .where(and(eq(bukti.kasusId, k.id), syaratSlotTerpakai)),
    pemeriksaanTerbaru(sesiId, [k.id]),
    // Pemeriksaan AI apa pun (juga yang gagal) mengunci foto lama.
    db
      .select({ id: pemeriksaan.id })
      .from(pemeriksaan)
      .where(and(eq(pemeriksaan.kasusId, k.id), eq(pemeriksaan.sumber, "ai")))
      .limit(1),
  ]);
  const milikSaya = !k.contoh && !!sesiId && k.sesiId === sesiId;

  const kodeBukti = new Map(barisBukti.map((b) => [b.id, `B${b.nomor}` as IdBukti]));
  const p = periksaMap.get(k.id) ?? null;
  let hasil: Pemeriksaan | null = null;
  let kep: Keputusan | null = null;

  if (p) {
    const ai = p.sumber === "ai";
    const [langkah, syarat, syaratBukti, argumen, argumenBukti, kepMap, temuan, banding] = await Promise.all([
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
      keputusanAktif(sesiId, [p.id]),
      ai ? db.select().from(schema.temuanFoto).where(eq(schema.temuanFoto.pemeriksaanId, p.id)) : Promise.resolve([]),
      ai
        ? db.select().from(schema.perbandinganFoto).where(eq(schema.perbandinganFoto.pemeriksaanId, p.id)).orderBy(asc(schema.perbandinganFoto.urutan))
        : Promise.resolve([]),
    ]);
    const kode1 = (id: string | null) => (id ? (kodeBukti.get(id) ?? null) : null);
    const kodeUntuk = (ids: string[]) => ids.map((id) => kodeBukti.get(id)).filter((x): x is IdBukti => !!x);
    hasil = {
      id: p.id,
      sumber: p.sumber,
      status: dariDbStatusPemeriksaan(p.status),
      rencana: langkah.map((l) => ({
        urutan: l.urutan,
        judul: l.judul,
        hasil: l.hasil,
        status: dariDbStatusLangkah(l.status),
        waktu: iso(l.waktu),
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
      perbandingan: banding.map((c) => ({
        jenis: c.jenis,
        hal: c.hal,
        hasil: c.hasil,
        buktiAwal: kode1(c.buktiAwalId),
        buktiRetur: kode1(c.buktiReturId),
        keterangan: c.keterangan,
      })),
      fotoTambahan: fotoTambahanDari(p.pengamatanFoto),
      statusArgumen: p.statusArgumen,
      kodeGalatArgumen: p.kodeGalatArgumen,
      kekuatanKoordinator: dariDbKekuatan(p.kekuatanKoordinator),
      catatanPembela: p.catatanPembela,
      risikoPenguji: p.risikoPenguji,
      lanjutan: p.lanjutan,
    };
    kep = kepMap.get(p.id) ?? null;
  }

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
    keputusan: kep,
    kedaluwarsaPada: iso(k.kedaluwarsaPada),
    slotFotoTersisa: k.contoh ? 0 : Math.max(0, MAKS_FOTO - (slot[0]?.n ?? 0)),
    klaimSeller: k.klaimSeller,
    fotoTerkunci: k.contoh || !!adaAi,
  };
}

/** Usulan foto tambahan dari pengamatan foto yang tersimpan (sudah divalidasi Zod sebelum disimpan). */
function fotoTambahanDari(pengamatan: unknown): { permintaan: string; terkait: string }[] {
  const daftar = (pengamatan as { foto_tambahan?: unknown } | null)?.foto_tambahan;
  if (!Array.isArray(daftar)) return [];
  return daftar
    .filter((x): x is { permintaan: string; terkait: string } => typeof x?.permintaan === "string" && typeof x?.terkait === "string")
    .slice(0, 6);
}

export async function riwayatUntuk(sesiId: string | null): Promise<CatatanRiwayat[]> {
  const log = schema.logAktivitas;
  const syaratLog = sesiId
    ? or(and(isNull(log.sesiId), eq(kasus.contoh, true)), eq(log.sesiId, sesiId))!
    : and(isNull(log.sesiId), eq(kasus.contoh, true))!;
  const baris = await ambilDb()
    .select({
      id: log.id,
      waktu: log.dibuatPada,
      pelaku: log.pelaku,
      aksi: log.aksi,
      kasusId: kasus.id,
      slug: kasus.slug,
      nomorPesanan: kasus.nomorPesanan,
    })
    .from(log)
    .innerJoin(kasus, eq(kasus.id, log.kasusId))
    .where(and(syaratLog, syaratKasusTerlihat(sesiId)))
    .orderBy(desc(log.dibuatPada), desc(log.id))
    .limit(300);
  return baris.map((b) => ({
    id: String(b.id),
    idKasus: idAlamat({ id: b.kasusId, slug: b.slug }),
    nomorPesanan: b.nomorPesanan,
    waktu: b.waktu.toISOString(),
    pelaku: b.pelaku === "agen" ? "Agen" : b.pelaku === "seller" ? "Seller" : "Sistem",
    aksi: b.aksi,
  }));
}

export async function sisaKuotaSesi(sesiId: string | null): Promise<number> {
  if (!sesiId) return MAKS_KASUS_PER_SESI;
  const [s] = await ambilDb()
    .select({ n: schema.sesi.jumlahKasusDibuat })
    .from(schema.sesi)
    .where(eq(schema.sesi.id, sesiId));
  return Math.max(0, MAKS_KASUS_PER_SESI - (s?.n ?? 0));
}
