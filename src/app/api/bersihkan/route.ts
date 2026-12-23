import { NextResponse } from "next/server";
import { ambilDb } from "@/db/klien";
import { bersihkanKasusKedaluwarsa, hitungKasusKedaluwarsa, type DbPembersihan } from "@/db/pembersihan";
import { kunciCronSah } from "@/lib/kunci-cron";
import { catatGalat } from "@/lib/server/galat";
import { ambilStorage } from "@/lib/server/storage";

/**
 * Pembersihan terjadwal kasus pengunjung yang kedaluwarsa (Vercel Cron sekali sehari, lihat vercel.json).
 * Wajib header Authorization: Bearer CRON_SECRET; tanpa kunci atau kunci salah dijawab 401.
 * Vercel Cron memakai GET. POST tetap ada untuk pemanggilan manual.
 * `?hitung=1` hanya menghitung baris dan foto yang akan dihapus, tanpa menghapus apa pun.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TANPA_CACHE = { "Cache-Control": "no-store" };

async function tangani(req: Request) {
  if (!kunciCronSah(process.env.CRON_SECRET, req.headers.get("authorization"))) {
    return NextResponse.json({ ok: false }, { status: 401, headers: TANPA_CACHE });
  }
  try {
    const db = ambilDb() as unknown as DbPembersihan;
    if (new URL(req.url).searchParams.get("hitung") === "1") {
      return NextResponse.json({ ok: true, hitung: await hitungKasusKedaluwarsa(db) }, { headers: TANPA_CACHE });
    }
    const { s3, bucket } = ambilStorage();
    const hasil = await bersihkanKasusKedaluwarsa({ db, s3, bucket });
    console.log(`[sanggah] pembersihan: ${hasil.kasus} kasus dan ${hasil.objekFoto} objek foto dihapus.`);
    return NextResponse.json({ ok: true, hasil }, { headers: TANPA_CACHE });
  } catch (e) {
    const kode = catatGalat("bersihkan", e);
    return NextResponse.json({ ok: false, kode }, { status: 503, headers: TANPA_CACHE });
  }
}

export const GET = tangani;
export const POST = tangani;
