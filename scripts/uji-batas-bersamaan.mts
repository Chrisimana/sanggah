/**
 * Tahap 9: uji batas dengan permintaan BERSAMAAN, di skema Postgres sementara `uji_batas_*` (bukan public, jadi
 * penghitung kuota dan kasus produksi tidak tersentuh). Memakai fungsi server yang sama dengan aplikasi:
 *   1. ambilJatahPemeriksaan: 10 permintaan serentak dari satu sesi, batas 2 per sesi: tepat 2 lolos.
 *   2. ambilJatahPemeriksaan: 10 sesi berbeda serentak, batas global 3: tepat 3 lolos.
 *   3. Buat kasus (kunciBatasKasusBaru + insert + tambahHitunganKasus, transaksi yang sama dengan buatKasus):
 *      8 serentak dari satu sesi: tepat 5 kasus.
 *   4. pesanSlot (pesan slot unggah foto): 10 serentak untuk satu kasus: tepat 6 slot, sisanya 409; sesi lain 404.
 *   5. Pembersihan kedaluwarsa (fungsi cron) dengan klien bucket tiruan: hanya kasus pengunjung kedaluwarsa terhapus,
 *      kasus contoh tetap ada; database menolak kasus contoh yang punya waktu kedaluwarsa.
 * Mode tiruan tidak dipakai di sini: fungsi kuota dipanggil langsung. Tanpa Google, tanpa unggah ke bucket
 * (pesanSlot hanya menandatangani URL). Skema dihapus di akhir; sisa putaran yang dimatikan paksa dihapus lebih dulu.
 *
 *   npm run uji:batas
 */
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { buatPenghapusObjek, buatSkemaUji, bukaDb, daftarSkemaUji, hapusSkemaUji } from "./uji-tampilan/skema-uji.mjs";

const PROYEK = fileURLToPath(new URL("..", import.meta.url));
const SKEMA = `uji_batas_${Date.now().toString(36)}`;
const poolAdmin = bukaDb(PROYEK);
const hapusObjek = buatPenghapusObjek(PROYEK).hapus;
const hasil: { n: string; ok: boolean; info: string }[] = [];
const cek = (n: string, ok: boolean, info = "") => {
  hasil.push({ n, ok, info });
  console.log(`${ok ? "LULUS" : "GAGAL"}  ${n}${info ? `  (${info})` : ""}`);
};

for (const lama of (await daftarSkemaUji(poolAdmin)).filter((n: string) => n.startsWith("uji_batas_"))) {
  await hapusSkemaUji(poolAdmin, lama, hapusObjek);
  console.log(`Sisa putaran lama dihapus: ${lama}`);
}

