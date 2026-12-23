import "server-only";
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import { ambilDb, schema } from "@/db/klien";
import { dariDbKekuatan, dariDbStatusSyarat, keDbKekuatan, keDbStatusSyarat } from "@/db/peta";
import {
  jalankanUjiArgumen,
  type CatatanArgumen,
  type HasilPembela,
  type HasilPenguji,
  type MasukanArgumen,
} from "@/lib/agen/argumen";
import { buatKlienGemini } from "@/lib/agen/klien-model";
import { batasPemeriksaanDariEnv, JATAH_LANJUTAN, konfigurasiDariEnv, type KonfigurasiAgen } from "@/lib/agen/konfigurasi";
import {
  GalatAgen,
  JUDUL_ALAT,
  jalankanKoordinator,
  type CatatanAgen,
  type DataKasusAgen,
  type HasilAgen,
  type KodeGagal,
  type LangkahRencana,
  type NamaAlat,
} from "@/lib/agen/koordinator";
import { buatAnggaran, type Anggaran } from "@/lib/agen/pemanggil";
import type { FotoMasukan } from "@/lib/agen/periksa-foto";
import { PESAN_KASUS_CONTOH_AI } from "@/lib/pesan-ai";
import type { IdSyarat, JenisFoto, KategoriRetur, Kekuatan } from "@/lib/types";
import { MAKS_BYTE_FOTO, periksaGambar } from "@/lib/validasi-gambar";
import { catatGalat, GalatPengguna } from "./galat";
import { catatPerluDitinjau } from "./keputusan-repo";
import { cariBarisKasus } from "./kasus-repo";
import { tandaiMacet } from "./macet";
import { susunIsiBantahan } from "@/lib/isi-bantahan";
import { STATUS_PEMERIKSAAN_AKTIF as AKTIF } from "@/lib/status-pemeriksaan";
import { ambilJatahPemeriksaan, jatahPermintaan, pesanKuotaHabis, sisaHarian, teksTersediaKembali } from "./kuota-ai";
import { bacaObjek } from "./storage";

/**
 * Pemeriksaan AI: mulai (cek kepemilikan, persetujuan, foto, kuota), jalankan agen di latar belakang,
 * simpan hasil. Log server tidak pernah berisi isi foto, chat, atau jawaban model.
 */

const { pemeriksaan, langkahAgen, bukti, kasus } = schema;

const tidur = (ms: number, sinyal: AbortSignal) =>
  new Promise<void>((selesai, gagal) => {
    if (sinyal.aborted) return gagal(new GalatAgen("batas_waktu"));
    const t = setTimeout(selesai, ms);
    sinyal.addEventListener("abort", () => {
      clearTimeout(t);
      gagal(new GalatAgen("batas_waktu"));
    }, { once: true });
  });

// ---------- Mulai ----------

function galatUnik(e: unknown): boolean {
  const c = (e as { cause?: { code?: string }; code?: string }) ?? {};
  return c.code === "23505" || c.cause?.code === "23505";
}

/** Kasus contoh tidak memakai AI. Diperiksa sebelum sesi, supaya pesannya jelas walau pengunjung belum punya sesi. */
export async function tolakJikaKasusContoh(alamat: string) {
  const k = await cariBarisKasus(null, alamat);
  if (k?.contoh) throw new GalatPengguna(PESAN_KASUS_CONTOH_AI, 403);
}

/** Kunci baris kasus milik sesi (FOR UPDATE) agar mulai, lanjut, hapus foto, dan ganti jenis foto berurutan. */
async function kunciKasus(tx: Parameters<Parameters<ReturnType<typeof ambilDb>["transaction"]>[0]>[0], kasusId: string) {
  const [k] = await tx.select({ id: kasus.id }).from(kasus).where(eq(kasus.id, kasusId)).for("update");
  if (!k) throw new GalatPengguna("Kasus sudah tidak aktif.", 410);
}

