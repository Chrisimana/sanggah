"use server";

import { and, asc, eq, gt, sql } from "drizzle-orm";
import { after } from "next/server";
import { z } from "zod";
import { ambilDb, schema } from "@/db/klien";
import { bersihkanKasusKedaluwarsa, type DbPembersihan } from "@/db/pembersihan";
import { catatPembersihan } from "./log-pembersihan";
import { pembersihanKecilAktif } from "@/lib/jadwal-bersih";
import { TEKS_PERNYATAAN_DATA } from "@/lib/label-kasus";
import { samarkanKontak } from "@/lib/samarkan";
import { dariDbKekuatan, keDbKekuatan } from "@/db/peta";
import { MAKS_TEKS_ARGUMEN, teksSellerUntukDisimpan } from "@/lib/keputusan";
import { ATURAN_SHOPEE, ATURAN_VERSI } from "@/data/aturan-shopee";
import { DAFTAR_KEKUATAN, type KategoriRetur } from "@/lib/types";
import { catatGalat, GalatPengguna, jalankanAksi, type HasilAksi } from "./galat";
import {
  cariBarisKasus,
  MAKS_KASUS_AKTIF_GLOBAL,
  MAKS_KASUS_PER_SESI,
  UMUR_KASUS_JAM,
} from "./kasus-repo";
import { keadaanKeputusan } from "./keputusan-repo";
import { ambilSesiId, pastikanSesi } from "./sesi";
import { ambilStorage } from "./storage";

/** Kunci advisory global untuk batas 100 kasus pengunjung aktif. */
const KUNCI_KUOTA_GLOBAL = 7_241_001;

/** Nomor telepon dan email di teks bebas disamarkan SEBELUM batas panjang diperiksa dan sebelum disimpan. */
const samarkan = (v: string) => samarkanKontak(v).teks;

const teks = (min: number, maks: number, nama: string) =>
  z
    .string({ error: `${nama} wajib diisi.` })
    .trim()
    .transform(samarkan)
    .pipe(z.string().min(min, `${nama} minimal ${min} karakter.`).max(maks, `${nama} maksimal ${maks} karakter.`));

/** Teks tanpa penyamaran: hanya untuk nomor pesanan (dibutuhkan seller di berkas banding, tidak dikirim ke AI). */
const teksPolos = (min: number, maks: number, nama: string) =>
  z
    .string({ error: `${nama} wajib diisi.` })
    .trim()
    .min(min, `${nama} minimal ${min} karakter.`)
    .max(maks, `${nama} maksimal ${maks} karakter.`);

const opsional = (maks: number, nama: string) =>
  z
    .string()
    .trim()
    .transform(samarkan)
    .pipe(z.string().max(maks, `${nama} maksimal ${maks} karakter.`))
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
  nomorPesanan: teksPolos(3, 40, "Nomor pesanan"),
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
  pernyataanData: z.literal("ya", {
    error: `Centang pernyataan: ${TEKS_PERNYATAAN_DATA}`,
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
          pernyataanDataPada: sql`now()`,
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
        aksi: `Membuat kasus (${ATURAN_SHOPEE[d.kategori].judul})`,
      });
      return k.id;
    });
    // Pembersihan kecil kasus kedaluwarsa setelah respons terkirim: tidak memperlambat seller.
    // Cron tiga kali sehari tetap ada; ini hanya agar kasus lama terhapus lebih cepat.
    if (pembersihanKecilAktif()) after(bersihkanKecil);
    return { id };
  });
}

/** Batas pembersihan kecil per kasus baru: satu batch berisi paling banyak 5 kasus kedaluwarsa. */
const BATAS_BERSIH_KECIL = { batch: 5, putaran: 1 } as const;

async function bersihkanKecil() {
  try {
    const { s3, bucket } = ambilStorage();
    const h = await bersihkanKasusKedaluwarsa({ db: ambilDb() as unknown as DbPembersihan, s3, bucket, batas: BATAS_BERSIH_KECIL });
    if (h.kasus || h.objekFoto) await catatPembersihan({ sumber: "kasus_baru", kasus: h.kasus, objekFoto: h.objekFoto });
  } catch (e) {
    const kode = catatGalat("bersihkanKecil", e);
    await catatPembersihan({ sumber: "kasus_baru", galat: `gagal_${kode}` });
  }
}

