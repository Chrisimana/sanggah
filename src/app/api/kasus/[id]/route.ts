import { NextResponse } from "next/server";
import { ambilDb } from "@/db/klien";
import { hapusKasusPengguna, type DbPembersihan } from "@/db/pembersihan";
import { jawabGalat, ORIGIN_DITOLAK, originSah, TANPA_SESI } from "@/lib/server/api";
import { ambilSesiId } from "@/lib/server/sesi";
import { ambilStorage } from "@/lib/server/storage";

const POLA_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * "Hapus kasus ini sekarang": kasus pengunjung milik sesi ini beserta foto, pemeriksaan, keputusan, dan catatannya.
 * Kasus contoh, kasus orang lain, dan kasus kedaluwarsa memberi 404. Pemeriksaan yang masih berjalan memberi 409.
 */
export async function DELETE(req: Request, ctx: RouteContext<"/api/kasus/[id]">) {
  if (!originSah(req)) return ORIGIN_DITOLAK();
  const { id } = await ctx.params;
  try {
    const sesiId = await ambilSesiId();
    if (!sesiId || !POLA_ID.test(id)) return TANPA_SESI();
    const { s3, bucket } = ambilStorage();
    const hasil = await hapusKasusPengguna({ db: ambilDb() as unknown as DbPembersihan, s3, bucket, kasusId: id, sesiId });
    if (hasil === "tidak_ada") return NextResponse.json({ ok: false, pesan: "Kasus tidak ditemukan." }, { status: 404 });
    if (hasil === "berjalan") {
      return NextResponse.json(
        { ok: false, pesan: "Pemeriksaan AI masih berjalan. Tunggu sampai selesai, lalu hapus kasus." },
        { status: 409 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch (e) {
    return jawabGalat("hapusKasus", e);
  }
}