export async function mulaiPemeriksaanAi(sesiId: string, alamat: string, persetujuan: boolean): Promise<string> {
  if (!persetujuan) throw new GalatPengguna("Setujui dulu pengiriman foto dan isi kasus ke layanan AI Google.");
  const k = await cariBarisKasus(sesiId, alamat);
  if (!k) throw new GalatPengguna("Kasus tidak ditemukan.", 404);
  if (k.contoh) throw new GalatPengguna(PESAN_KASUS_CONTOH_AI, 403);
  if (!process.env.GEMINI_API_KEY) throw new GalatPengguna("Pemeriksaan AI belum tersedia di server ini.", 503);
  await tandaiMacet(k.id);

  const cfg = konfigurasiDariEnv(process.env);
  const batas = batasPemeriksaanDariEnv(process.env);
  const db = ambilDb();

  // Batas harian pemeriksaan mengikuti sisa kuota model foto (dan model agen).
  const sisaFoto = (await sisaHarian(cfg.modelFoto)) + (cfg.modelFotoCadangan ? await sisaHarian(cfg.modelFotoCadangan) : 0);
  const sisaAgen = await sisaHarian(cfg.modelAgen);
  if (sisaFoto < 1 || sisaAgen < 3) throw new GalatPengguna(pesanKuotaHabis(), 429);

  try {
    return await db.transaction(async (tx) => {
      // Kunci baris kasus: hapus foto atau ganti jenis tidak bisa berjalan bersamaan dengan mulai pemeriksaan.
      await kunciKasus(tx, k.id);
      const [{ n: jumlahFoto }] = await tx
        .select({ n: count() })
        .from(bukti)
        .where(and(eq(bukti.kasusId, k.id), eq(bukti.status, "sah"), isNotNull(bukti.kunciObjek)));
      if (jumlahFoto === 0) throw new GalatPengguna("Unggah minimal satu foto bukti sebelum memeriksa.");
      const [aktif] = await tx
        .select({ id: pemeriksaan.id })
        .from(pemeriksaan)
        .where(
          and(
            eq(pemeriksaan.kasusId, k.id),
            eq(pemeriksaan.sesiId, sesiId),
            or(inArray(pemeriksaan.status, [...AKTIF]), eq(pemeriksaan.statusArgumen, "berjalan")),
          ),
        )
        .limit(1);
      if (aktif) throw new GalatPengguna("Pemeriksaan kasus ini masih berjalan.", 409);
      const jatah = await ambilJatahPemeriksaan(tx, sesiId, batas);
      if (jatah === "sesi") {
        throw new GalatPengguna(
          `Batas ${batas.perSesi} pemeriksaan AI per hari untuk sesi ini sudah tercapai. Kasus contoh tetap bisa dibuka. Perkiraan tersedia kembali: ${teksTersediaKembali()}.`,
          429,
        );
      }
      if (jatah === "global") throw new GalatPengguna(pesanKuotaHabis(), 429);
      const [p] = await tx
        .insert(pemeriksaan)
        .values({
          kasusId: k.id,
          sesiId,
          sumber: "ai",
          model: cfg.modelAgen,
          status: "menunggu",
          persetujuanAiPada: sql`now()`,
        })
        .returning({ id: pemeriksaan.id });
      await tx.insert(schema.logAktivitas).values({
        kasusId: k.id,
        sesiId,
        pemeriksaanId: p.id,
        pelaku: "seller",
        aksi: "Memulai pemeriksaan AI dan menyetujui pengiriman data ke layanan AI Google",
      });
      return p.id;
    });
  } catch (e) {
    if (galatUnik(e)) throw new GalatPengguna("Pemeriksaan kasus ini masih berjalan.", 409);
    throw e;
  }
}

// ---------- Jalankan ----------

async function muatDataAgen(kasusId: string) {
  const db = ambilDb();
  const [k] = await db.select().from(kasus).where(eq(kasus.id, kasusId));
  const [barisBukti, chat] = await Promise.all([
    db.select().from(bukti).where(and(eq(bukti.kasusId, kasusId), eq(bukti.status, "sah"))).orderBy(asc(bukti.nomor)),
    db.select().from(schema.pesanChat).where(eq(schema.pesanChat.kasusId, kasusId)).orderBy(asc(schema.pesanChat.urutan)),
  ]);
  const iso = (d: Date | null) => (d ? d.toISOString() : null);
  const data: DataKasusAgen = {
    kategori: k.aturanId as KategoriRetur,
    nomorPesanan: k.nomorPesanan,
    judul: k.judul,
    produk: k.produk,
    varian: k.varian,
    jumlah: k.jumlah,
    harga: k.harga,
    dikirim: iso(k.dikirimPada),
    returDiajukan: iso(k.returDiajukanPada),
    paketReturDiterima: iso(k.paketReturDiterimaPada),
    alasanPembeli: k.alasanPembeli,
    tuntutan: k.tuntutan,
    klaimSeller: k.klaimSeller,
    chat: chat.map((c) => ({ dari: c.dari, isi: c.isi })),
    bukti: barisBukti.map((b) => ({ nomor: b.nomor!, jenis: b.jenis as JenisFoto, judul: b.judul, bisaDibaca: !!b.kunciObjek })),
  };
  return { data, barisBukti };
}

