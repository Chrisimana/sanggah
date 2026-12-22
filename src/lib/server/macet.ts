import "server-only";
import { and, eq, inArray, lt, sql } from "drizzle-orm";
import { ambilDb, schema } from "@/db/klien";

const { pemeriksaan, langkahAgen } = schema;
const MENIT_MACET = 5;
const AKTIF = ["menunggu", "berjalan"] as const;

/** Pemeriksaan AI aktif tanpa detak lebih dari 5 menit ditandai gagal (kode macet) agar bisa diulang. */
export async function tandaiMacet(kasusId: string) {
  const db = ambilDb();
  const baris = await db
    .update(pemeriksaan)
    .set({ status: "gagal", kodeGalat: "macet", diperbaruiPada: sql`now()` })
    .where(
      and(
        eq(pemeriksaan.kasusId, kasusId),
        eq(pemeriksaan.sumber, "ai"),
        inArray(pemeriksaan.status, [...AKTIF]),
        lt(pemeriksaan.diperbaruiPada, sql`now() - make_interval(mins => ${MENIT_MACET})`),
      ),
    )
    .returning({ id: pemeriksaan.id, sesiId: pemeriksaan.sesiId });
  for (const b of baris) {
    await db
      .update(langkahAgen)
      .set({ status: "gagal", hasil: "Berhenti tanpa kabar.", waktu: sql`now()` })
      .where(and(eq(langkahAgen.pemeriksaanId, b.id), eq(langkahAgen.status, "berjalan")));
    await db.insert(schema.logAktivitas).values({
      kasusId,
      sesiId: b.sesiId,
      pemeriksaanId: b.id,
      pelaku: "sistem",
      aksi: `Pemeriksaan AI ditandai gagal: tidak ada kabar lebih dari ${MENIT_MACET} menit.`,
    });
  }
}

