import { NextResponse } from "next/server";
import { z } from "zod";
import { ambilDb } from "@/db/klien";
import { jawabGalat, ORIGIN_DITOLAK, originSah } from "@/lib/server/api";
import { GalatPengguna } from "@/lib/server/galat";
import { TEKS_PERNYATAAN_SALINAN } from "@/lib/label-kasus";
import { bacaBerkasStatis, salinKasusContohDengan } from "@/lib/server/salin-contoh";
import { pastikanSesi } from "@/lib/server/sesi";
import { hapusObjek, simpanObjek } from "@/lib/server/storage";

const POLA_ALAMAT = /^[a-z0-9-]{1,64}$/;
const SkemaSalin = z.object({
  pernyataanData: z.literal("ya", { error: `Centang pernyataan: ${TEKS_PERNYATAAN_SALINAN}` }),
});

/**
 * "Coba periksa sendiri dengan foto ini": salin kasus contoh asli menjadi kasus pengunjung milik sesi ini.
 * Sesi dibuat di sini bila belum ada (route, bukan saat membaca halaman). Jawaban: alamat kasus salinan.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/kasus/[id]/salin">) {
  if (!originSah(req)) return ORIGIN_DITOLAK();
  const { id } = await ctx.params;
  try {
    if (!POLA_ALAMAT.test(id)) return NextResponse.json({ ok: false, pesan: "Kasus contoh tidak ditemukan." }, { status: 404 });
    const isian = SkemaSalin.safeParse(await req.json().catch(() => null));
    if (!isian.success) throw new GalatPengguna(isian.error.issues[0]?.message ?? "Isian tidak valid.");
    const sesiId = await pastikanSesi();
    const hasil = await salinKasusContohDengan(
      { db: ambilDb(), bacaBerkas: bacaBerkasStatis, simpanObjek, hapusObjek },
      { sesiId, alamatContoh: id },
    );
    return NextResponse.json({ ok: true, id: hasil.id, baru: hasil.baru });
  } catch (e) {
    return jawabGalat("salinKasusContoh", e);
  }
}
