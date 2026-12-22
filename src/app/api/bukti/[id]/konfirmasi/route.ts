import { NextResponse } from "next/server";
import { jawabGalat, ORIGIN_DITOLAK, originSah, TANPA_SESI } from "@/lib/server/api";
import { ambilSesiId } from "@/lib/server/sesi";
import { konfirmasiUnggah } from "@/lib/server/unggah";

/** Periksa berkas yang sudah diunggah, lalu sahkan sebagai bukti bernomor. */
export async function POST(req: Request, ctx: RouteContext<"/api/bukti/[id]/konfirmasi">) {
  if (!originSah(req)) return ORIGIN_DITOLAK();
  const { id } = await ctx.params;
  try {
    const sesiId = await ambilSesiId();
    if (!sesiId || !/^[0-9a-f-]{36}$/i.test(id)) return TANPA_SESI();
    return NextResponse.json({ ok: true, ...(await konfirmasiUnggah(sesiId, id)) });
  } catch (e) {
    return jawabGalat("konfirmasiUnggah", e);
  }
}
