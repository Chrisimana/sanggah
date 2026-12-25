import { NextResponse } from "next/server";
import { jawabGalat, ORIGIN_DITOLAK, originSah, TANPA_SESI } from "@/lib/server/api";
import { adalahUuid } from "@/lib/pola-id";
import { ambilSesiId } from "@/lib/server/sesi";
import { batalkanUnggah } from "@/lib/server/unggah";

/** Lepaskan reservasi foto yang gagal diunggah. */
export async function POST(req: Request, ctx: RouteContext<"/api/bukti/[id]/batal">) {
  if (!originSah(req)) return ORIGIN_DITOLAK();
  const { id } = await ctx.params;
  try {
    const sesiId = await ambilSesiId();
    if (!sesiId || !adalahUuid(id)) return TANPA_SESI();
    await batalkanUnggah(sesiId, id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return jawabGalat("batalkanUnggah", e);
  }
}