/** Pencatat langkah di database. Setiap catatan juga memperbarui detak pemeriksaan. */
function catatanDb(pemeriksaanId: string): CatatanAgen {
  const db = ambilDb();
  const detak = () =>
    db.update(pemeriksaan).set({ diperbaruiPada: sql`now()` }).where(eq(pemeriksaan.id, pemeriksaanId));
  const urutanBerikut = async () => {
    const [r] = await db
      .select({ n: sql<number>`coalesce(max(${langkahAgen.urutan}), 0)::int` })
      .from(langkahAgen)
      .where(eq(langkahAgen.pemeriksaanId, pemeriksaanId));
    return (r?.n ?? 0) + 1;
  };
  const sudahJalan = async () => {
    const baris = await db
      .select({ alat: langkahAgen.alat })
      .from(langkahAgen)
      .where(and(eq(langkahAgen.pemeriksaanId, pemeriksaanId), inArray(langkahAgen.status, ["berjalan", "selesai"])));
    return new Set(baris.map((b) => b.alat));
  };
  const tambahRencana = async (langkah: LangkahRencana[]) => {
    const jalan = await sudahJalan();
    let u = await urutanBerikut();
    const dilewati = new Set<string>();
    for (const l of langkah) {
      // Alat yang sudah berjalan pada giliran yang sama tidak dibuatkan langkah menunggu lagi.
      if (jalan.has(l.alat) && !dilewati.has(l.alat)) {
        dilewati.add(l.alat);
        continue;
      }
      await db.insert(langkahAgen).values({
        pemeriksaanId,
        urutan: u++,
        judul: JUDUL_ALAT[l.alat],
        alat: l.alat,
        status: "menunggu",
        hasil: l.tujuan.slice(0, 200),
      });
    }
  };
  const teksRencana = (langkah: LangkahRencana[]) =>
    langkah.map((l, i) => `${i + 1}) ${JUDUL_ALAT[l.alat]}`).join("; ");

  return {
    async rencana(langkah, revisi) {
      if (revisi) {
        await db
          .update(langkahAgen)
          .set({ status: "gagal", hasil: "Tidak dijalankan karena rencana direvisi.", waktu: sql`now()` })
          .where(and(eq(langkahAgen.pemeriksaanId, pemeriksaanId), eq(langkahAgen.status, "menunggu")));
        await db.insert(langkahAgen).values({
          pemeriksaanId,
          urutan: await urutanBerikut(),
          judul: "Merevisi rencana",
          alat: "susun_rencana",
          status: "selesai",
          hasil: `Alasan: ${revisi.alasan.slice(0, 200)} Rencana baru: ${teksRencana(langkah)}.`,
          dimulaiPada: sql`now()`,
          waktu: sql`now()`,
        });
      }
      await tambahRencana(langkah);
      await detak();
    },
    async mulai(alat: NamaAlat) {
      const [ada] = await db
        .select({ id: langkahAgen.id })
        .from(langkahAgen)
        .where(and(eq(langkahAgen.pemeriksaanId, pemeriksaanId), eq(langkahAgen.alat, alat), eq(langkahAgen.status, "menunggu")))
        .orderBy(asc(langkahAgen.urutan))
        .limit(1);
      let id: string;
      if (ada) {
        await db.update(langkahAgen).set({ status: "berjalan", hasil: null, dimulaiPada: sql`now()` }).where(eq(langkahAgen.id, ada.id));
        id = ada.id;
      } else {
        const [baru] = await db
          .insert(langkahAgen)
          .values({ pemeriksaanId, urutan: await urutanBerikut(), judul: JUDUL_ALAT[alat], alat, status: "berjalan", dimulaiPada: sql`now()` })
          .returning({ id: langkahAgen.id });
        id = baru.id;
      }
      await detak();
      return id;
    },
    async pesan(id, teks) {
      await db.update(langkahAgen).set({ hasil: teks }).where(and(eq(langkahAgen.id, id), eq(langkahAgen.status, "berjalan")));
      await detak();
    },
    async selesai(id, hasil) {
      await db.update(langkahAgen).set({ status: "selesai", hasil, waktu: sql`now()` }).where(eq(langkahAgen.id, id));
      await detak();
    },
    async gagal(id, hasil) {
      await db.update(langkahAgen).set({ status: "gagal", hasil, waktu: sql`now()` }).where(eq(langkahAgen.id, id));
      await detak();
    },
    async panggilan(c) {
      await db.transaction(async (tx) => {
        const [p] = await tx
          .update(pemeriksaan)
          .set({
            jumlahPanggilan: sql`${pemeriksaan.jumlahPanggilan} + 1`,
            ...(c.ulangan ? { jumlahUlangan: sql`${pemeriksaan.jumlahUlangan} + 1` } : {}),
            diperbaruiPada: sql`now()`,
          })
          .where(eq(pemeriksaan.id, pemeriksaanId))
          .returning({ n: pemeriksaan.jumlahPanggilan });
        await tx.insert(schema.panggilanModel).values({
          pemeriksaanId,
          urutan: p.n,
          peran: c.peran,
          model: c.model,
          modelDipakai: c.modelDipakai,
          galat: c.galat,
          lamaMs: Math.max(0, Math.round(c.lamaMs)),
          tokenMasuk: c.token.masuk,
          tokenKeluar: c.token.keluar,
          tokenPikir: c.token.pikir,
        });
      });
    },
  };
}

async function ambilFotoDb(kasusId: string, nomor: number[]): Promise<FotoMasukan[]> {
  const baris = await ambilDb()
    .select()
    .from(bukti)
    .where(and(eq(bukti.kasusId, kasusId), eq(bukti.status, "sah"), inArray(bukti.nomor, nomor), isNotNull(bukti.kunciObjek)))
    .orderBy(asc(bukti.nomor));
  if (baris.length !== nomor.length) throw new GalatAgen("foto_tidak_tersedia");
  const hasil: FotoMasukan[] = [];
  for (const b of baris) {
    let isi: Uint8Array;
    try {
      isi = await bacaObjek(b.kunciObjek!, MAKS_BYTE_FOTO);
    } catch {
      throw new GalatAgen("foto_tidak_tersedia");
    }
    const tipe = b.tipeKonten === "image/webp" ? "image/webp" : "image/jpeg";
    if (!periksaGambar(isi, tipe).ok) throw new GalatAgen("foto_tidak_tersedia");
    hasil.push({ nomor: b.nomor!, jenis: b.jenis as JenisFoto, tipeKonten: tipe, data: Buffer.from(isi).toString("base64") });
  }
  return hasil;
}

