import "server-only";
import { randomUUID } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { ambilDb, schema } from "@/db/klien";
import { JENIS_FOTO_UNGGAH, LABEL_JENIS_FOTO } from "@/lib/types";
import { MAKS_BYTE_FOTO, periksaGambar, TIPE_GAMBAR } from "@/lib/validasi-gambar";
import { catatGalat, GalatPengguna } from "./galat-dasar";
import { MAKS_FOTO, syaratSlotTerpakai } from "./kasus-repo";
import { catatPerluDitinjau } from "./keputusan-repo";
import { bacaObjek, hapusObjek, infoObjek, salinObjek, UMUR_URL_UNGGAH_DETIK, urlUnggah } from "./storage";

/**
 * Alur unggah foto bukti:
 * 1. pesanSlot: kunci baris kasus, hitung foto sah + reservasi aktif (< 6), buat baris bukti
 *    "menunggu_unggah" dengan kunci SEMENTARA, beri URL PUT (tipe dan ukuran ikut ditandatangani).
 * 2. Browser mengunggah ke kunci sementara.
 * 3. konfirmasi: periksa ukuran dan isi berkas sementara, salin ke kunci FINAL (tidak pernah punya URL PUT),
 *    periksa ulang salinannya, hapus yang sementara, lalu beri nomor B di dalam transaksi berkunci.
 */

export const SkemaPesanSlot = z.object({
  jenis: z.enum(JENIS_FOTO_UNGGAH, { error: "Jenis foto tidak dikenal." }),
  tipeKonten: z.enum(TIPE_GAMBAR, { error: "Hanya JPEG atau WebP yang diterima." }),
  ukuran: z
    .number({ error: "Ukuran berkas tidak valid." })
    .int()
    .min(1, "Berkas kosong.")
    .max(MAKS_BYTE_FOTO, "Foto lebih dari 2 MB setelah dikecilkan."),
});

const kunciSementara = (kasusId: string, buktiId: string) => `tmp/${kasusId}/${buktiId}`;
/** Kunci final unik per percobaan konfirmasi, sehingga objek yang sudah sah tidak pernah bisa ditimpa. */
const kunciFinal = (kasusId: string, buktiId: string) => `bukti/${kasusId}/${buktiId}/${randomUUID()}`;

/** Kasus milik sesi yang masih aktif (bukan contoh, belum kedaluwarsa). */
function syaratKasusMilik(sesiId: string, kasusId: string) {
  return and(
    eq(schema.kasus.id, kasusId),
    eq(schema.kasus.sesiId, sesiId),
    eq(schema.kasus.contoh, false),
    gt(schema.kasus.kedaluwarsaPada, sql`now()`),
  );
}

export async function pesanSlot(sesiId: string, kasusId: string, input: z.infer<typeof SkemaPesanSlot>) {
  const db = ambilDb();
  const buktiId = randomUUID();
  const kunci = kunciSementara(kasusId, buktiId);

  await db.transaction(async (tx) => {
    const [k] = await tx
      .select({ id: schema.kasus.id })
      .from(schema.kasus)
      .where(syaratKasusMilik(sesiId, kasusId))
      .for("update");
    if (!k) throw new GalatPengguna("Kasus tidak ditemukan.", 404);
    const [terpakai] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(schema.bukti)
      .where(and(eq(schema.bukti.kasusId, kasusId), syaratSlotTerpakai));
    if ((terpakai?.n ?? 0) >= MAKS_FOTO) {
      throw new GalatPengguna(`Maksimal ${MAKS_FOTO} foto per kasus.`, 409);
    }
    await tx.insert(schema.bukti).values({
      id: buktiId,
      kasusId,
      jenis: input.jenis,
      status: "menunggu_unggah",
      kunciSementara: kunci,
      tipeKonten: input.tipeKonten,
      ukuranByte: input.ukuran,
      judul: LABEL_JENIS_FOTO[input.jenis],
      sumber: input.jenis === "klaim_pembeli" ? "pembeli" : "seller",
    });
  });

  const url = await urlUnggah(kunci, input.tipeKonten, input.ukuran);
  return { buktiId, url, tipeKonten: input.tipeKonten, berlakuDetik: UMUR_URL_UNGGAH_DETIK };
}

