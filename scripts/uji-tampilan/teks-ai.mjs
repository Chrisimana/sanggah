// Teks jawaban AI satu kasus contoh asli dari database, untuk dibandingkan dengan teks di halaman (uji contoh asli dan
// cek web online). Hanya membaca.

export const rata = (t) => String(t ?? "").replace(/\s+/g, " ").trim();

/**
 * @param {(teks: string, param?: unknown[]) => Promise<any[]>} q
 * @param {string} skema "public" atau nama skema uji `uji_...`
 */
export async function teksAiKasus(q, skema, slug) {
  if (skema !== "public" && !/^uji_[a-z0-9_]{1,40}$/.test(skema)) throw new Error("skema");
  const s = `"${skema}"`;
  const [k] = await q(`SELECT id::text AS id FROM ${s}.kasus WHERE slug = $1`, [slug]);
  const [p] = await q(
    `SELECT id::text AS id, alasan, catatan_pembela, risiko_penguji, model_foto, (extract(epoch FROM selesai_pada) * 1000)::float8 AS t
     FROM ${s}.pemeriksaan WHERE kasus_id = $1 AND hasil_contoh_asli`,
    [k.id],
  );
  const syarat = await q(`SELECT catatan FROM ${s}.hasil_syarat WHERE pemeriksaan_id = $1`, [p.id]);
  const temuan = await q(`SELECT terlihat, tidak_pasti FROM ${s}.temuan_foto WHERE pemeriksaan_id = $1`, [p.id]);
  const banding = await q(`SELECT keterangan FROM ${s}.perbandingan_foto WHERE pemeriksaan_id = $1 AND keterangan IS NOT NULL`, [p.id]);
  const argumen = await q(`SELECT kode, pihak::text AS pihak, isi FROM ${s}.argumen WHERE pemeriksaan_id = $1 ORDER BY urutan`, [p.id]);
  const langkah = await q(`SELECT judul, hasil FROM ${s}.langkah_agen WHERE pemeriksaan_id = $1 ORDER BY urutan`, [p.id]);
  const [{ n: foto }] = await q(`SELECT count(*)::int AS n FROM ${s}.bukti WHERE kasus_id = $1 AND status = 'sah'`, [k.id]);
  const teks = [
    ...rata(p.alasan)
      .split(/(?<=\.) (?=[A-Z])/)
      .filter(Boolean)
      .map((t) => ["alasan", t]),
    ...(p.catatan_pembela ? [["catatan Pembela", p.catatan_pembela]] : []),
    ...(p.risiko_penguji ? [["risiko Penguji", p.risiko_penguji]] : []),
    ...syarat.map((x) => ["syarat", x.catatan]),
    ...temuan.flatMap((x) => [["foto terlihat", x.terlihat], ["foto tidak pasti", x.tidak_pasti]]).filter(([, t]) => rata(t) && rata(t) !== "-"),
    ...banding.map((x) => ["perbandingan", x.keterangan]),
    ...argumen.flatMap((a) =>
      a.pihak === "pembela"
        ? [[`Pembela ${a.kode}`, a.isi]]
        : a.isi.split("\n").map((b) => [`Penguji ${a.kode}`, b.replace(/^(Celah|Penilaian|Keterangan sistem): /, "")]),
    ),
  ];
  const tanggal = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta" }).format(new Date(Number(p.t)));
  return { id: k.id, pemeriksaanId: p.id, modelFoto: p.model_foto, tanggal, teks, langkah, argumen, foto: Number(foto) };
}
