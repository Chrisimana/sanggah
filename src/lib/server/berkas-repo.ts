import "server-only";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { ambilDb, schema } from "@/db/klien";
import type { IdBukti, Kasus, Pemeriksaan } from "@/lib/types";
import { ambilKasusUntuk, bangunPemeriksaan, cariBarisKasus } from "./kasus-repo";

/**
 * Data berkas banding: kasus, pemeriksaan yang disetujui (bisa pemeriksaan sebelumnya bila persetujuan
 * perlu ditinjau lagi), dan foto yang belum diperiksa AI pada pemeriksaan itu. Kepemilikan dicek oleh query kasus.
 */
export interface DataBerkas {
  kasus: Kasus;
  pemeriksaan: Pemeriksaan | null;
  fotoBelumDiperiksa: IdBukti[];
}

export async function muatBerkas(sesiId: string | null, alamat: string): Promise<DataBerkas | null> {
  const kasus = await ambilKasusUntuk(sesiId, alamat);
  if (!kasus) return null;
  const setuju = kasus.persetujuan;
  if (!setuju) return { kasus, pemeriksaan: null, fotoBelumDiperiksa: [] };
  if (setuju.padaPemeriksaanIni) {
    return { kasus, pemeriksaan: kasus.pemeriksaan, fotoBelumDiperiksa: kasus.fotoBelumDiperiksa };
  }
  const k = await cariBarisKasus(sesiId, alamat);
  if (!k) return null;
  const db = ambilDb();
  const [p] = await db
    .select()
    .from(schema.pemeriksaan)
    .where(and(eq(schema.pemeriksaan.id, setuju.keputusan.pemeriksaanId), eq(schema.pemeriksaan.kasusId, k.id)));
  if (!p) return { kasus, pemeriksaan: null, fotoBelumDiperiksa: [] };
  const barisBukti = await db
    .select({ id: schema.bukti.id, nomor: schema.bukti.nomor })
    .from(schema.bukti)
    .where(and(eq(schema.bukti.kasusId, k.id), eq(schema.bukti.status, "sah")))
    .orderBy(asc(schema.bukti.nomor));
  const kodeBukti = new Map(barisBukti.map((b) => [b.id, `B${b.nomor}` as IdBukti]));
  const belum =
    p.sumber === "ai"
      ? await db
          .select({ nomor: schema.bukti.nomor })
          .from(schema.bukti)
          .where(
            and(
              eq(schema.bukti.kasusId, k.id),
              eq(schema.bukti.status, "sah"),
              gt(schema.bukti.disahkanPada, sql`(SELECT dibuat_pada FROM pemeriksaan WHERE id = ${p.id})`),
            ),
          )
          .orderBy(asc(schema.bukti.nomor))
      : [];
  return {
    kasus,
    pemeriksaan: await bangunPemeriksaan(p, kodeBukti),
    fotoBelumDiperiksa: belum.map((b) => `B${b.nomor}` as IdBukti),
  };
}