async function simpanHasil(
  pemeriksaanId: string,
  kasusId: string,
  sesiId: string | null,
  h: HasilAgen,
  barisBukti: { id: string; nomor: number | null }[],
) {
  const idPerNomor = new Map(barisBukti.map((b) => [b.nomor, b.id]));
  const idDariKode = (kode: string | null) => (kode ? (idPerNomor.get(Number(kode.slice(1))) ?? null) : null);
  await ambilDb().transaction(async (tx) => {
    const [p] = await tx
      .update(pemeriksaan)
      .set({
        status: "selesai",
        kekuatan: keDbKekuatan(h.kekuatan),
        kekuatanKoordinator: keDbKekuatan(h.kekuatan),
        // Pembela dan Penguji langsung menyusul di pekerjaan yang sama.
        statusArgumen: "berjalan",
        alasan: h.alasan,
        buktiKurang: h.buktiKurang,
        arahTemuan: h.arah,
        model: h.modelAgen,
        modelFoto: h.modelFoto,
        pengamatanFoto: h.pengamatan,
        revisiRencana: h.revisiRencana,
        selesaiPada: sql`now()`,
        diperbaruiPada: sql`now()`,
      })
      .where(and(eq(pemeriksaan.id, pemeriksaanId), eq(pemeriksaan.status, "berjalan")))
      .returning({ id: pemeriksaan.id });
    if (!p) throw new GalatAgen("batas_waktu", "Pemeriksaan sudah tidak berjalan saat hasil disimpan.");

    for (const s of h.syarat) {
      const [hs] = await tx
        .insert(schema.hasilSyarat)
        .values({ pemeriksaanId, idSyarat: s.idSyarat, status: keDbStatusSyarat(s.status), catatan: s.catatan })
        .returning({ id: schema.hasilSyarat.id });
      const ids = s.bukti.map((n) => idPerNomor.get(n)).filter((x): x is string => !!x);
      if (ids.length) await tx.insert(schema.hasilSyaratBukti).values(ids.map((buktiId) => ({ hasilSyaratId: hs.id, buktiId })));
    }
    const temuan = h.pengamatan.foto
      .map((f) => ({ buktiId: idDariKode(f.bukti), f }))
      .filter((x): x is { buktiId: string; f: (typeof h.pengamatan.foto)[number] } => !!x.buktiId);
    if (temuan.length) {
      await tx.insert(schema.temuanFoto).values(
        temuan.map(({ buktiId, f }) => ({ pemeriksaanId, buktiId, kualitas: f.kualitas, terlihat: f.terlihat, tidakPasti: f.tidak_pasti })),
      );
    }
    const banding = h.perbandingan
      .map((c) => ({ c, awal: idDariKode(c.bukti_awal), retur: idDariKode(c.bukti_retur) }))
      .filter((x) => x.awal || x.retur);
    if (banding.length) {
      await tx.insert(schema.perbandinganFoto).values(
        banding.map((x, i) => ({
          pemeriksaanId,
          urutan: i + 1,
          jenis: x.c.jenis,
          hal: x.c.hal.slice(0, 200),
          hasil: x.c.hasil,
          buktiAwalId: x.awal,
          buktiReturId: x.retur,
          keterangan: x.c.keterangan.slice(0, 600),
        })),
      );
    }
    await tx.insert(schema.logAktivitas).values({
      kasusId,
      sesiId,
      pemeriksaanId,
      pelaku: "agen",
      aksi: `Pemeriksaan foto dan syarat selesai. Kekuatan dari Koordinator: ${h.kekuatan}.`,
    });
    await catatPerluDitinjau(tx, kasusId, sesiId, "pemeriksaan AI baru selesai", pemeriksaanId);
  });
}

export const PESAN_GAGAL_LOG: Record<KodeGagal | "macet" | "galat_internal", string> = {
  kuota_habis: "kuota harian layanan AI habis",
  antrean_penuh: "giliran layanan AI tidak didapat dalam 60 detik",
  sibuk: "layanan AI sibuk",
  batas_waktu: "melewati batas waktu",
  batas_panggilan: "mencapai batas permintaan ke layanan AI",
  keluaran_tidak_sah: "jawaban layanan AI tidak lolos pemeriksaan",
  foto_tidak_tersedia: "foto tidak bisa dibaca dari penyimpanan",
  foto_tidak_lengkap: "ada foto sah yang tidak ikut dibaca",
  layanan_ai: "galat layanan AI",
  macet: "tidak ada kabar",
  galat_internal: "galat server",
};

async function tandaiGagal(pemeriksaanId: string, kasusId: string, sesiId: string | null, kode: KodeGagal | "galat_internal") {
  const db = ambilDb();
  const [p] = await db
    .update(pemeriksaan)
    .set({ status: "gagal", kodeGalat: kode, diperbaruiPada: sql`now()` })
    .where(and(eq(pemeriksaan.id, pemeriksaanId), inArray(pemeriksaan.status, [...AKTIF])))
    .returning({ id: pemeriksaan.id });
  if (!p) return;
  await db
    .update(langkahAgen)
    .set({ status: "gagal", hasil: `Berhenti: ${PESAN_GAGAL_LOG[kode]}.`, waktu: sql`now()` })
    .where(and(eq(langkahAgen.pemeriksaanId, pemeriksaanId), eq(langkahAgen.status, "berjalan")));
  await db.insert(schema.logAktivitas).values({
    kasusId,
    sesiId,
    pemeriksaanId,
    pelaku: "sistem",
    aksi: `Pemeriksaan AI gagal: ${PESAN_GAGAL_LOG[kode]}.`,
  });
}

