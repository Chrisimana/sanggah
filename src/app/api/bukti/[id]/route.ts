import { NextResponse } from "next/server";
import { z } from "zod";
import { jawabGalat, ORIGIN_DITOLAK, originSah, TANPA_SESI } from "@/lib/server/api";
import { ambilSesiId } from "@/lib/server/sesi";
import { gantiJenisBukti, hapusBukti } from "@/lib/server/unggah";
import { JENIS_FOTO_UNGGAH } from "@/lib/types";

const POLA_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SkemaJenis = z.object({ jenis: z.enum(JENIS_FOTO_UNGGAH, { error: "Jenis foto tidak dikenal." }) });

/** Hapus foto (hanya sebelum pemeriksaan AI pertama). Kepemilikan sesi diperiksa di server. */
export async function DELETE(req: Request, ctx: RouteContext<"/api/bukti/[id]">) {
  if (!originSah(req)) return ORIGIN_DITOLAK();
  const { id } = await ctx.params;
  try {
    const sesiId = await ambilSesiId();
    if (!sesiId || !POLA_ID.test(id)) return TANPA_SESI();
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
    if (!sesiId || !POLA_ID.test(id)) return TANPA_SESI();
    const isi = SkemaJenis.safeParse(await req.json().catch(() => null));
    if (!isi.success) return NextResponse.json({ ok: false, pesan: "Jenis foto tidak dikenal." }, { status: 400 });
    return NextResponse.json({ ok: true, ...(await gantiJenisBukti(sesiId, id, isi.data.jenis)) });
  } catch (e) {
    return jawabGalat("gantiJenisBukti", e);
  }
}
