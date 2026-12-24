import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { and, asc, desc, eq, gt, sql } from "drizzle-orm";
import { schema, type Db } from "@/db/klien";
import { kasusAsliDariSlug } from "@/data/kasus-asli";
import { catatGalat, GalatPengguna } from "./galat-dasar";
import { kunciBatasKasusBaru, tambahHitunganKasus, UMUR_KASUS_JAM } from "./batas-kasus";

/**
 * "Coba periksa sendiri dengan foto ini": kasus pengunjung baru dengan salinan foto dan data kasus contoh asli.
 * - Persetujuan AI, kuota, dan batas 24 jam berjalan seperti kasus biasa (kasus baru, belum diperiksa).
 * - Batas kasus sama dengan "Buat kasus" (5 per sesi, 100 aktif global), di transaksi yang sama.
 * - Klik ganda tidak membuat dua salinan: kunci advisory per sesi dan kasus contoh; bila sesi ini sudah punya salinan
 *   aktif dari kasus contoh yang sama, salinan itu yang dibuka.
 * - Foto dibaca dari berkas statis, dicocokkan dengan sha256 dan ukuran di src/data/kasus-asli.ts, lalu ditulis server
 *   langsung ke kunci final di bucket (tanpa URL PUT dan tanpa tmp/). Bila apa pun gagal, transaksi dibatalkan dan foto
 *   yang sudah tertulis dihapus lagi, jadi tidak ada kasus atau foto yang tertinggal.
 */

export interface PortSalin {
  db: Db;
  /** Isi berkas statis, misalnya "/kasus-asli/tutup-botol-hilang-b1.webp". */
  bacaBerkas(berkas: string): Promise<Uint8Array>;
  simpanObjek(kunci: string, isi: Uint8Array, tipe: string): Promise<void>;
  hapusObjek(kunci: string): Promise<void>;
}

export type HasilSalin = { id: string; baru: boolean };

const POLA_BERKAS = /^\/kasus-asli\/[a-z0-9-]{1,40}\.webp$/;

/** Baca berkas statis dari folder public (ikut di jejak fungsi server lewat outputFileTracingIncludes). */
export async function bacaBerkasStatis(berkas: string): Promise<Uint8Array> {
  if (!POLA_BERKAS.test(berkas)) throw new Error("Nama berkas statis tidak sah");
  return readFile(join(process.cwd(), "public", berkas));
}

const kunciFinal = (kasusId: string, buktiId: string) => `bukti/${kasusId}/${buktiId}/${randomUUID()}`;