/** Dijalankan di latar belakang (after). Tidak pernah melempar galat. */
export async function jalankanPemeriksaanAi(pemeriksaanId: string): Promise<void> {
  const db = ambilDb();
  let info: { kasusId: string; sesiId: string | null } | null = null;
  try {
    const [p] = await db
      .update(pemeriksaan)
      .set({ status: "berjalan", dimulaiPada: sql`now()`, diperbaruiPada: sql`now()` })
      .where(and(eq(pemeriksaan.id, pemeriksaanId), eq(pemeriksaan.status, "menunggu"), eq(pemeriksaan.sumber, "ai")))
      .returning({ kasusId: pemeriksaan.kasusId, sesiId: pemeriksaan.sesiId });
    if (!p) return;
    info = p;
    const kunci = process.env.GEMINI_API_KEY;
    if (!kunci) throw new GalatAgen("layanan_ai");
    const cfg = konfigurasiDariEnv(process.env);
    const mulaiMs = Date.now();
    const anggaran = buatAnggaran(cfg.maksPanggilan, cfg.maksUlangan);
    const { data, barisBukti } = await muatDataAgen(p.kasusId);
    const hasil = await jalankanKoordinator(data, {
      ...portPanggilDb(kunci, cfg),
      catat: catatanDb(pemeriksaanId),
      ambilFoto: (nomor) => ambilFotoDb(p.kasusId, nomor),
      anggaran,
    });
    await simpanHasil(pemeriksaanId, p.kasusId, p.sesiId, hasil, barisBukti);
    info = null; // Koordinator selesai: kegagalan berikutnya hanya menyangkut uji argumen.
    await jalankanFaseArgumen(pemeriksaanId, { kunci, cfg, anggaran, batasWaktuMs: cfg.batasWaktuPekerjaanMs - (Date.now() - mulaiMs) });
  } catch (e) {
    const kode = e instanceof GalatAgen ? e.kode : "galat_internal";
    // Hanya kode dan nama galat yang dicatat; tidak ada isi foto, chat, atau jawaban model.
    if (!(e instanceof GalatAgen)) catatGalat("jalankanPemeriksaanAi", e instanceof Error ? new Error(e.name) : e);
    else console.warn(`[sanggah] pemeriksaan AI gagal kode=${kode}`);
    if (info) {
      try {
        await tandaiGagal(pemeriksaanId, info.kasusId, info.sesiId, kode);
      } catch (e2) {
        catatGalat("tandaiGagal", e2 instanceof Error ? new Error(e2.name) : e2);
      }
    }
  }
}

// ---------- Status untuk polling ----------

export interface StatusPemeriksaanAi {
  id: string;
  status: "menunggu" | "berjalan" | "selesai" | "gagal";
  statusArgumen: "belum" | "berjalan" | "selesai" | "gagal";
  kodeGalat: string | null;
  sibuk: boolean;
  langkah: { urutan: number; judul: string; hasil: string | null; status: string }[];
}

export async function statusPemeriksaanTerbaru(sesiId: string, alamat: string): Promise<StatusPemeriksaanAi | null> {
  const k = await cariBarisKasus(sesiId, alamat);
  if (!k || k.contoh) return null;
  await tandaiMacet(k.id);
  const db = ambilDb();
  const [p] = await db
    .select()
    .from(pemeriksaan)
    .where(and(eq(pemeriksaan.kasusId, k.id), eq(pemeriksaan.sesiId, sesiId)))
    .orderBy(desc(pemeriksaan.dibuatPada), desc(pemeriksaan.id))
    .limit(1);
  if (!p) return null;
  const [langkah, [terakhir]] = await Promise.all([
    db.select().from(langkahAgen).where(eq(langkahAgen.pemeriksaanId, p.id)).orderBy(asc(langkahAgen.urutan)),
    db
      .select({ galat: schema.panggilanModel.galat })
      .from(schema.panggilanModel)
      .where(eq(schema.panggilanModel.pemeriksaanId, p.id))
      .orderBy(desc(schema.panggilanModel.urutan))
      .limit(1),
  ]);
  return {
    id: p.id,
    status: p.status,
    statusArgumen: p.statusArgumen,
    kodeGalat: p.kodeGalat,
    sibuk: (p.status === "berjalan" || p.statusArgumen === "berjalan") && !!terakhir?.galat && ["429", "500", "503", "504"].includes(terakhir.galat),
    langkah: langkah.map((l) => ({ urutan: l.urutan, judul: l.judul, hasil: l.hasil, status: l.status })),
  };
}

// ---------- Uji argumen: Pembela dan Penguji ----------

function portPanggilDb(kunci: string, cfg: KonfigurasiAgen) {
  return {
    klien: buatKlienGemini(kunci),
    konfigurasi: cfg,
    jatah: (model: string, saatMenunggu: () => Promise<void>, sinyal: AbortSignal) =>
      jatahPermintaan({ model, maksTungguMs: cfg.maksTungguGiliranMs, saatMenunggu, tidur, sinyal }),
    tidur,
    sekarang: () => Date.now(),
  };
}