const SkemaKeputusan = z
  .object({
    kasus: z.string().min(1).max(64),
    pemeriksaanId: z.uuid(),
    aksi: z.enum(["setujui", "ubah", "tolak", "batal"]),
    kekuatanSeller: z.enum(DAFTAR_KEKUATAN as unknown as ["Kuat", "Perlu bukti", "Lemah"]).optional(),
    catatan: z.string().trim().transform(samarkan).pipe(z.string().max(300, "Catatan maksimal 300 karakter.")).optional(),
    /** Kunci per kiriman formulir dari browser: kiriman ganda dengan kunci sama tidak membuat baris baru. */
    kunci: z.uuid(),
    /** Hanya Setujui: semua argumen Pembela pemeriksaan ini, dipakai atau tidak, dengan teks akhirnya. */
    argumen: z
      .array(
        z.object({
          argumenId: z.uuid(),
          dipakai: z.boolean(),
          teks: z.string().max(2_000).transform(samarkan),
        }),
      )
      .max(10)
      .optional(),
  })
  .refine((v) => (v.aksi === "ubah") === !!v.kekuatanSeller, "Pilih penilaian Anda.")
  .refine((v) => v.aksi === "setujui" || v.argumen === undefined, "Argumen hanya dikirim saat menyetujui.");

export type InputKeputusan = z.input<typeof SkemaKeputusan>;

const PESAN_USANG =
  "Hasil pemeriksaan kasus ini sudah diperbarui sejak halaman dibuka. Hasil terbaru sudah dimuat; tinjau lagi sebelum memutuskan.";

function daftarKode(kode: string[]) {
  return kode.length ? kode.join(", ") : "";
}

