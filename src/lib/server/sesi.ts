import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { ambilDb, schema } from "@/db/klien";

/**
 * Sesi anonim. Cookie hanya berisi token acak; database hanya menyimpan hash SHA-256-nya.
 * Sesi baru dibuat saat aksi pertama (membuat kasus atau memutuskan), bukan saat membuka halaman.
 */
const NAMA_COOKIE = "sanggah_sesi";
const UMUR_HARI = 30;
const POLA_TOKEN = /^[A-Za-z0-9_-]{43}$/;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Baca sesi dari cookie. Tidak membuat sesi baru. Aman dipakai di halaman server. */
export async function ambilSesiId(): Promise<string | null> {
  const token = (await cookies()).get(NAMA_COOKIE)?.value;
  if (!token || !POLA_TOKEN.test(token)) return null;
  const [baris] = await ambilDb()
    .select({ id: schema.sesi.id })
    .from(schema.sesi)
    .where(
      and(
        eq(schema.sesi.tokenHash, hash(token)),
        gt(schema.sesi.terakhirAktif, sql`now() - make_interval(days => ${UMUR_HARI})`),
      ),
    )
    .limit(1);
  return baris?.id ?? null;
}

/** Ambil sesi atau buat yang baru. Hanya untuk server action dan route handler. */
export async function pastikanSesi(): Promise<string> {
  const ada = await ambilSesiId();
  const db = ambilDb();
  if (ada) {
    await db.update(schema.sesi).set({ terakhirAktif: sql`now()` }).where(eq(schema.sesi.id, ada));
    return ada;
  }
  const token = randomBytes(32).toString("base64url");
  const [baru] = await db
    .insert(schema.sesi)
    .values({ tokenHash: hash(token) })
    .returning({ id: schema.sesi.id });
  (await cookies()).set(NAMA_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: UMUR_HARI * 24 * 60 * 60,
  });
  return baru.id;
}