/** Masukan Pembela dan Penguji dibaca dari hasil yang tersimpan. Foto tidak dibaca ulang. */
async function muatMasukanArgumen(pemeriksaanId: string) {
  const db = ambilDb();
  const [p] = await db.select().from(pemeriksaan).where(eq(pemeriksaan.id, pemeriksaanId));
  if (!p || !p.arahTemuan || !p.kekuatan) throw new GalatAgen("keluaran_tidak_sah", "Hasil pemeriksaan belum lengkap.");
  const [k] = await db.select().from(kasus).where(eq(kasus.id, p.kasusId));
  const [barisBukti, chat, syarat, syaratBukti, temuan, banding, argPembela, argBukti] = await Promise.all([
    db.select().from(bukti).where(and(eq(bukti.kasusId, p.kasusId), eq(bukti.status, "sah"))).orderBy(asc(bukti.nomor)),
    db.select().from(schema.pesanChat).where(eq(schema.pesanChat.kasusId, p.kasusId)).orderBy(asc(schema.pesanChat.urutan)),
    db.select().from(schema.hasilSyarat).where(eq(schema.hasilSyarat.pemeriksaanId, pemeriksaanId)),
    db
      .select({ hasilSyaratId: schema.hasilSyaratBukti.hasilSyaratId, buktiId: schema.hasilSyaratBukti.buktiId })
      .from(schema.hasilSyaratBukti)
      .innerJoin(schema.hasilSyarat, eq(schema.hasilSyarat.id, schema.hasilSyaratBukti.hasilSyaratId))
      .where(eq(schema.hasilSyarat.pemeriksaanId, pemeriksaanId)),
    db.select().from(schema.temuanFoto).where(eq(schema.temuanFoto.pemeriksaanId, pemeriksaanId)),
    db.select().from(schema.perbandinganFoto).where(eq(schema.perbandinganFoto.pemeriksaanId, pemeriksaanId)).orderBy(asc(schema.perbandinganFoto.urutan)),
    db
      .select()
      .from(schema.argumen)
      .where(and(eq(schema.argumen.pemeriksaanId, pemeriksaanId), eq(schema.argumen.pihak, "pembela")))
      .orderBy(asc(schema.argumen.urutan)),
    db
      .select({ argumenId: schema.argumenBukti.argumenId, buktiId: schema.argumenBukti.buktiId, urutan: schema.argumenBukti.urutan })
      .from(schema.argumenBukti)
      .innerJoin(schema.argumen, eq(schema.argumen.id, schema.argumenBukti.argumenId))
      .where(eq(schema.argumen.pemeriksaanId, pemeriksaanId))
      .orderBy(asc(schema.argumenBukti.urutan)),
  ]);
  const nomorDari = new Map(barisBukti.map((b) => [b.id, b.nomor!]));
  const nomor = (id: string | null) => (id ? (nomorDari.get(id) ?? null) : null);
  const masukan: MasukanArgumen = {
    kategori: k.aturanId as KategoriRetur,
    produk: k.varian ? `${k.produk} (${k.varian})` : k.produk,
    jumlahPesanan: k.jumlah,
    alasanPembeli: k.alasanPembeli,
    tuntutan: k.tuntutan,
    klaimSeller: k.klaimSeller,
    chat: chat.map((c) => ({ dari: c.dari, isi: c.isi })),
    bukti: barisBukti.map((b) => ({ nomor: b.nomor!, jenis: b.jenis as JenisFoto, judul: b.judul })),
    temuan: temuan
      .map((t) => ({ nomor: nomor(t.buktiId), kualitas: t.kualitas, terlihat: t.terlihat, tidakPasti: t.tidakPasti }))
      .filter((t): t is MasukanArgumen["temuan"][number] => t.nomor !== null),
    perbandingan: banding.map((c) => ({
      jenis: c.jenis,
      hal: c.hal,
      hasil: c.hasil,
      awal: nomor(c.buktiAwalId),
      retur: nomor(c.buktiReturId),
      keterangan: c.keterangan,
    })),
    syarat: syarat.map((s) => ({
      idSyarat: s.idSyarat as IdSyarat,
      status: dariDbStatusSyarat(s.status),
      catatan: s.catatan,
      bukti: syaratBukti
        .filter((x) => x.hasilSyaratId === s.id)
        .map((x) => nomor(x.buktiId))
        .filter((n): n is number => n !== null)
        .sort((a, b) => a - b),
    })),
    arah: p.arahTemuan,
    kekuatanKoordinator: (dariDbKekuatan(p.kekuatanKoordinator) ?? dariDbKekuatan(p.kekuatan))!,
  };
  const pembelaTersimpan: HasilPembela | null =
    p.catatanPembela === null
      ? null
      : {
          catatan: p.catatanPembela,
          argumen: argPembela.map((a) => ({
            kode: a.kode,
            isi: a.isi,
            bukti: argBukti
              .filter((x) => x.argumenId === a.id)
              .map((x) => nomor(x.buktiId))
              .filter((n): n is number => n !== null),
          })),
        };
  return { p, masukan, pembelaTersimpan, idPerNomor: new Map(barisBukti.map((b) => [b.nomor!, b.id])) };
}