export async function putuskan(input: InputKeputusan): Promise<HasilAksi<{ keputusanId: string }>> {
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
    const keputusanId = await db.transaction(async (tx) => {
      // Satu kunci per sesi dan kasus: keputusan, kiriman ganda, dan pemeriksaan yang selesai bersamaan berurutan.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`keputusan:${sesiId}:${k.id}`}, 0))`);

      const [sama] = await tx
        .select({ id: schema.keputusan.id, pemeriksaanId: schema.keputusan.pemeriksaanId, aksi: schema.keputusan.aksi })
        .from(schema.keputusan)
        .where(and(eq(schema.keputusan.sesiId, sesiId), eq(schema.keputusan.kunciPermintaan, d.kunci)));
      if (sama) {
        if (sama.pemeriksaanId !== d.pemeriksaanId || sama.aksi !== d.aksi) {
          throw new GalatPengguna("Kiriman ini tidak cocok dengan keputusan sebelumnya. Muat ulang halaman lalu coba lagi.");
        }
        return sama.id; // kiriman ganda: hasil sama, tanpa baris baru
      }

      // Jangan percaya data dari browser: periksa ulang bahwa pemeriksaan ini masih yang terbaru dan selesai.
      const kd = await keadaanKeputusan(tx, sesiId, k.id);
      const p = kd.daftar.find((x) => x.id === d.pemeriksaanId);
      if (!p) throw new GalatPengguna("Hasil pemeriksaan tidak ditemukan.", 404);
      if (kd.terbaru && (kd.terbaru.status === "menunggu" || kd.terbaru.status === "berjalan")) {
        throw new GalatPengguna("Pemeriksaan AI sedang berjalan. Tunggu sampai selesai, lalu putuskan.", 409, true);
      }
      if (!kd.acuan || kd.acuan.id !== p.id) throw new GalatPengguna(PESAN_USANG, 409, true);
      if (p.statusArgumen === "berjalan") {
        throw new GalatPengguna("Pembela dan Penguji masih bekerja. Tunggu sampai selesai, lalu putuskan.", 409, true);
      }
      if (d.aksi === "batal" && !kd.aktif && !kd.penilaianSeller) {
        throw new GalatPengguna("Belum ada keputusan untuk dibatalkan.", 409, true);
      }

      // Setujui: argumen harus persis argumen Pembela milik pemeriksaan ini. Teks AI diambil dari database.
      let barisArgumen: Omit<typeof schema.keputusanArgumen.$inferInsert, "keputusanId">[] = [];
      let teksLog = "";
      if (d.aksi === "setujui") {
        const milik = await tx
          .select({ id: schema.argumen.id, kode: schema.argumen.kode, isi: schema.argumen.isi, urutan: schema.argumen.urutan })
          .from(schema.argumen)
          .where(and(eq(schema.argumen.pemeriksaanId, p.id), eq(schema.argumen.pihak, "pembela")))
          .orderBy(asc(schema.argumen.urutan));
        const kiriman = d.argumen ?? [];
        const peta = new Map(milik.map((a) => [a.id, a]));
        if (new Set(kiriman.map((a) => a.argumenId)).size !== kiriman.length) {
          throw new GalatPengguna("Ada argumen yang terkirim dua kali. Muat ulang halaman lalu coba lagi.");
        }
        if (kiriman.some((a) => !peta.has(a.argumenId))) {
          throw new GalatPengguna("Ada argumen yang bukan milik hasil pemeriksaan ini. Hasil terbaru sudah dimuat.", 409, true);
        }
        if (kiriman.length !== milik.length) throw new GalatPengguna(PESAN_USANG, 409, true);
        const diubah: string[] = [];
        const dipakai: string[] = [];
        barisArgumen = [];
        for (const [i, a] of milik.entries()) {
          const x = kiriman.find((y) => y.argumenId === a.id)!;
          let teksSeller: string | null = null;
          if (x.dipakai) {
            const t = teksSellerUntukDisimpan(a.isi, x.teks);
            if (!t.ok) {
              throw new GalatPengguna(
                t.pesan === "kosong"
                  ? `Teks argumen ${a.kode} kosong. Isi teksnya atau hapus centangnya.`
                  : `Teks argumen ${a.kode} maksimal ${MAKS_TEKS_ARGUMEN} karakter.`,
              );
            }
            teksSeller = t.teks;
            dipakai.push(a.kode);
            if (teksSeller) diubah.push(a.kode);
          }
          barisArgumen.push({ argumenId: a.id, kode: a.kode, urutan: i + 1, dipakai: x.dipakai, teksAi: a.isi, teksSeller });
        }
        teksLog = dipakai.length
          ? `Menyetujui pengajuan banding dengan argumen ${daftarKode(dipakai)} dari ${milik.length}`
          : milik.length
            ? "Menyetujui pengajuan banding tanpa argumen (tidak ada yang dicentang)"
            : "Menyetujui pengajuan banding tanpa argumen (Pembela tidak menyusun argumen)";
        if (diubah.length) teksLog += `. Teks ${daftarKode(diubah)} diubah seller`;
        if (kd.fotoBelumDiperiksa.length) {
          teksLog += `. Foto ${kd.fotoBelumDiperiksa.map((n) => `B${n}`).join(", ")} belum diperiksa AI`;
        }
        if (kd.persetujuan?.usang) teksLog += ". Persetujuan ditinjau ulang";
      } else if (d.aksi === "ubah") {
        teksLog = `Mengubah penilaian menjadi "${d.kekuatanSeller}" (penilaian sistem tetap "${dariDbKekuatan(p.kekuatan) ?? "-"}")`;
        if (d.catatan) teksLog += `. Catatan: ${d.catatan}`;
      } else if (d.aksi === "tolak") {
        teksLog = "Menolak pengajuan banding";
        if (d.catatan) teksLog += `. Alasan: ${d.catatan}`;
      } else {
        teksLog = "Membatalkan keputusan dan penilaian";
      }

      const [baru] = await tx
        .insert(schema.keputusan)
        .values({
          pemeriksaanId: p.id,
          sesiId,
          aksi: d.aksi,
          kekuatanSeller: d.kekuatanSeller ? keDbKekuatan(d.kekuatanSeller) : null,
          catatan: d.aksi === "ubah" || d.aksi === "tolak" ? d.catatan || null : null,
          kunciPermintaan: d.kunci,
        })
        .returning({ id: schema.keputusan.id });
      if (barisArgumen.length) {
        await tx.insert(schema.keputusanArgumen).values(barisArgumen.map((b) => ({ ...b, keputusanId: baru.id })));
      }
      await tx.insert(schema.logAktivitas).values({
        kasusId: k.id,
        sesiId,
        pemeriksaanId: p.id,
        pelaku: "seller",
        aksi: teksLog,
      });
      return baru.id;
    });
    return { keputusanId };
  });
}
