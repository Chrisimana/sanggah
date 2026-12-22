import "server-only";
import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { catatGalat, GalatPengguna, PESAN_DB_TIDAK_TERSEDIA } from "./galat";

/** Tolak permintaan yang datang dari origin lain (lapisan tambahan di atas cookie sameSite). */
export function originSah(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function jawabGalat(konteks: string, e: unknown) {
  unstable_rethrow(e);
  if (e instanceof GalatPengguna) {
    return NextResponse.json({ ok: false, pesan: e.message }, { status: e.status });
  }
  const kode = catatGalat(konteks, e);
  return NextResponse.json({ ok: false, pesan: `${PESAN_DB_TIDAK_TERSEDIA} (kode ${kode})` }, { status: 503 });
}

export const TANPA_SESI = () =>
  NextResponse.json({ ok: false, pesan: "Kasus tidak ditemukan." }, { status: 404 });
export const ORIGIN_DITOLAK = () =>
  NextResponse.json({ ok: false, pesan: "Permintaan ditolak." }, { status: 403 });
