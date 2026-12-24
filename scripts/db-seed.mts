/**
 * Seed 3 kasus contoh bersama dari src/data/kasus-contoh.ts.
 * Aman dijalankan ulang: kasus dengan slug yang sudah ada dilewati, tidak ditimpa dan tidak dihapus.
 */
import { config } from "dotenv";
import { eq, sql } from "drizzle-orm";
import { buatDb, schema } from "../src/db/klien";
import { ATURAN_VERSI } from "../src/data/aturan-shopee";
import { JENIS_ILUSTRASI, kasusContoh } from "../src/data/kasus-contoh";
import { sqlHasilContoh } from "../src/db/kasus-contoh-sql";

config({ path: [".env.local", ".env"], quiet: true });

const url = process.env.DATABASE_URL_UNPOOLED;
if (!url) {
  console.error("DATABASE_URL_UNPOOLED belum diisi.");
  process.exit(2);
}
const { db, pool } = buatDb(url);
const t = (iso: string | null | undefined) => (iso ? new Date(iso) : null);

let dibuat = 0;
for (const k of kasusContoh) {
  const ada = await db.select({ id: schema.kasus.id }).from(schema.kasus).where(eq(schema.kasus.slug, k.id));
  if (ada.length > 0) {
    console.log(`Lewati ${k.id}: sudah ada.`);
    continue;
  }
  const waktuAwal = new Date(k.mulai);

  await db.transaction(async (tx) => {
    const [kasusBaru] = await tx
      .insert(schema.kasus)
      .values({
        slug: k.id,
        contoh: true,
        // Seed hanya menulis kasus contoh simulasi; kasus contoh asli (tahap 8B) tidak pernah disentuh.
        jenisContoh: "simulasi",
        aturanId: k.kategori,
        aturanVersi: ATURAN_VERSI,
        nomorPesanan: k.nomorPesanan,
        judul: k.judul,
        produk: k.pesanan.produk,
        varian: k.pesanan.varian,
        jumlah: k.pesanan.jumlah,
        harga: k.pesanan.harga,
        alasanPembeli: k.alasanPembeli,
        tuntutan: k.pesanan.tuntutan,
        klaimSeller: k.klaimSeller,
        nomorBuktiTerakhir: k.bukti.length,
        dikirimPada: t(k.pesanan.dikirim),
        returDiajukanPada: t(k.pesanan.returDiajukan),
        paketReturDiterimaPada: t(k.pesanan.paketReturDiterima),
        batasBanding: new Date(k.batasBanding),
        dibuatPada: waktuAwal,
      })
      .returning({ id: schema.kasus.id });
    const kasusId = kasusBaru.id;

    if (k.chat.length) {
      await tx.insert(schema.pesanChat).values(
        k.chat.map((c, i) => ({
          kasusId,
          urutan: i + 1,
          dari: c.dari === "Pembeli" ? ("pembeli" as const) : ("seller" as const),
          isi: c.isi,
          dikirimPada: t(c.waktu),
        })),
      );
    }

    const buktiBaru = await tx
      .insert(schema.bukti)
      .values(
        k.bukti.map((b) => ({
          kasusId,
          nomor: Number(b.id.slice(1)),
          jenis: JENIS_ILUSTRASI[b.ilustrasi],
          status: "sah" as const,
          ilustrasi: b.ilustrasi,
          teksResi: b.teksResi ?? null,
          judul: b.judul,
          keterangan: b.keterangan,
          peran: b.peran,
          kualitas: b.kualitas === "Buram" ? ("buram" as const) : ("jelas" as const),
          sumber: b.sumber === "Pembeli" ? ("pembeli" as const) : ("seller" as const),
          dibuatPada: waktuAwal,
          disahkanPada: waktuAwal,
        })),
      )
      .returning({ id: schema.bukti.id, nomor: schema.bukti.nomor });
    if (buktiBaru.length !== k.bukti.length) throw new Error(`Bukti ${k.id} tidak lengkap`);

    // Hasil pemeriksaan simulasi dengan alur agen asli: SQL yang sama dengan scripts/db-perbarui-contoh.mts,
    // memakai waktu dari data contoh.
    await tx.execute(sql.raw(sqlHasilContoh(k, "data")));
  });
  dibuat++;
  console.log(`Dibuat ${k.id}.`);
}

console.log(`Selesai. ${dibuat} kasus contoh baru.`);
await pool.end();
