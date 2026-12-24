import { NextResponse } from "next/server";
import { ambilDb } from "@/db/klien";
import { bersihkanKasusKedaluwarsa, hitungKasusKedaluwarsa, type DbPembersihan } from "@/db/pembersihan";
import { alasanTolakCron, kunciCronSah } from "@/lib/kunci-cron";
import { catatGalat } from "@/lib/server/galat";
import { catatPembersihan } from "@/lib/server/log-pembersihan";
import { ambilStorage } from "@/lib/server/storage";

/**
 * Pembersihan terjadwal kasus pengunjung yang kedaluwarsa (Vercel Cron tiga kali sehari, lihat vercel.json).
 * Wajib header Authorization: Bearer CRON_SECRET; tanpa kunci atau kunci salah dijawab 401 dan alasannya dicatat
 * di log (tanpa isi header). Vercel Cron memakai GET dengan header x-vercel-cron-schedule. POST untuk manual.
 * `?hitung=1` hanya menghitung baris dan foto yang akan dihapus, tanpa menghapus apa pun.
 * Setiap putaran menulis satu baris catatan di log server dan di tabel log_pembersihan (migrasi 0006): waktu, sumber,
 * jadwal, jumlah kasus dan foto terhapus, atau kode galat (tanpa data kasus). Gagal mencatat tidak menggagalkan putaran.
 */
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TANPA_CACHE = { "Cache-Control": "no-store" };

async function tangani(req: Request) {
  const jadwal = req.headers.get("x-vercel-cron-schedule");
  const sumber = jadwal ? "cron" : "manual";
  if (!kunciCronSah(process.env.CRON_SECRET, req.headers.get("authorization"))) {
    const alasan = alasanTolakCron(process.env.CRON_SECRET, req.headers.get("authorization"));
    await catatPembersihan({ sumber, jadwal, galat: `ditolak_${alasan}` });
    return NextResponse.json({ ok: false }, { status: 401, headers: TANPA_CACHE });
  }
  try {
    const db = ambilDb() as unknown as DbPembersihan;
    if (new URL(req.url).searchParams.get("hitung") === "1") {
      return NextResponse.json({ ok: true, hitung: await hitungKasusKedaluwarsa(db) }, { headers: TANPA_CACHE });
    }
    const { s3, bucket } = ambilStorage();
    const hasil = await bersihkanKasusKedaluwarsa({ db, s3, bucket });
    await catatPembersihan({ sumber, jadwal, kasus: hasil.kasus, objekFoto: hasil.objekFoto });
    return NextResponse.json({ ok: true, hasil }, { headers: TANPA_CACHE });
  } catch (e) {
    const kode = catatGalat("bersihkan", e);
    await catatPembersihan({ sumber, jadwal, galat: `gagal_${kode}` });
    return NextResponse.json({ ok: false, kode }, { status: 503, headers: TANPA_CACHE });
  }
}

export const GET = tangani;
export const POST = tangani;