async function simpanPembelaDb(pemeriksaanId: string, kasusId: string, sesiId: string | null, h: HasilPembela, idPerNomor: Map<number, string>) {
  await ambilDb().transaction(async (tx) => {
    const [p] = await tx
      .update(pemeriksaan)
      .set({ catatanPembela: h.catatan, diperbaruiPada: sql`now()` })
      .where(and(eq(pemeriksaan.id, pemeriksaanId), eq(pemeriksaan.statusArgumen, "berjalan"), isNull(pemeriksaan.catatanPembela)))
      .returning({ id: pemeriksaan.id, lanjutan: pemeriksaan.lanjutan });
    if (!p) throw new GalatAgen("batas_waktu", "Uji argumen sudah tidak berjalan.");
    for (const [i, a] of h.argumen.entries()) {
      const [baris] = await tx
        .insert(schema.argumen)
        .values({ pemeriksaanId, kode: a.kode, pihak: "pembela", isi: a.isi, urutan: i + 1 })
        .returning({ id: schema.argumen.id });
      const ids = a.bukti.map((n) => idPerNomor.get(n)).filter((x): x is string => !!x);
      if (ids.length) await tx.insert(schema.argumenBukti).values(ids.map((buktiId, j) => ({ argumenId: baris.id, buktiId, urutan: j + 1 })));
    }
    await tx.insert(schema.logAktivitas).values({
      kasusId,
      sesiId,
      pemeriksaanId,
      pelaku: "agen",
      aksi: h.argumen.length ? `Pembela menyusun ${h.argumen.length} argumen.` : "Pembela: tidak ada argumen yang didukung bukti.",
    });
    if (p.lanjutan > 0) await catatPerluDitinjau(tx, kasusId, sesiId, "hasil uji argumen diperbarui", pemeriksaanId);
  });
}


async function simpanPengujiDb(
  pemeriksaanId: string,
  kasusId: string,
  sesiId: string | null,
  h: HasilPenguji,
  kekuatan: Kekuatan,
  idPerNomor: Map<number, string>,
) {
  await ambilDb().transaction(async (tx) => {
    const [p] = await tx
      .update(pemeriksaan)
      .set({
        risikoPenguji: h.risiko,
        kekuatan: keDbKekuatan(kekuatan),
        statusArgumen: "selesai",
        kodeGalatArgumen: null,
        diperbaruiPada: sql`now()`,
      })
      .where(and(eq(pemeriksaan.id, pemeriksaanId), eq(pemeriksaan.statusArgumen, "berjalan")))
      .returning({ id: pemeriksaan.id, lanjutan: pemeriksaan.lanjutan });
    if (!p) throw new GalatAgen("batas_waktu", "Uji argumen sudah tidak berjalan.");
    const [{ n }] = await tx
      .select({ n: sql<number>`coalesce(max(${schema.argumen.urutan}), 0)::int` })
      .from(schema.argumen)
      .where(eq(schema.argumen.pemeriksaanId, pemeriksaanId));
    for (const [i, b] of h.bantahan.entries()) {
      const [baris] = await tx
        .insert(schema.argumen)
        .values({
          pemeriksaanId,
          kode: b.kode,
          pihak: "penguji",
          isi: susunIsiBantahan({ celah: b.celah, penilaian: b.penilaian, keteranganSistem: b.keteranganSistem }),
          urutan: n + i + 1,
          statusUji: b.status,
          syaratKurang: b.syaratKurang,
        })
        .returning({ id: schema.argumen.id });
      const ids = b.bukti.map((x) => idPerNomor.get(x)).filter((x): x is string => !!x);
      if (ids.length) await tx.insert(schema.argumenBukti).values(ids.map((buktiId, j) => ({ argumenId: baris.id, buktiId, urutan: j + 1 })));
    }
    await tx.insert(schema.logAktivitas).values({
      kasusId,
      sesiId,
      pemeriksaanId,
      pelaku: "agen",
      aksi: `Penguji menguji argumen. Kekuatan akhir: ${kekuatan}.`,
    });
    if (p.lanjutan > 0) await catatPerluDitinjau(tx, kasusId, sesiId, "hasil uji argumen diperbarui", pemeriksaanId);
  });
}

async function tandaiArgumenGagal(pemeriksaanId: string, kasusId: string, sesiId: string | null, kode: KodeGagal | "galat_internal") {
  const db = ambilDb();
  const [p] = await db
    .update(pemeriksaan)
    .set({ statusArgumen: "gagal", kodeGalatArgumen: kode, diperbaruiPada: sql`now()` })
    .where(and(eq(pemeriksaan.id, pemeriksaanId), eq(pemeriksaan.statusArgumen, "berjalan")))
    .returning({ id: pemeriksaan.id });
  if (!p) return;
  await db
    .update(langkahAgen)
    .set({ status: "gagal", hasil: `Berhenti: ${PESAN_GAGAL_LOG[kode]}.`, waktu: sql`now()` })
    .where(and(eq(langkahAgen.pemeriksaanId, pemeriksaanId), eq(langkahAgen.status, "berjalan")));
  await db.insert(schema.logAktivitas).values({
    kasusId,
    sesiId,
    pemeriksaanId,
    pelaku: "sistem",
    aksi: `Uji argumen gagal: ${PESAN_GAGAL_LOG[kode]}. Hasil pemeriksaan foto tetap tersimpan.`,
  });
}

