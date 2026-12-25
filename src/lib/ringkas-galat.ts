// Peringkas galat untuk log server (murni, tanpa server-only, agar bisa dites). Dipakai catatGalat.

const PANJANG_MAKS_LOG = 300;

/**
 * Ringkasan galat yang aman untuk log server: tanpa isi kasus, chat, atau rahasia.
 * - Galat kueri (Drizzle "Failed query: ... params: ...") memuat teks SQL dan nilai parameter (isi kasus, hash sesi):
 *   hanya nama galat penyebab, kode Postgres, dan nama constraint yang dicatat.
 * - Galat lain: URL database, token Bearer, kunci API Google, dan tanda tangan URL disamarkan; panjang dibatasi.
 */
function samarkanLog(t: string): string {
  return t
    .replace(/postgres(?:ql)?:\/\/\S+/gi, "[url-db]")
    .replace(/Bearer\s+\S+/gi, "Bearer [disembunyikan]")
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[kunci-api]")
    .replace(/(X-Amz-(?:Signature|Credential|Security-Token)=)[^&\s]+/gi, "$1[disembunyikan]")
    .replace(/\s+/g, " ");
}

export function ringkasGalatLog(e: unknown): string {
  if (!(e instanceof Error)) return typeof e === "string" ? "galat (teks)" : `galat (${typeof e})`;
  if (/^Failed query/i.test(e.message) || "params" in e) {
    const c = (e.cause ?? {}) as { name?: string; code?: string; constraint?: string; message?: string };
    // Galat Postgres: kode dan constraint cukup. Galat jaringan (tanpa kode): pesan penyebabnya, disamarkan.
    const bagian = [c.name, c.code, c.constraint, !c.code && c.message ? samarkanLog(c.message).slice(0, 120) : null].filter(Boolean);
    return `${e.name}: kueri gagal${bagian.length ? ` (${bagian.join(" ")})` : ""}`;
  }
  const isi = `${e.name}: ${samarkanLog(e.message)}`;
  return isi.length > PANJANG_MAKS_LOG ? `${isi.slice(0, PANJANG_MAKS_LOG)}…` : isi;
}
