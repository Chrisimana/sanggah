"use server";

import { and, desc, eq, gt, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { ambilDb, schema } from "@/db/klien";
import { keDbKekuatan } from "@/db/peta";
import { ATURAN_SHOPEE, ATURAN_VERSI } from "@/data/aturan-shopee";
import { DAFTAR_KEKUATAN, type KategoriRetur } from "@/lib/types";
import { GalatPengguna, jalankanAksi, type HasilAksi } from "./galat";
import {
  cariBarisKasus,
  MAKS_KASUS_AKTIF_GLOBAL,
  MAKS_KASUS_PER_SESI,
  UMUR_KASUS_JAM,
} from "./kasus-repo";
import { ambilSesiId, pastikanSesi } from "./sesi";

/** Kunci advisory global untuk batas 100 kasus pengunjung aktif. */
const KUNCI_KUOTA_GLOBAL = 7_241_001;

const teks = (min: number, maks: number, nama: string) =>
  z
    .string({ error: `${nama} wajib diisi.` })
    .trim()
    .min(min, `${nama} minimal ${min} karakter.`)
    .max(maks, `${nama} maksimal ${maks} karakter.`);

const opsional = (maks: number, nama: string) =>
  z
    .string()
    .trim()
    .max(maks, `${nama} maksimal ${maks} karakter.`)
    .transform((v) => v || null);

const POLA_WAKTU = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;
/** Input waktu dari formulir dibaca sebagai WIB (UTC+7), lalu disimpan sebagai UTC. */
const keWib = (v: string) => new Date(POLA_TANGGAL.test(v) ? `${v}T00:00:00+07:00` : `${v}:00+07:00`);

const tanggalOpsional = z
  .string()
  .trim()
  .refine((v) => v === "" || POLA_TANGGAL.test(v), "Format tanggal tidak valid.")
  .transform((v) => (v ? keWib(v) : null));

const SkemaChat = z
  .array(
    z.object({
      dari: z.enum(["pembeli", "seller"]),
      isi: teks(1, 500, "Isi chat"),
    }),
  )
  .max(20, "Maksimal 20 pesan chat.");

const SkemaKasusBaru = z.object({
  nomorPesanan: teks(3, 40, "Nomor pesanan"),
  produk: teks(2, 120, "Nama produk"),
  varian: opsional(80, "Varian"),
  jumlah: z.coerce.number({ error: "Jumlah harus angka." }).int("Jumlah harus bilangan bulat.").min(1).max(999),
  harga: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : Number(v)))
    .refine((v) => v === null || (Number.isInteger(v) && v >= 0 && v <= 100_000_000), "Harga tidak valid."),
  kategori: z.enum(Object.keys(ATURAN_SHOPEE) as [KategoriRetur, ...KategoriRetur[]], {
    error: "Pilih kategori retur.",
  }),
  alasanPembeli: teks(3, 500, "Alasan retur"),
  tuntutan: teks(3, 200, "Tuntutan pembeli"),
  /** Pernyataan seller (opsional). Disimpan sebagai data, bukan bukti. */
  klaimSeller: opsional(200, "Klaim Anda"),
  batasBanding: z
    .string({ error: "Batas waktu banding wajib diisi." })
    .regex(POLA_WAKTU, "Isi batas waktu banding dari Seller Centre.")
    .transform(keWib)
    .refine((d) => d.getTime() > Date.now(), "Batas waktu banding sudah lewat.")
    .refine((d) => d.getTime() < Date.now() + 365 * 86_400_000, "Batas waktu banding terlalu jauh."),
  dikirim: tanggalOpsional,
  returDiajukan: tanggalOpsional,
  paketReturDiterima: tanggalOpsional,
  chat: z
    .string()
    .default("[]")
    .transform((v, ctx) => {
      try {
        return JSON.parse(v) as unknown;
      } catch {
        ctx.addIssue({ code: "custom", message: "Data chat tidak valid." });
        return z.NEVER;
      }
    })
    .pipe(SkemaChat),
  konfirmasiSimulasi: z.literal("ya", {
    error: "Centang pernyataan bahwa data dan foto ini simulasi.",
  }),
});