/** Pembela lalu Penguji. Tidak pernah melempar galat; kegagalan dicatat di status_argumen. */
async function jalankanFaseArgumen(
  pemeriksaanId: string,
  o: { kunci: string; cfg: KonfigurasiAgen; anggaran: Anggaran; batasWaktuMs: number },
) {
  let info: { kasusId: string; sesiId: string | null } | null = null;
  try {
    const { p, masukan, pembelaTersimpan, idPerNomor } = await muatMasukanArgumen(pemeriksaanId);
    info = { kasusId: p.kasusId, sesiId: p.sesiId };
    const catatan = catatanDb(pemeriksaanId);
    const catat: CatatanArgumen = {
      mulai: (alat) => catatan.mulai(alat),
      pesan: catatan.pesan,
      selesai: catatan.selesai,
      gagal: catatan.gagal,
      panggilan: catatan.panggilan,
    };
    await jalankanUjiArgumen(
      masukan,
      {
        ...portPanggilDb(o.kunci, o.cfg),
        catat,
        anggaran: o.anggaran,
        simpanPembela: (h) => simpanPembelaDb(pemeriksaanId, p.kasusId, p.sesiId, h, idPerNomor),
        simpanPenguji: (h, kekuatan) => simpanPengujiDb(pemeriksaanId, p.kasusId, p.sesiId, h, kekuatan, idPerNomor),
      },
      { pembelaTersimpan, batasWaktuMs: o.batasWaktuMs },
    );
  } catch (e) {
    const kode = e instanceof GalatAgen ? e.kode : "galat_internal";
    if (!(e instanceof GalatAgen)) catatGalat("jalankanFaseArgumen", e instanceof Error ? new Error(e.name) : e);
    else console.warn(`[sanggah] uji argumen gagal kode=${kode}`);
    try {
      const [p] = info ? [info] : await ambilDb().select({ kasusId: pemeriksaan.kasusId, sesiId: pemeriksaan.sesiId }).from(pemeriksaan).where(eq(pemeriksaan.id, pemeriksaanId));
      if (p) await tandaiArgumenGagal(pemeriksaanId, p.kasusId, p.sesiId, kode);
    } catch (e2) {
      catatGalat("tandaiArgumenGagal", e2 instanceof Error ? new Error(e2.name) : e2);
    }
  }
}

/**
 * Lanjutkan uji argumen yang gagal (atau belum pernah jalan) tanpa membaca foto ulang.
 * Sekali per pemeriksaan, jatah baru 2 + 2, tidak dihitung ke kuota pemeriksaan sesi.
 */
export async function lanjutkanUjiArgumen(sesiId: string, alamat: string): Promise<string> {
  const k = await cariBarisKasus(sesiId, alamat);
  if (!k) throw new GalatPengguna("Kasus tidak ditemukan.", 404);
  if (k.contoh) throw new GalatPengguna(PESAN_KASUS_CONTOH_AI, 403);
  if (!process.env.GEMINI_API_KEY) throw new GalatPengguna("Pemeriksaan AI belum tersedia di server ini.", 503);
  await tandaiMacet(k.id);
  const cfg = konfigurasiDariEnv(process.env);
  if ((await sisaHarian(cfg.modelAgen)) < JATAH_LANJUTAN.utama) throw new GalatPengguna(pesanKuotaHabis(), 429);
  const db = ambilDb();
  return db.transaction(async (tx) => {
    await kunciKasus(tx, k.id);
    const [p] = await tx
      .select()
      .from(pemeriksaan)
      .where(and(eq(pemeriksaan.kasusId, k.id), eq(pemeriksaan.sesiId, sesiId)))
      .orderBy(desc(pemeriksaan.dibuatPada), desc(pemeriksaan.id))
      .limit(1);
    if (!p || p.sumber !== "ai" || p.status !== "selesai") throw new GalatPengguna("Belum ada hasil pemeriksaan AI untuk dilanjutkan.", 409);
    if (p.statusArgumen === "berjalan") throw new GalatPengguna("Uji argumen masih berjalan.", 409);
    if (p.statusArgumen === "selesai") throw new GalatPengguna("Uji argumen sudah selesai.", 409);
    if (p.lanjutan >= 1) {
      throw new GalatPengguna("Uji argumen hanya bisa dilanjutkan satu kali. Jalankan pemeriksaan baru bila perlu.", 409);
    }
    const [u] = await tx
      .update(pemeriksaan)
      .set({ statusArgumen: "berjalan", kodeGalatArgumen: null, lanjutan: sql`${pemeriksaan.lanjutan} + 1`, diperbaruiPada: sql`now()` })
      .where(and(eq(pemeriksaan.id, p.id), inArray(pemeriksaan.statusArgumen, ["gagal", "belum"]), eq(pemeriksaan.lanjutan, 0)))
      .returning({ id: pemeriksaan.id });
    if (!u) throw new GalatPengguna("Uji argumen masih berjalan.", 409);
    await tx.insert(schema.logAktivitas).values({
      kasusId: k.id,
      sesiId,
      pemeriksaanId: p.id,
      pelaku: "seller",
      aksi: "Melanjutkan uji argumen tanpa membaca foto ulang",
    });
    return p.id;
  });
}

/** Dijalankan di latar belakang (after). Tidak pernah melempar galat. */
export async function jalankanLanjutanArgumen(pemeriksaanId: string): Promise<void> {
  const kunci = process.env.GEMINI_API_KEY;
  const cfg = konfigurasiDariEnv(process.env);
  if (!kunci) {
    const [p] = await ambilDb().select({ kasusId: pemeriksaan.kasusId, sesiId: pemeriksaan.sesiId }).from(pemeriksaan).where(eq(pemeriksaan.id, pemeriksaanId));
    if (p) await tandaiArgumenGagal(pemeriksaanId, p.kasusId, p.sesiId, "layanan_ai").catch(() => {});
    return;
  }
  await jalankanFaseArgumen(pemeriksaanId, {
    kunci,
    cfg,
    anggaran: buatAnggaran(JATAH_LANJUTAN.utama, JATAH_LANJUTAN.ulangan),
    batasWaktuMs: cfg.batasWaktuPekerjaanMs,
  });
}
