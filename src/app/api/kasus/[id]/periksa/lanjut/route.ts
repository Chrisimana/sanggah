import { after, NextResponse } from "next/server";
import { jawabGalat, ORIGIN_DITOLAK, originSah, TANPA_SESI } from "@/lib/server/api";
import { adalahUuid } from "@/lib/pola-id";
import {
  jalankanLanjutanArgumen,
  jalankanPemeriksaanAi,
  lanjutkanPemeriksaan,
  tolakJikaKasusContoh,
} from "@/lib/server/pemeriksaan-ai";
import { ambilSesiId } from "@/lib/server/sesi";

/** Lanjutan Koordinator (tanpa membaca foto) lalu Pembela dan Penguji, di dalam batas pekerjaan 270 detik. */
export const maxDuration = 300;

/**
 * Lanjutkan sekali tanpa membaca foto ulang: pemeriksaan yang gagal setelah foto terbaca, atau uji argumen yang gagal.
 * Tidak dihitung ke kuota pemeriksaan sesi.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/kasus/[id]/periksa/lanjut">) {
  if (!originSah(req)) return ORIGIN_DITOLAK();
  const { id } = await ctx.params;
  try {
    if (id.length <= 64) await tolakJikaKasusContoh(id);
    const sesiId = await ambilSesiId();
    if (!sesiId || !adalahUuid(id)) return TANPA_SESI();
    const l = await lanjutkanPemeriksaan(sesiId, id);
    after(() => (l.jenis === "pemeriksaan" ? jalankanPemeriksaanAi(l.id) : jalankanLanjutanArgumen(l.id)));
    return NextResponse.json({ ok: true, id: l.id, jenis: l.jenis }, { status: 202 });
  } catch (e) {
    return jawabGalat("lanjutkanPemeriksaan", e);
  }
}