export type HasilBuatKasus = HasilAksi<{ id: string }> & { galatIsian?: Record<string, string> };

export async function buatKasus(_: unknown, formData: FormData): Promise<HasilBuatKasus> {
  const mentah = Object.fromEntries(
    [...formData.entries()].filter(([, v]) => typeof v === "string"),
  ) as Record<string, string>;
  const hasil = SkemaKasusBaru.safeParse(mentah);
  if (!hasil.success) {
    const galatIsian: Record<string, string> = {};
    for (const i of hasil.error.issues) {
      const kunci = String(i.path[0] ?? "umum");
      galatIsian[kunci] ??= i.message;
    }
    return { ok: false, pesan: "Periksa lagi isian yang ditandai.", galatIsian };
  }
  const d = hasil.data;

  return jalankanAksi("buatKasus", async () => {
    const sesiId = await pastikanSesi();
    const db = ambilDb();
    const id = await db.transaction(async (tx) => {
      // Batas global dikunci dengan advisory lock; batas per sesi dengan kunci baris sesi.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(${KUNCI_KUOTA_GLOBAL})`);
      const [s] = await tx.select().from(schema.sesi).where(eq(schema.sesi.id, sesiId)).for("update");
      if (!s) throw new GalatPengguna("Sesi tidak ditemukan. Muat ulang halaman lalu coba lagi.");
      if (s.jumlahKasusDibuat >= MAKS_KASUS_PER_SESI) {
        throw new GalatPengguna(
          `Batas ${MAKS_KASUS_PER_SESI} kasus baru untuk sesi ini sudah tercapai. Anda tetap bisa memakai kasus contoh.`,
        );
      }
      const [aktif] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(schema.kasus)
        .where(and(eq(schema.kasus.contoh, false), gt(schema.kasus.kedaluwarsaPada, sql`now()`)));
      if ((aktif?.n ?? 0) >= MAKS_KASUS_AKTIF_GLOBAL) {
        throw new GalatPengguna(
          `Demo sedang penuh: sudah ada ${MAKS_KASUS_AKTIF_GLOBAL} kasus pengunjung aktif. Coba lagi beberapa jam lagi, atau pakai kasus contoh.`,
        );
      }
      const [k] = await tx
        .insert(schema.kasus)
        .values({
          sesiId,
          contoh: false,
          aturanId: d.kategori,
          aturanVersi: ATURAN_VERSI,
          nomorPesanan: d.nomorPesanan,
          judul: d.produk,
          produk: d.produk,
          varian: d.varian,
          jumlah: d.jumlah,
          harga: d.harga,
          alasanPembeli: d.alasanPembeli,
          tuntutan: d.tuntutan,
          klaimSeller: d.klaimSeller,
          dikirimPada: d.dikirim,
          returDiajukanPada: d.returDiajukan,
          paketReturDiterimaPada: d.paketReturDiterima,
          batasBanding: d.batasBanding,
          konfirmasiSimulasiPada: sql`now()`,
          kedaluwarsaPada: sql`now() + make_interval(hours => ${UMUR_KASUS_JAM})`,
        })
        .returning({ id: schema.kasus.id });
      if (d.chat.length) {
        await tx
          .insert(schema.pesanChat)
          .values(d.chat.map((c, i) => ({ kasusId: k.id, urutan: i + 1, dari: c.dari, isi: c.isi })));
      }
      await tx
        .update(schema.sesi)
        .set({ jumlahKasusDibuat: sql`${schema.sesi.jumlahKasusDibuat} + 1` })
        .where(eq(schema.sesi.id, sesiId));
      await tx.insert(schema.logAktivitas).values({
        kasusId: k.id,
        sesiId,
        pelaku: "seller",
        aksi: `Membuat kasus ${d.nomorPesanan} (${ATURAN_SHOPEE[d.kategori].judul})`,
      });
      return k.id;
    });
    return { id };
  });
}