export async function salinKasusContohDengan(port: PortSalin, input: { sesiId: string; alamatContoh: string }): Promise<HasilSalin> {
  const { db } = port;
  const { kasus, bukti, pemeriksaan } = schema;
  const ditulis: string[] = [];
  try {
    return await db.transaction(async (tx) => {
      const [c] = await tx
        .select()
        .from(kasus)
        .where(and(eq(kasus.slug, input.alamatContoh), eq(kasus.contoh, true), eq(kasus.jenisContoh, "asli")))
        .limit(1);
      const manifest = c?.slug ? kasusAsliDariSlug(c.slug) : null;
      if (!c || !manifest) throw new GalatPengguna("Kasus contoh tidak ditemukan.", 404);
      // Klik ganda dan dua tab: satu per sesi dan kasus contoh pada satu waktu.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`salin:${input.sesiId}:${c.id}`}, 0))`);
      const [ada] = await tx
        .select({ id: kasus.id })
        .from(kasus)
        .where(and(eq(kasus.sesiId, input.sesiId), eq(kasus.disalinDari, c.id), gt(kasus.kedaluwarsaPada, sql`now()`)))
        .orderBy(desc(kasus.dibuatPada))
        .limit(1);
      if (ada) return { id: ada.id, baru: false };

      const [asli] = await tx
        .select({ selesaiPada: pemeriksaan.selesaiPada })
        .from(pemeriksaan)
        .where(and(eq(pemeriksaan.kasusId, c.id), eq(pemeriksaan.hasilContohAsli, true)))
        .limit(1);
      if (!asli?.selesaiPada) throw new GalatPengguna("Kasus contoh ini belum punya hasil.", 404);
      const fotoContoh = await tx
        .select()
        .from(bukti)
        .where(and(eq(bukti.kasusId, c.id), eq(bukti.status, "sah")))
        .orderBy(asc(bukti.nomor));
      const cocok =
        fotoContoh.length === manifest.foto.length &&
        fotoContoh.every((b, i) => b.nomor === manifest.foto[i].nomor && b.jenis === manifest.foto[i].jenis && b.berkasStatis === manifest.foto[i].berkas);
      if (!cocok) throw new Error("Foto kasus contoh tidak cocok dengan daftar foto statis");
      const chat = await tx.select().from(schema.pesanChat).where(eq(schema.pesanChat.kasusId, c.id)).orderBy(asc(schema.pesanChat.urutan));

      await kunciBatasKasusBaru(tx, input.sesiId);

      // Batas banding: sekarang ditambah selisih yang sama dengan kasus contoh (batas banding dikurangi waktu pemeriksaan).
      const selisihMs = c.batasBanding.getTime() - asli.selesaiPada.getTime();
      const kasusId = randomUUID();
      const baris: Omit<typeof bukti.$inferInsert, "disahkanPada">[] = [];
      for (const [i, f] of manifest.foto.entries()) {
        const isi = await port.bacaBerkas(f.berkas);
        const sha = createHash("sha256").update(isi).digest("hex");
        if (isi.byteLength !== f.ukuran || sha !== f.sha256) throw new Error(`Berkas statis ${f.berkas} berubah`);
        const buktiId = randomUUID();
        const kunci = kunciFinal(kasusId, buktiId);
        ditulis.push(kunci);
        await port.simpanObjek(kunci, isi, f.tipe);
        const b = fotoContoh[i];
        baris.push({
          id: buktiId,
          kasusId,
          nomor: f.nomor,
          jenis: b.jenis,
          status: "sah",
          kunciObjek: kunci,
          tipeKonten: f.tipe,
          ukuranByte: f.ukuran,
          judul: b.judul,
          keterangan: b.keterangan,
          sumber: b.sumber,
        });
      }

      await tx.insert(kasus).values({
        id: kasusId,
        sesiId: input.sesiId,
        contoh: false,
        disalinDari: c.id,
        aturanId: c.aturanId,
        aturanVersi: c.aturanVersi,
        nomorPesanan: c.nomorPesanan,
        judul: c.judul,
        produk: c.produk,
        varian: c.varian,
        jumlah: c.jumlah,
        harga: c.harga,
        alasanPembeli: c.alasanPembeli,
        tuntutan: c.tuntutan,
        klaimSeller: c.klaimSeller,
        nomorBuktiTerakhir: Math.max(0, ...manifest.foto.map((f) => f.nomor)),
        dikirimPada: c.dikirimPada,
        returDiajukanPada: c.returDiajukanPada,
        paketReturDiterimaPada: c.paketReturDiterimaPada,
        batasBanding: sql`now() + make_interval(secs => ${Math.round(selisihMs / 1000)})`,
        pernyataanDataPada: sql`now()`,
        kedaluwarsaPada: sql`now() + make_interval(hours => ${UMUR_KASUS_JAM})`,
      });
      await tx.insert(bukti).values(baris.map((b) => ({ ...b, disahkanPada: sql`now()` })));
      if (chat.length) {
        await tx.insert(schema.pesanChat).values(chat.map((x) => ({ kasusId, urutan: x.urutan, dari: x.dari, isi: x.isi, dikirimPada: x.dikirimPada })));
      }
      await tambahHitunganKasus(tx, input.sesiId);
      await tx.insert(schema.logAktivitas).values([
        { kasusId, sesiId: input.sesiId, pelaku: "seller", aksi: `Membuat kasus dari kasus contoh "${c.judul}"` },
        { kasusId, sesiId: input.sesiId, pelaku: "sistem", aksi: `${baris.length} foto kasus contoh disalin dan disahkan sebagai B1 sampai B${baris.length}` },
      ]);
      return { id: kasusId, baru: true };
    });
  } catch (e) {
    // Transaksi sudah dibatalkan. Hapus foto yang sempat tertulis agar tidak ada yang tertinggal di bucket.
    for (const k of ditulis) {
      try {
        await port.hapusObjek(k);
      } catch (g) {
        catatGalat("salinKasusContoh.hapusObjek", g);
      }
    }
    throw e;
  }
}