async function tolakBukti(sesiId: string, b: { id: string; kasusId: string }, alasan: string, kunci: string[]) {
  for (const k of kunci) {
    await hapusObjek(k).catch((e) => catatGalat("hapusObjek saat menolak", e));
  }
  const db = ambilDb();
  await db
    .update(schema.bukti)
    .set({ status: "ditolak", alasanTolak: alasan, kunciSementara: null, kunciObjek: null })
    .where(and(eq(schema.bukti.id, b.id), eq(schema.bukti.status, "menunggu_unggah")));
  await db.insert(schema.logAktivitas).values({
    kasusId: b.kasusId,
    sesiId,
    pelaku: "sistem",
    aksi: `Foto ditolak: ${alasan}`,
  });
}

async function periksaObjek(kunci: string, tipe: string): Promise<string | null> {
  const info = await infoObjek(kunci);
  if (!info) return "Foto belum sampai di penyimpanan. Coba unggah lagi.";
  if (info.ukuran > MAKS_BYTE_FOTO) return "Berkas lebih dari 2 MB.";
  if (info.ukuran === 0) return "Berkas kosong.";
  const isi = await bacaObjek(kunci, MAKS_BYTE_FOTO);
  const hasil = periksaGambar(isi, tipe);
  return hasil.ok ? null : hasil.alasan;
}

export async function konfirmasiUnggah(sesiId: string, buktiId: string) {
  const db = ambilDb();
  const [b] = await db
    .select({
      id: schema.bukti.id,
      kasusId: schema.bukti.kasusId,
      status: schema.bukti.status,
      jenis: schema.bukti.jenis,
      kunciSementara: schema.bukti.kunciSementara,
      tipeKonten: schema.bukti.tipeKonten,
    })
    .from(schema.bukti)
    .innerJoin(schema.kasus, eq(schema.kasus.id, schema.bukti.kasusId))
    .where(
      and(
        eq(schema.bukti.id, buktiId),
        eq(schema.kasus.sesiId, sesiId),
        eq(schema.kasus.contoh, false),
        gt(schema.kasus.kedaluwarsaPada, sql`now()`),
      ),
    );
  if (!b) throw new GalatPengguna("Foto tidak ditemukan.", 404);
  if (b.status !== "menunggu_unggah" || !b.kunciSementara || !b.tipeKonten) {
    throw new GalatPengguna("Foto ini sudah diproses.", 409);
  }

  // Pemeriksaan pertama pada berkas sementara.
  const alasan1 = await periksaObjek(b.kunciSementara, b.tipeKonten);
  if (alasan1) {
    if (alasan1.startsWith("Foto belum sampai")) throw new GalatPengguna(alasan1, 409);
    await tolakBukti(sesiId, b, alasan1, [b.kunciSementara]);
    throw new GalatPengguna(alasan1, 422);
  }

  // Salin ke kunci final, periksa ulang salinannya, lalu hapus yang sementara.
  const final = kunciFinal(b.kasusId, b.id);
  await salinObjek(b.kunciSementara, final, b.tipeKonten);
  const alasan2 = await periksaObjek(final, b.tipeKonten);
  if (alasan2) {
    await tolakBukti(sesiId, b, alasan2, [b.kunciSementara, final]);
    throw new GalatPengguna(alasan2, 422);
  }
  const info = await infoObjek(final);
  await hapusObjek(b.kunciSementara);

  // Beri nomor B secara berurutan, di bawah kunci baris kasus.
  const nomor = await db.transaction(async (tx) => {
    const [k] = await tx
      .select({ id: schema.kasus.id, nomorTerakhir: schema.kasus.nomorBuktiTerakhir })
      .from(schema.kasus)
      .where(syaratKasusMilik(sesiId, b.kasusId))
      .for("update");
    if (!k) throw new GalatPengguna("Kasus sudah tidak aktif.", 410);
    const [masih] = await tx
      .select({ status: schema.bukti.status })
      .from(schema.bukti)
      .where(eq(schema.bukti.id, b.id));
    // Konfirmasi ganda: permintaan lain sudah memproses foto ini. Jangan sentuh objeknya.
    if (masih?.status !== "menunggu_unggah") return null;
    const [sah] = await tx
      .select({ n: sql<number>`count(*)::int`, maks: sql<number>`coalesce(max(${schema.bukti.nomor}), 0)::int` })
      .from(schema.bukti)
      .where(and(eq(schema.bukti.kasusId, b.kasusId), eq(schema.bukti.status, "sah")));
    if ((sah?.n ?? 0) >= MAKS_FOTO) throw new GalatPengguna(`Maksimal ${MAKS_FOTO} foto per kasus.`, 409);
    // Nomor B tidak pernah dipakai ulang, walau foto dengan nomor terbesar sudah dihapus.
    const nomorBaru = Math.max(k.nomorTerakhir, sah?.maks ?? 0) + 1;
    await tx.update(schema.kasus).set({ nomorBuktiTerakhir: nomorBaru }).where(eq(schema.kasus.id, b.kasusId));
    await tx
      .update(schema.bukti)
      .set({
        status: "sah",
        nomor: nomorBaru,
        kunciObjek: final,
        kunciSementara: null,
        ukuranByte: info?.ukuran ?? null,
        disahkanPada: sql`now()`,
      })
      .where(eq(schema.bukti.id, b.id));
    await tx.insert(schema.logAktivitas).values({
      kasusId: b.kasusId,
      sesiId,
      pelaku: "seller",
      aksi: `Mengunggah foto B${nomorBaru} (${LABEL_JENIS_FOTO[b.jenis]})`,
    });
    await catatPerluDitinjau(tx, b.kasusId, sesiId, `foto baru B${nomorBaru} ditambahkan`);
    return nomorBaru;
  }).catch(async (e) => {
    // Nomor gagal diberikan: buang salinan final agar tidak ada objek tanpa pemilik.
    if (e instanceof GalatPengguna) await tolakBukti(sesiId, b, e.message, [final]);
    else await hapusObjek(final).catch(() => {});
    throw e;
  });

  if (nomor === null) {
    await hapusObjek(final).catch((e) => catatGalat("hapus salinan ganda", e));
    throw new GalatPengguna("Foto ini sudah diproses.", 409);
  }
  return { nomor, kode: `B${nomor}` };
}

