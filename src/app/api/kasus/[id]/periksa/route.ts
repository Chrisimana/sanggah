import { after, NextResponse } from "next/server";
import { z } from "zod";
import { jawabGalat, ORIGIN_DITOLAK, originSah, TANPA_SESI } from "@/lib/server/api";
import { jalankanPemeriksaanAi, mulaiPemeriksaanAi, statusPemeriksaanTerbaru } from "@/lib/server/pemeriksaan-ai";
import { ambilSesiId } from "@/lib/server/sesi";

/** Batas waktu agen 240 detik; sisanya untuk menulis hasil ke database. */
export const maxDuration = 300;

const SkemaMulai = z.object({ persetujuan: z.literal(true) });

/** Mulai pemeriksaan AI. Agen berjalan di latar belakang; klien memantau lewat GET. */
export async function POST(req: Request, ctx: RouteContext<"/api/kasus/[id]/periksa">) {
  if (!originSah(req)) return ORIGIN_DITOLAK();
  const { id } = await ctx.params;
  try {
    const sesiId = await ambilSesiId();
    if (!sesiId || !/^[0-9a-f-]{36}$/i.test(id)) return TANPA_SESI();
    const isi = SkemaMulai.safeParse(await req.json().catch(() => null));
    if (!isi.success) {
      return NextResponse.json(
        { ok: false, pesan: "Setujui dulu pengiriman foto dan isi kasus ke layanan AI Google." },
        { status: 400 },
      );
    }
    const pemeriksaanId = await mulaiPemeriksaanAi(sesiId, id, true);
    after(() => jalankanPemeriksaanAi(pemeriksaanId));
    return NextResponse.json({ ok: true, id: pemeriksaanId }, { status: 202 });
  } catch (e) {
    return jawabGalat("mulaiPemeriksaanAi", e);
  }
}

/** Status pemeriksaan AI terbaru milik sesi ini, untuk polling. */
export async function GET(_req: Request, ctx: RouteContext<"/api/kasus/[id]/periksa">) {
  const { id } = await ctx.params;
  try {
    const sesiId = await ambilSesiId();
    if (!sesiId || !/^[0-9a-f-]{36}$/i.test(id)) return TANPA_SESI();
    const status = await statusPemeriksaanTerbaru(sesiId, id);
    if (!status) return TANPA_SESI();
    return NextResponse.json({ ok: true, ...status }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return jawabGalat("statusPemeriksaanAi", e);
  }
}