try {
  await buatSkemaUji(poolAdmin, SKEMA, `${PROYEK}scripts/sql/tahap8b-kasus-contoh-asli.sql`);
  // Modul server membaca SANGGAH_DB_SKEMA_UJI saat klien DB pertama dibuat (search_path, hanya di luar produksi).
  process.env.SANGGAH_DB_SKEMA_UJI = SKEMA;
  const { ambilDb, schema } = await import("../src/db/klien");
  const { ambilJatahPemeriksaan } = await import("../src/lib/server/kuota-ai");
  const { kunciBatasKasusBaru, tambahHitunganKasus, MAKS_KASUS_PER_SESI } = await import("../src/lib/server/batas-kasus");
  const { pesanSlot } = await import("../src/lib/server/unggah");
  const { MAKS_FOTO } = await import("../src/lib/server/kasus-repo");
  const { sql } = await import("drizzle-orm");
  const db = ambilDb();
  const [{ skema }] = (await db.execute(sql`SELECT current_schema() AS skema`)).rows as { skema: string }[];
  cek("klien DB aplikasi memakai skema uji", skema === SKEMA, skema);
  if (skema !== SKEMA) throw new Error("bukan skema uji; berhenti");

  const sesiBaru = async () => {
    const [s] = await db.insert(schema.sesi).values({ tokenHash: randomUUID().replace(/-/g, "").padEnd(64, "0") }).returning({ id: schema.sesi.id });
    return s.id;
  };
  // Seperti mulaiPemeriksaanAi: hasil selain "ok" melempar galat sehingga seluruh transaksi (termasuk hitungan sesi) batal.
  const jatah = (sesiId: string, batas: { perSesi: number; global: number }) =>
    db
      .transaction(async (tx) => {
        const r = await ambilJatahPemeriksaan(tx, sesiId, batas);
        if (r !== "ok") throw new Error(`tolak:${r}`);
        return r;
      })
      .catch((e: Error) => (e.message.startsWith("tolak:") ? e.message.slice(6) : `galat:${e.message.slice(0, 60)}`));

  // 1. Per sesi. Penghitung global dimulai dari 0 di skema uji (tabel kosong).
  const s1 = await sesiBaru();
  const r1 = await Promise.all(Array.from({ length: 10 }, () => jatah(s1, { perSesi: 2, global: 50 })));
  cek("10 pemeriksaan serentak satu sesi, batas 2: tepat 2 lolos", r1.filter((x) => x === "ok").length === 2 && r1.filter((x) => x === "sesi").length === 8, JSON.stringify(r1));

  // 2. Global: batas = pemakaian global sekarang + 3.
  const [{ n: globalKini }] = (await db.execute(sql`SELECT coalesce(max(jumlah), 0)::int AS n FROM kuota_pemeriksaan_global`)).rows as { n: number }[];
  const sesiG = await Promise.all(Array.from({ length: 10 }, () => sesiBaru()));
  const r2 = await Promise.all(sesiG.map((s) => jatah(s, { perSesi: 2, global: globalKini + 3 })));
  cek("10 sesi serentak, sisa global 3: tepat 3 lolos", r2.filter((x) => x === "ok").length === 3 && r2.filter((x) => x === "global").length === 7, JSON.stringify(r2));
  const [{ n: sesiTanpaHitung }] = (await db.execute(sql`SELECT count(*)::int AS n FROM kuota_pemeriksaan_sesi WHERE sesi_id IN (${sql.join(sesiG.map((x) => sql`${x}::uuid`), sql`, `)})`)).rows as { n: number }[];
  // Hitungan sesi yang ditolak global harus ikut dibatalkan (satu transaksi).
  cek("sesi yang ditolak batas global tidak kehilangan jatah sesinya", sesiTanpaHitung === 3, `${sesiTanpaHitung} baris`);

  // 3. Buat kasus serentak.
  const s3 = await sesiBaru();
  const buat = () =>
    db
      .transaction(async (tx) => {
        await kunciBatasKasusBaru(tx, s3);
        const [k] = await tx
          .insert(schema.kasus)
          .values({
            sesiId: s3, contoh: false, aturanId: "tidak-lengkap", aturanVersi: "2026-08-10", nomorPesanan: "UJI-BATAS", judul: "Uji batas",
            produk: "Uji batas", jumlah: 1, alasanPembeli: "uji", tuntutan: "uji", batasBanding: new Date(Date.now() + 3 * 86_400_000),
            pernyataanDataPada: sql`now()`, kedaluwarsaPada: sql`now() + interval '24 hours'`,
          })
          .returning({ id: schema.kasus.id });
        await tambahHitunganKasus(tx, s3);
        return k.id;
      })
      .then((id) => ({ ok: true as const, id }))
      .catch((e: Error) => ({ ok: false as const, pesan: e.message.slice(0, 80) }));
  const r3 = await Promise.all(Array.from({ length: 8 }, buat));
  const jadi = r3.filter((x) => x.ok);
  const [{ n: kasusSesi }] = (await db.execute(sql`SELECT count(*)::int AS n FROM kasus WHERE sesi_id = ${s3}`)).rows as { n: number }[];
  cek(`8 kasus baru serentak satu sesi: tepat ${MAKS_KASUS_PER_SESI} terbuat`, jadi.length === MAKS_KASUS_PER_SESI && kasusSesi === MAKS_KASUS_PER_SESI, `${jadi.length} berhasil, ${kasusSesi} di DB`);

  // 4. Pesan slot foto serentak untuk satu kasus.
  const kasusId = (jadi[0] as { id: string }).id;
  const r4 = await Promise.all(
    Array.from({ length: 10 }, () =>
      pesanSlot(s3, kasusId, { jenis: "packing", tipeKonten: "image/jpeg", ukuran: 1000 })
        .then(() => "ok")
        .catch((e: { status?: number }) => `tolak:${e.status ?? "?"}`),
    ),
  );
  const [{ n: slot }] = (await db.execute(sql`SELECT count(*)::int AS n FROM bukti WHERE kasus_id = ${kasusId}`)).rows as { n: number }[];
  cek(`10 pesan slot serentak satu kasus: tepat ${MAKS_FOTO} slot`, r4.filter((x) => x === "ok").length === MAKS_FOTO && slot === MAKS_FOTO, JSON.stringify(r4));

  // 5. Sesi lain tidak bisa memesan slot di kasus itu.
  const lain = await sesiBaru();
  const r5 = await pesanSlot(lain, kasusId, { jenis: "packing", tipeKonten: "image/jpeg", ukuran: 1000 }).then(() => "ok", (e: { status?: number }) => `tolak:${e.status}`);
  cek("sesi lain memesan slot di kasus orang: 404", r5 === "tolak:404", r5);

  // 6. Pembersihan kedaluwarsa (fungsi cron yang sama) di skema uji: kasus contoh tidak pernah tersentuh.
  const { bersihkanKasusKedaluwarsa } = await import("../src/db/pembersihan");
  const kontohDulu = (await db.execute(sql`SELECT count(*)::int AS n FROM kasus WHERE contoh`)).rows[0] as { n: number };
  const kontohKedaluwarsa = await db
    .execute(sql`INSERT INTO kasus (contoh, jenis_contoh, slug, aturan_id, aturan_versi, nomor_pesanan, judul, produk, jumlah, alasan_pembeli, tuntutan, batas_banding, kedaluwarsa_pada)
      VALUES (true, 'simulasi', 'uji-contoh-kedaluwarsa', 'tidak-lengkap', '2026-08-10', 'X', 'X', 'X', 1, 'x', 'x', now(), now() - interval '1 day')`)
    .then(() => "masuk", (e: { cause?: { code?: string } }) => `ditolak ${e.cause?.code ?? ""}`);
  cek("database menolak kasus contoh yang punya waktu kedaluwarsa (CHECK kasus_pemilik_cek)", kontohKedaluwarsa.startsWith("ditolak"), kontohKedaluwarsa);
  const sesiLama = await sesiBaru();
  await db.execute(sql`INSERT INTO kasus (sesi_id, contoh, aturan_id, aturan_versi, nomor_pesanan, judul, produk, jumlah, alasan_pembeli, tuntutan, batas_banding, pernyataan_data_pada, kedaluwarsa_pada)
    VALUES (${sesiLama}, false, 'tidak-lengkap', '2026-08-10', 'X', 'Kedaluwarsa', 'X', 1, 'x', 'x', now(), now(), now() - interval '1 hour')`);
  const [{ skema: skemaSebelumBersih }] = (await db.execute(sql`SELECT current_schema() AS skema`)).rows as { skema: string }[];
  if (skemaSebelumBersih !== SKEMA) throw new Error("bukan skema uji; pembersihan tidak dijalankan");
  const panggilanBucket: unknown[] = [];
  const s3Tiruan = { send: async (c: unknown) => (panggilanBucket.push(c), {}) };
  const h = await bersihkanKasusKedaluwarsa({ db: db as never, s3: s3Tiruan as never, bucket: "uji-tiruan" });
  const kontohSesudah = (await db.execute(sql`SELECT count(*)::int AS n FROM kasus WHERE contoh`)).rows[0] as { n: number };
  const [{ n: sisaKedaluwarsa }] = (await db.execute(sql`SELECT count(*)::int AS n FROM kasus WHERE NOT contoh AND kedaluwarsa_pada < now()`)).rows as { n: number }[];
  cek(
    "pembersihan menghapus kasus pengunjung kedaluwarsa saja; semua kasus contoh tetap ada",
    h.kasus === 1 && sisaKedaluwarsa === 0 && kontohSesudah.n === kontohDulu.n && kontohDulu.n >= 6,
    `terhapus ${h.kasus}, contoh ${kontohDulu.n} -> ${kontohSesudah.n}, panggilan bucket ${panggilanBucket.length}`,
  );
} catch (e) {
  cek("uji berhenti karena galat", false, (e as Error)?.stack?.split("\n").slice(0, 3).join(" ") ?? String(e));
} finally {
  const n = await hapusSkemaUji(poolAdmin, SKEMA, hapusObjek).catch((e: Error) => `galat ${e.message}`);
  const sisa = (await daftarSkemaUji(poolAdmin)).filter((x: string) => x === SKEMA);
  cek("skema uji dihapus", sisa.length === 0, `${n} kunci objek diperiksa`);
  await poolAdmin.end();
  const gagal = hasil.filter((h) => !h.ok).length;
  console.log(`\n${hasil.length - gagal}/${hasil.length} LULUS`);
  process.exit(gagal ? 1 : 0);
}
