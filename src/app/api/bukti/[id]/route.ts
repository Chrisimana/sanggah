import { NextResponse } from "next/server";
import { z } from "zod";
import { jawabGalat, ORIGIN_DITOLAK, originSah, TANPA_SESI } from "@/lib/server/api";
import { adalahUuid } from "@/lib/pola-id";
import { ambilSesiId } from "@/lib/server/sesi";
import { gantiJenisBukti, hapusBukti } from "@/lib/server/unggah";
import { JENIS_FOTO_UNGGAH } from "@/lib/types";

const SkemaJenis = z.object({ jenis: z.enum(JENIS_FOTO_UNGGAH, { error: "Jenis foto tidak dikenal." }) });

/** Hapus foto (hanya sebelum pemeriksaan AI pertama). Kepemilikan sesi diperiksa di server. */
export async function DELETE(req: Request, ctx: RouteContext<"/api/bukti/[id]">) {
  if (!originSah(req)) return ORIGIN_DITOLAK();
  const { id } = await ctx.params;
  try {
    const sesiId = await ambilSesiId();
    if (!sesiId || !adalahUuid(id)) return TANPA_SESI();
    return NextResponse.json({ ok: true, ...(await hapusBukti(sesiId, id)) });
  } catch (e) {
    return jawabGalat("hapusBukti", e);
  }
}

/** Ganti jenis foto (hanya sebelum pemeriksaan AI pertama). */
export async function PATCH(req: Request, ctx: RouteContext<"/api/bukti/[id]">) {
  if (!originSah(req)) return ORIGIN_DITOLAK();
  const { id } = await ctx.params;
  try {
    const sesiId = await ambilSesiId();
    if (!sesiId || !adalahUuid(id)) return TANPA_SESI();
    const isi = SkemaJenis.safeParse(await req.json().catch(() => null));
    if (!isi.success) return NextResponse.json({ ok: false, pesan: "Jenis foto tidak dikenal." }, { status: 400 });
    return NextResponse.json({ ok: true, ...(await gantiJenisBukti(sesiId, id, isi.data.jenis)) });
  } catch (e) {
    return jawabGalat("gantiJenisBukti", e);
  }
}