/** Batalkan reservasi yang gagal diunggah, agar slotnya kembali. */
export async function batalkanUnggah(sesiId: string, buktiId: string) {
  const db = ambilDb();
  const [b] = await db
    .select({ id: schema.bukti.id, kasusId: schema.bukti.kasusId, status: schema.bukti.status, kunci: schema.bukti.kunciSementara })
    .from(schema.bukti)
    .innerJoin(schema.kasus, eq(schema.kasus.id, schema.bukti.kasusId))
    .where(and(eq(schema.bukti.id, buktiId), eq(schema.kasus.sesiId, sesiId), eq(schema.kasus.contoh, false)));
  if (!b) throw new GalatPengguna("Foto tidak ditemukan.", 404);
  if (b.status !== "menunggu_unggah") return;
  if (b.kunci) await hapusObjek(b.kunci).catch((e) => catatGalat("hapus saat batal", e));
  await db
    .update(schema.bukti)
    .set({ status: "ditolak", alasanTolak: "Dibatalkan sebelum selesai diunggah", kunciSementara: null })
    .where(and(eq(schema.bukti.id, b.id), eq(schema.bukti.status, "menunggu_unggah")));
}

// ---------- Hapus foto dan ganti jenis (E6) ----------

export const ALASAN_DIHAPUS_SELLER = "Dihapus seller";
export const PESAN_FOTO_TERKUNCI =
  "Foto ini terkunci karena kasus sudah pernah diperiksa AI. Anda tetap bisa menambah foto untuk periksa ulang.";

/**
 * Ambil bukti sah milik sesi di bawah kunci baris kasus, dan pastikan belum ada pemeriksaan AI apa pun
 * (termasuk yang gagal). Kunci baris yang sama dipakai saat memulai pemeriksaan, jadi keduanya berurutan.
 */
