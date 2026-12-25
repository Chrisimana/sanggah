import { NextResponse } from "next/server";
import { jawabGalat, ORIGIN_DITOLAK, originSah, TANPA_SESI } from "@/lib/server/api";
import { adalahUuid } from "@/lib/pola-id";
import { ambilSesiId } from "@/lib/server/sesi";
import { pesanSlot, SkemaPesanSlot } from "@/lib/server/unggah";

/** Pesan slot foto dan dapatkan URL unggah sementara. */
export async function POST(req: Request, ctx: RouteContext<"/api/kasus/[id]/unggah">) {
  if (!originSah(req)) return ORIGIN_DITOLAK();
  const { id } = await ctx.params;
  try {
    const sesiId = await ambilSesiId();
    if (!sesiId || !adalahUuid(id)) return TANPA_SESI();
    const isi = SkemaPesanSlot.safeParse(await req.json().catch(() => null));
    if (!isi.success) {
      return NextResponse.json({ ok: false, pesan: isi.error.issues[0]?.message ?? "Isian tidak valid." }, { status: 400 });
    }
    return NextResponse.json({ ok: true, ...(await pesanSlot(sesiId, id, isi.data)) });
  } catch (e) {
    return jawabGalat("pesanSlot", e);
  }
}