const SkemaKeputusan = z
  .object({
    kasus: z.string().min(1).max(64),
    pemeriksaanId: z.uuid(),
    aksi: z.enum(["setujui", "ubah", "tolak", "batal"]),
    kekuatanSeller: z.enum(DAFTAR_KEKUATAN as unknown as ["Kuat", "Perlu bukti", "Lemah"]).optional(),
    catatan: z.string().trim().max(300, "Catatan maksimal 300 karakter.").optional(),
  })
  .refine((v) => (v.aksi === "ubah") === !!v.kekuatanSeller, "Pilih penilaian Anda.");

export type InputKeputusan = z.input<typeof SkemaKeputusan>;

const LABEL_LOG = {
  setujui: "Menyetujui pengajuan banding",
  ubah: "Mengubah penilaian agen",
  tolak: "Menolak pengajuan banding",
  batal: "Membatalkan keputusan",
} as const;

export async function putuskan(input: InputKeputusan): Promise<HasilAksi<null>> {
  const hasil = SkemaKeputusan.safeParse(input);
  if (!hasil.success) return { ok: false, pesan: hasil.error.issues[0]?.message ?? "Isian tidak valid." };
  const d = hasil.data;

  return jalankanAksi("putuskan", async () => {
    // Cek kepemilikan sebelum membuat sesi, agar alamat asal tidak membuat sesi baru.
    const sesiLama = await ambilSesiId();
    const kLama = await cariBarisKasus(sesiLama, d.kasus);
    if (!kLama) throw new GalatPengguna("Kasus tidak ditemukan.", 404);
    const sesiId = await pastikanSesi();
    const k = await cariBarisKasus(sesiId, d.kasus);
    if (!k) throw new GalatPengguna("Kasus tidak ditemukan.", 404);

    const db = ambilDb();
    await db.transaction(async (tx) => {
      const [p] = await tx
        .select({ id: schema.pemeriksaan.id, status: schema.pemeriksaan.status })
        .from(schema.pemeriksaan)
        .where(
          and(
            eq(schema.pemeriksaan.id, d.pemeriksaanId),
            eq(schema.pemeriksaan.kasusId, k.id),
            or(isNull(schema.pemeriksaan.sesiId), eq(schema.pemeriksaan.sesiId, sesiId)),
          ),
        );
      if (!p) throw new GalatPengguna("Hasil pemeriksaan tidak ditemukan.", 404);
      if (p.status !== "selesai") throw new GalatPengguna("Pemeriksaan belum selesai, jadi belum bisa diputuskan.");

      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`${sesiId}:${p.id}`}, 0))`);
      const [terakhir] = await tx
        .select({ aksi: schema.keputusan.aksi })
        .from(schema.keputusan)
        .where(and(eq(schema.keputusan.sesiId, sesiId), eq(schema.keputusan.pemeriksaanId, p.id)))
        .orderBy(desc(schema.keputusan.dibuatPada), desc(schema.keputusan.id))
        .limit(1);
      const adaAktif = !!terakhir && terakhir.aksi !== "batal";
      if (d.aksi === "batal" && !adaAktif) throw new GalatPengguna("Belum ada keputusan untuk dibatalkan.");
      if (d.aksi !== "batal" && adaAktif) {
        throw new GalatPengguna("Kasus ini sudah Anda putuskan. Batalkan dulu untuk memilih ulang.");
      }

      await tx.insert(schema.keputusan).values({
        pemeriksaanId: p.id,
        sesiId,
        aksi: d.aksi,
        kekuatanSeller: d.kekuatanSeller ? keDbKekuatan(d.kekuatanSeller) : null,
        catatan: d.catatan || null,
      });
      let aksi: string = LABEL_LOG[d.aksi];
      if (d.kekuatanSeller) aksi += ` menjadi "${d.kekuatanSeller}"`;
      if (d.catatan) aksi += `. Catatan: ${d.catatan}`;
      await tx.insert(schema.logAktivitas).values({
        kasusId: k.id,
        sesiId,
        pemeriksaanId: p.id,
        pelaku: "seller",
        aksi,
      });
    });
    return null;
  });
}
