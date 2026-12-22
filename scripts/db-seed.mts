/**
 * Seed 3 kasus contoh bersama dari src/data/kasus-contoh.ts.
 * Aman dijalankan ulang: kasus dengan slug yang sudah ada dilewati, tidak ditimpa dan tidak dihapus.
 */
import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { buatDb, schema } from "../src/db/klien";
import { ATURAN_VERSI } from "../src/data/aturan-shopee";
import { JENIS_ILUSTRASI, kasusContoh } from "../src/data/kasus-contoh";
import { keDbKekuatan, keDbStatusSyarat } from "../src/db/peta";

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
  const waktuAwal = t(k.rencana[0]?.waktu) ?? new Date();
  const waktuAkhir = t(k.rencana.at(-1)?.waktu) ?? waktuAwal;

  await db.transaction(async (tx) => {
    const [kasusBaru] = await tx
      .insert(schema.kasus)
      .values({
        slug: k.id,
        contoh: true,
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
    const idBukti = new Map(buktiBaru.map((b) => [`B${b.nomor}`, b.id]));
    const cariBukti = (kode: string) => {
      const id = idBukti.get(kode);
      if (!id) throw new Error(`Bukti ${kode} tidak ada pada ${k.id}`);
      return id;
    };

    const [periksa] = await tx
      .insert(schema.pemeriksaan)
      .values({
        kasusId,
        sesiId: null,
        sumber: "simulasi",
        status: "selesai",
        kekuatan: keDbKekuatan(k.kekuatan),
        alasan: k.alasan,
        buktiKurang: k.buktiKurang,
        dibuatPada: waktuAwal,
        selesaiPada: waktuAkhir,
      })
      .returning({ id: schema.pemeriksaan.id });
    const pemeriksaanId = periksa.id;

    await tx.insert(schema.langkahAgen).values(
      k.rencana.map((l) => ({
        pemeriksaanId,
        urutan: l.urutan,
        judul: l.judul,
        hasil: l.hasil,
        status: l.status === "Selesai" ? ("selesai" as const) : ("menunggu_seller" as const),
        waktu: new Date(l.waktu),
      })),
    );

    for (const s of k.syarat) {
      const [hs] = await tx
        .insert(schema.hasilSyarat)
        .values({ pemeriksaanId, idSyarat: s.idSyarat, status: keDbStatusSyarat(s.status), catatan: s.catatan })
        .returning({ id: schema.hasilSyarat.id });
      if (s.bukti.length) {
        await tx
          .insert(schema.hasilSyaratBukti)
          .values(s.bukti.map((b) => ({ hasilSyaratId: hs.id, buktiId: cariBukti(b) })));
      }
    }

    for (const [i, a] of k.argumen.entries()) {
      const [arg] = await tx
        .insert(schema.argumen)
        .values({
          pemeriksaanId,
          kode: a.id,
          pihak: a.pihak === "Pembela" ? "pembela" : "penguji",
          isi: a.isi,
          urutan: i + 1,
        })
        .returning({ id: schema.argumen.id });
      if (a.bukti.length) {
        await tx
          .insert(schema.argumenBukti)
          .values(a.bukti.map((b, j) => ({ argumenId: arg.id, buktiId: cariBukti(b), urutan: j + 1 })));
      }
    }

    await tx.insert(schema.logAktivitas).values(
      k.rencana.map((l) => ({
        kasusId,
        sesiId: null,
        pemeriksaanId,
        pelaku: "agen" as const,
        aksi: `${l.judul}: ${l.hasil}`,
        dibuatPada: new Date(l.waktu),
      })),
    );
  });
  dibuat++;
  console.log(`Dibuat ${k.id}.`);
}

console.log(`Selesai. ${dibuat} kasus contoh baru.`);
await pool.end();
