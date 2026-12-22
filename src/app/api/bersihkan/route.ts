import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { ambilDb } from "@/db/klien";
import { bersihkanKedaluwarsa } from "@/db/pembersihan";
import { catatGalat } from "@/lib/server/galat";
import { ambilStorage } from "@/lib/server/storage";

/** Pembersihan terjadwal. Wajib header Authorization: Bearer CRON_SECRET. */
export async function POST(req: Request) {
  const rahasia = process.env.CRON_SECRET ?? "";
  const kiriman = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(rahasia);
  const b = Buffer.from(kiriman);
  if (rahasia.length < 32 || a.length !== b.length || !timingSafeEqual(a, b)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  try {
    const { s3, bucket } = ambilStorage();
    const hasil = await bersihkanKedaluwarsa({ db: ambilDb(), s3, bucket });
    return NextResponse.json({ ok: true, hasil });
  } catch (e) {
    const kode = catatGalat("bersihkan", e);
    return NextResponse.json({ ok: false, kode }, { status: 503 });
  }
}