async function buktiBolehDiubah(
  tx: Parameters<Parameters<ReturnType<typeof ambilDb>["transaction"]>[0]>[0],
  sesiId: string,
  buktiId: string,
) {
  const [b] = await tx.select().from(schema.bukti).where(eq(schema.bukti.id, buktiId));
  if (!b) throw new GalatPengguna("Foto tidak ditemukan.", 404);
  const [k] = await tx.select({ id: schema.kasus.id }).from(schema.kasus).where(syaratKasusMilik(sesiId, b.kasusId)).for("update");
  if (!k) throw new GalatPengguna("Foto tidak ditemukan.", 404);
  // Baca ulang setelah mengunci kasus.
  const [kini] = await tx.select().from(schema.bukti).where(eq(schema.bukti.id, buktiId));
  if (!kini || kini.status !== "sah" || kini.nomor === null) throw new GalatPengguna("Foto ini sudah tidak ada.", 409);
  const [ai] = await tx
    .select({ id: schema.pemeriksaan.id })
    .from(schema.pemeriksaan)
    .where(and(eq(schema.pemeriksaan.kasusId, b.kasusId), eq(schema.pemeriksaan.sumber, "ai")))
    .limit(1);
  if (ai) throw new GalatPengguna(PESAN_FOTO_TERKUNCI, 409);
  return kini;
}

/**
 * Hapus foto sebelum pemeriksaan AI pertama. Baris tidak dihapus: statusnya menjadi "ditolak" (Dihapus seller)
 * dengan kunci objek tetap tercatat sampai berkas di bucket benar-benar terhapus. Jika penghapusan di bucket
 * gagal, baris itu tetap ditemukan pembersihan (lihat bersihkanFotoDihapus) dan saat kasus kedaluwarsa.
 */
export async function hapusBukti(sesiId: string, buktiId: string): Promise<{ kode: string }> {
  const db = ambilDb();
  const b = await db.transaction(async (tx) => {
    const kini = await buktiBolehDiubah(tx, sesiId, buktiId);
    await tx
      .update(schema.bukti)
      .set({ status: "ditolak", nomor: null, alasanTolak: ALASAN_DIHAPUS_SELLER })
      .where(eq(schema.bukti.id, buktiId));
    await tx.insert(schema.logAktivitas).values({
      kasusId: kini.kasusId,
      sesiId,
      pelaku: "seller",
      aksi: `Menghapus foto B${kini.nomor} (${LABEL_JENIS_FOTO[kini.jenis]})`,
    });
    return kini;
  });
  if (b.kunciObjek) {
    try {
      await hapusObjek(b.kunciObjek);
      await db.update(schema.bukti).set({ kunciObjek: null }).where(eq(schema.bukti.id, buktiId));
    } catch (e) {
      // Berkas tetap tercatat di baris (kunci_objek) sehingga bisa dibersihkan nanti.
      catatGalat("hapusBukti bucket", e instanceof Error ? new Error(e.name) : e);
    }
  }
  return { kode: `B${b.nomor}` };
}

export async function gantiJenisBukti(sesiId: string, buktiId: string, jenis: (typeof JENIS_FOTO_UNGGAH)[number]) {
  const db = ambilDb();
  return db.transaction(async (tx) => {
    const kini = await buktiBolehDiubah(tx, sesiId, buktiId);
    if (kini.jenis === jenis) return { kode: `B${kini.nomor}` };
    await tx.update(schema.bukti).set({ jenis, judul: LABEL_JENIS_FOTO[jenis] }).where(eq(schema.bukti.id, buktiId));
    await tx.insert(schema.logAktivitas).values({
      kasusId: kini.kasusId,
      sesiId,
      pelaku: "seller",
      aksi: `Mengganti jenis foto B${kini.nomor}: ${LABEL_JENIS_FOTO[kini.jenis]} menjadi ${LABEL_JENIS_FOTO[jenis]}`,
    });
    return { kode: `B${kini.nomor}` };
  });
}
