import { after, NextResponse } from "next/server";
import { jawabGalat, ORIGIN_DITOLAK, originSah, TANPA_SESI } from "@/lib/server/api";
import { jalankanLanjutanArgumen, lanjutkanUjiArgumen, tolakJikaKasusContoh } from "@/lib/server/pemeriksaan-ai";
import { ambilSesiId } from "@/lib/server/sesi";

/** Pembela dan Penguji saja, maks 2 x 90 detik. */
export const maxDuration = 300;

/** Lanjutkan uji argumen yang gagal tanpa membaca foto ulang. Sekali per pemeriksaan. */
export async function POST(req: Request, ctx: RouteContext<"/api/kasus/[id]/periksa/lanjut">) {
  if (!originSah(req)) return ORIGIN_DITOLAK();
  const { id } = await ctx.params;
  try {
    if (id.length <= 64) await tolakJikaKasusContoh(id);
    const sesiId = await ambilSesiId();
    if (!sesiId || !/^[0-9a-f-]{36}$/i.test(id)) return TANPA_SESI();
    const pemeriksaanId = await lanjutkanUjiArgumen(sesiId, id);
    after(() => jalankanLanjutanArgumen(pemeriksaanId));
    return NextResponse.json({ ok: true, id: pemeriksaanId }, { status: 202 });
  } catch (e) {
    return jawabGalat("lanjutkanUjiArgumen", e);
  }
}
