"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  alasanTanpaPerbandingan,
  fotoPembandingKurang,
  gabungFotoBaca,
  kalimatTanpaPembanding,
  LABEL_STATUS_BACA,
  nomorBelumDibaca,
  statusBaca,
} from "@/lib/foto-dibaca";
import {
  LABEL_ARAH_TEMUAN,
  LABEL_HASIL_BANDING,
  LABEL_IDENTITAS,
  LABEL_JENIS_BANDING,
  SARAN_CEK_KATEGORI,
  TEKS_MODEL_CADANGAN,
  langkahGagalAi,
  PESAN_MENUNGGU_GILIRAN,
  TEKS_BOLEH_TUTUP,
  TEKS_PERKIRAAN_WAKTU,
  TEKS_MODE_TIRUAN,
  teksLamaBerjalan,
  PESAN_SIBUK_AI,
  pesanGagalAi,
  pesanGagalArgumen,
  TEKS_FOTO_TERKUNCI,
  teksFotoPembandingKurang,
  TEKS_PERSETUJUAN_AI,
  TEKS_LANJUTAN_TERPAKAI,
  TEKS_LANJUTAN_ARGUMEN_TERPAKAI,
  LANGKAH_SETELAH_ARGUMEN_TERPAKAI,
} from "@/lib/pesan-ai";
import { gabungLangkahUlang } from "@/lib/langkah-ulang";
import { kalimatKlaim } from "@/lib/agen/arah";
import type { Bukti, IdBukti, Kasus, KategoriRetur, LangkahAgen, Pemeriksaan } from "@/lib/types";
import { cn } from "@/lib/utils";
import { DaftarChip } from "./chip-bukti";

// ---------- Tombol periksa ----------

export function KontrolPeriksa({ kasus, ulang }: { kasus: Kasus; ulang?: boolean }) {
  const router = useRouter();
  const idSetuju = useId();
  const [setuju, setSetuju] = useState(false);
  const [sedang, setSedang] = useState(false);
  const [pesan, setPesan] = useState<string | null>(null);
  const [kuotaHabis, setKuotaHabis] = useState(false);
  const jumlahFoto = kasus.bukti.filter((b) => b.url).length;
  const bisa = jumlahFoto > 0 && setuju && !sedang;
  // Foto pembanding yang dibutuhkan kategori ini belum ada: seller diberi tahu, tetapi tetap boleh melanjutkan.
  const teksKurang = teksFotoPembandingKurang(
    fotoPembandingKurang(kasus.kategori, kasus.bukti.filter((b) => b.url).map((b) => b.jenis)),
    kasus.kategori,
    kasus.batasPeriksaHarian,
  );

  async function periksa() {
    setSedang(true);
    setPesan(null);
    setKuotaHabis(false);
    try {
      const r = await fetch(`/api/kasus/${kasus.uuid}/periksa`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ persetujuan: true }),
      });
      const isi = (await r.json().catch(() => null)) as { ok?: boolean; pesan?: string } | null;
      if (!r.ok || !isi?.ok) {
        setPesan(isi?.pesan ?? "Pemeriksaan belum bisa dimulai. Coba lagi.");
        setKuotaHabis(r.status === 429);
        setSedang(false);
        return;
      }
      router.refresh();
    } catch {
      setPesan("Server tidak bisa dihubungi. Coba lagi.");
      setSedang(false);
    }
  }

  return (
    <section aria-labelledby="judul-periksa" className="border-l-4 border-tinta pl-4">
      <h3 id="judul-periksa" className="text-sedang">{ulang ? "Periksa ulang dengan AI" : "Periksa bukti dengan AI"}</h3>
      {kasus.aiTiruan && (
        <p data-mode-tiruan className="mt-1 border-l-4 border-perlu bg-perlu-muda px-3 py-2 text-kecil font-bold">
          {TEKS_MODE_TIRUAN}
        </p>
      )}
      <p className="mt-1 max-w-[var(--container-baca)] text-kecil text-tinta-lembut">
        Agen membaca foto unggahan, mencocokkan syarat bukti Shopee, lalu memberi penilaian. Keputusan tetap di tangan Anda.
        Batas {kasus.batasPeriksaHarian} pemeriksaan AI per hari untuk setiap pengunjung.
      </p>
      <label htmlFor={idSetuju} className="mt-3 flex max-w-[var(--container-baca)] items-start gap-2 text-kecil">
        <input
          id={idSetuju}
          type="checkbox"
          checked={setuju}
          onChange={(e) => setSetuju(e.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-tinta"
        />
        <span>{TEKS_PERSETUJUAN_AI}</span>
      </label>
      <p className="mt-1 pl-6 text-kecil">
        <Link href="/privasi" className="underline underline-offset-2">
          Apa yang dikirim ke Google
        </Link>
      </p>
      {!kasus.fotoTerkunci && jumlahFoto > 0 && (
        <p className="mt-2 max-w-[var(--container-baca)] border-l-4 border-perlu bg-perlu-muda px-3 py-2 text-kecil">
          {TEKS_FOTO_TERKUNCI}
        </p>
      )}
      {jumlahFoto > 0 && teksKurang && (
        <p id={`${idSetuju}-kurang`} role="note" data-foto-pembanding-kurang className="mt-2 max-w-[var(--container-baca)] border-l-4 border-perlu bg-perlu-muda px-3 py-2 text-kecil">
          {teksKurang}
        </p>
      )}
      <Button
        className="mt-3"
        disabled={!bisa}
        onClick={periksa}
        aria-describedby={jumlahFoto > 0 && teksKurang ? `${idSetuju}-kurang ${idSetuju}-ket` : `${idSetuju}-ket`}
      >
        {sedang ? "Memulai…" : "Periksa bukti"}
      </Button>
      <p id={`${idSetuju}-ket`} className="mt-2 text-kecil text-tinta-lembut">
        {jumlahFoto === 0
          ? "Unggah minimal satu foto bukti dulu."
          : !setuju
            ? "Centang persetujuan di atas untuk mengaktifkan tombol."
            : `${jumlahFoto} foto akan diperiksa.`}
      </p>
      <p role="status" aria-live="polite" className="mt-1 min-h-5 text-kecil font-bold text-lemah">
        {pesan}
      </p>
      {kuotaHabis && <TautanKasusContoh />}
    </section>
  );
}

/** Saat kuota AI habis: kasus contoh tetap bisa dibuka karena tidak memakai AI. */
export function TautanKasusContoh() {
  return (
    <p className="mt-1 text-kecil">
      <Link href="/kasus/sim-0412" className="font-bold underline">
        Buka kasus contoh
      </Link>{" "}
      <span className="text-tinta-lembut">atau </span>
      <Link href="/kasus" className="underline">
        lihat semua kasus contoh
      </Link>
      <span className="text-tinta-lembut">. Kasus contoh tidak memakai kuota AI.</span>
    </p>
  );
}

// ---------- Daftar langkah ----------

const LABEL_LANGKAH: Record<string, LangkahAgen["status"]> = {
  menunggu: "Menunggu",
  berjalan: "Berjalan",
  selesai: "Selesai",
  menunggu_seller: "Menunggu seller",
  gagal: "Gagal",
};

export function DaftarLangkah({ langkah, selesai }: { langkah: LangkahAgen[]; selesai: boolean }) {
  if (langkah.length === 0) return <p className="mt-2 text-kecil text-tinta-lembut">Belum ada langkah yang tercatat.</p>;
  return (
    <ol className="mt-2">
      {gabungLangkahUlang(langkah).map((l) => {
        // Langkah rencana yang tidak pernah dijalankan pada pemeriksaan yang sudah berakhir.
        const status = selesai && l.status === "Menunggu" ? "Tidak dijalankan" : l.status;
        return (
          <li key={l.urutan} className="grid grid-cols-[1.75rem_1fr] gap-x-2 border-t border-garis py-2 first:border-t-0">
            <span className="cap angka text-sedang leading-6 text-tinta-lembut">{l.urutan}</span>
            <div>
              <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                <span className="font-bold">{l.judul}</span>
                <span
                  className={cn(
                    "text-kecil",
                    status === "Berjalan" && "font-bold text-tinta",
                    status === "Gagal" && "font-bold text-lemah",
                    (status === "Selesai" || status === "Menunggu" || status === "Tidak dijalankan") && "text-tinta-lembut",
                  )}
                >
                  {status}
                </span>
              </p>
              {l.keteranganPercobaan && (
                <p data-percobaan={l.percobaan} className="text-kecil font-bold">
                  {l.keteranganPercobaan}
                </p>
              )}
              {l.hasil && <p className="text-kecil text-tinta-lembut">{l.hasil}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// ---------- Progres (polling) ----------

interface StatusPolling {
  status: "menunggu" | "berjalan" | "selesai" | "gagal";
  statusArgumen?: "belum" | "berjalan" | "selesai" | "gagal";
  sibuk: boolean;
  /** Detik sejak pekerjaan dimulai, dari server. NULL sebelum status pertama dimuat. */
  detik: number | null;
  langkah: { urutan: number; judul: string; hasil: string | null; status: string; alat?: string | null }[];
}

/**
 * Detik terakhir yang diketahui per pemeriksaan. Komponen bisa dipasang ulang saat tata letak berganti (misalnya
 * layar diputar); dengan ini lama berjalan langsung tampil tanpa menunggu status berikutnya.
 */
const detikTerakhir = new Map<string, { detik: number; pada: number }>();
const detikAwal = (id: string) => {
  const t = detikTerakhir.get(id);
  return t ? t.detik + Math.floor((Date.now() - t.pada) / 1_000) : null;
};

/** Polling status. Berhenti saat pemeriksaan berakhir dan uji argumen tidak sedang berjalan. */
export function ProgresPemeriksaan({ kasus, awal }: { kasus: Kasus; awal: Pemeriksaan }) {
  const router = useRouter();
  const [data, setData] = useState<StatusPolling>({
    status: awal.status === "Berjalan" ? "berjalan" : awal.status === "Selesai" ? "selesai" : "menunggu",
    statusArgumen: awal.statusArgumen,
    sibuk: false,
    detik: detikAwal(awal.id) ?? awal.detikBerjalan ?? null,
    langkah: awal.rencana.map((l) => ({ urutan: l.urutan, judul: l.judul, hasil: l.hasil, status: l.status.toLowerCase() })),
  });
  const [putus, setPutus] = useState(false);
  // Detik bertambah setiap detik di antara dua tarikan status; nilai dari server menyetel ulang hitungannya.
  const [tambahan, setTambahan] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTambahan((n) => n + 1), 1_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    let aktif = true;
    let t: ReturnType<typeof setTimeout>;
    async function tarik() {
      try {
        const r = await fetch(`/api/kasus/${kasus.uuid}/periksa`, { cache: "no-store" });
        const isi = (await r.json()) as ({ ok: boolean } & StatusPolling) | null;
        if (!aktif) return;
        if (r.ok && isi?.ok) {
          setPutus(false);
          setData(isi);
          setTambahan(0);
          if (typeof isi.detik === "number") detikTerakhir.set(awal.id, { detik: isi.detik, pada: Date.now() });
          const berakhir = isi.status === "gagal" || (isi.status === "selesai" && isi.statusArgumen !== "berjalan");
          if (berakhir) {
            router.refresh();
            return;
          }
        } else setPutus(true);
      } catch {
        if (aktif) setPutus(true);
      }
      if (aktif) t = setTimeout(tarik, 2_000);
    }
    t = setTimeout(tarik, 200);
    return () => {
      aktif = false;
      clearTimeout(t);
    };
  }, [kasus.uuid, router, awal.id]);

  const langkah: LangkahAgen[] = data.langkah.map((l) => ({
    urutan: l.urutan,
    judul: l.judul,
    hasil: l.hasil,
    status: LABEL_LANGKAH[l.status] ?? "Menunggu",
    waktu: null,
    alat: l.alat ?? null,
  }));

  const argumen = data.status === "selesai";
  const berjalan = langkah.find((l) => l.status === "Berjalan");
  const detik = data.detik === null ? null : data.detik + tambahan;
  return (
    <section aria-labelledby="judul-progres" aria-busy="true" data-progres-pemeriksaan>
      <h3 id="judul-progres" className="text-sedang">{argumen ? "Pembela dan Penguji bekerja" : "Pemeriksaan AI berjalan"}</h3>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-kecil">
        <dt className="text-tinta-lembut">Langkah</dt>
        <dd data-langkah-berjalan className="font-bold">
          {berjalan ? berjalan.judul : data.status === "menunggu" ? "Menunggu mulai" : "Menyiapkan langkah berikutnya"}
        </dd>
        <dt className="text-tinta-lembut">Sudah berjalan</dt>
        <dd data-lama-berjalan className="angka">
          {detik === null ? "menghitung…" : teksLamaBerjalan(detik)}
        </dd>
        <dt className="text-tinta-lembut">Perkiraan</dt>
        <dd>{TEKS_PERKIRAAN_WAKTU}</dd>
      </dl>
      <p role="status" aria-live="polite" className="mt-1 text-kecil font-bold">
        {data.status === "menunggu"
          ? PESAN_MENUNGGU_GILIRAN
          : data.sibuk
            ? PESAN_SIBUK_AI
            : argumen
              ? "Foto sudah diperiksa. Pembela menyusun argumen, lalu Penguji mengujinya. Halaman ini diperbarui sendiri."
              : "Agen sedang bekerja. Halaman ini diperbarui sendiri."}
      </p>
      {putus && <p className="mt-1 text-kecil text-perlu">Status belum bisa dimuat. Mencoba lagi…</p>}
      <p data-boleh-tutup className="mt-2 max-w-[var(--container-baca)] border-l-4 border-garis-tegas pl-3 text-kecil">
        {TEKS_BOLEH_TUTUP}
      </p>
      <DaftarLangkah langkah={langkah} selesai={false} />
    </section>
  );
}

// ---------- Hasil AI ----------

export function KeteranganAi({ p, contohAsli = false }: { p: Pemeriksaan; contohAsli?: boolean }) {
  const model = [
    p.modelFoto && `foto: ${p.modelFoto}${p.modelFotoCadangan ? " (model cadangan)" : ""}`,
    p.model && `koordinasi: ${p.model}`,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <div className="border-l-4 border-penanda bg-penanda-muda px-3 py-2 text-kecil">
      <p>
        <strong>Hasil pemeriksaan AI</strong>, bukan simulasi contoh. Dibuat layanan AI Google{model ? ` (${model})` : ""} dari{" "}
        {contohAsli ? "foto dan data kasus contoh ini, ditampilkan apa adanya" : "data kasus Anda"}. AI bisa keliru; periksa sendiri foto yang dirujuk sebelum memutuskan.
      </p>
      {p.modelFotoCadangan && (
        <p data-model-cadangan className="mt-1">
          {TEKS_MODEL_CADANGAN}
        </p>
      )}
    </div>
  );
}

const nomorDari = (id: IdBukti) => Number(id.slice(1));

export function HasilFotoAi({ p, bukti, kategori }: { p: Pemeriksaan; bukti: Bukti[]; kategori: KategoriRetur }) {
  // Semua foto unggahan sah. Foto tanpa hasil baca berstatus "Belum dibaca", berbeda dari "Tidak terbaca".
  const foto = gabungFotoBaca(
    bukti.filter((b) => !b.ilustrasi).map((b) => ({ nomor: nomorDari(b.id), jenis: b.jenis })),
    p.temuanFoto.map((t) => ({ nomor: nomorDari(t.bukti), kualitas: t.kualitas })),
  );
  const temuan = new Map(p.temuanFoto.map((t) => [nomorDari(t.bukti), t]));
  const belum = nomorBelumDibaca(foto).map((n) => `B${n}` as IdBukti);
  // Catatan klaim dihitung kode dari perbandingan bertanda klaim (sama dengan kalimat di alasan).
  const catatanKlaim = p.arah
    ? kalimatKlaim(
        kategori,
        p.perbandingan.map((c) => ({ ...c, bukti_awal: c.buktiAwal, bukti_retur: c.buktiRetur })),
        p.arah,
        p.identitas ?? null,
      )
    : null;
  // Foto pembanding belum lengkap (dihitung dari foto yang dibaca pada pemeriksaan ini, sama dengan alasan).
  const tanpaPembanding = kalimatTanpaPembanding(kategori, foto.filter((f) => f.kualitas !== null).map((f) => f.jenis));
  return (
    <>
      {belum.length > 0 && (
        <p role="note" className="border-l-4 border-lemah bg-lemah-muda px-3 py-2 text-kecil">
          <strong>Pemeriksaan ini tidak lengkap.</strong> Foto {belum.join(", ")} belum dibaca pada pemeriksaan ini, jadi
          hasil di bawah belum memperhitungkannya. Belum dibaca tidak sama dengan tidak terbaca. Jalankan pemeriksaan ulang
          bila kuota masih ada.
        </p>
      )}

      {p.arah && (
        <section aria-labelledby="judul-arah">
          <h3 id="judul-arah" className="text-sedang">Arah temuan</h3>
          <p className="mt-1 font-bold">{LABEL_ARAH_TEMUAN[p.arah]}</p>
          {tanpaPembanding ? (
            <p role="note" data-tanpa-pembanding className="mt-1 max-w-[var(--container-baca)] text-kecil">
              {tanpaPembanding}
            </p>
          ) : (
            <p className="mt-1 text-kecil text-tinta-lembut">
              Dihitung sistem dari {p.identitas ? "identitas barang dan perbandingan foto" : "perbandingan foto"} di bawah,
              terhadap alasan banding Anda.
            </p>
          )}
          {catatanKlaim && (
            <p role="note" data-catatan-klaim className="mt-2 max-w-[var(--container-baca)] border-l-4 border-perlu bg-perlu-muda px-3 py-2 text-kecil">
              {catatanKlaim}
            </p>
          )}
        </section>
      )}

      {p.identitas && (
        <section aria-labelledby="judul-identitas" data-identitas={p.identitas.hasil}>
          <h3 id="judul-identitas" className="text-sedang">Barang yang dikembalikan</h3>
          <p className={cn("mt-1 font-bold", p.identitas.hasil === "tidak_pasti" && "text-perlu")}>
            {LABEL_IDENTITAS[p.identitas.hasil]}
          </p>
          <p className="mt-1 max-w-[var(--container-baca)] text-kecil">{p.identitas.keterangan}</p>
          {p.identitas.diabaikan.length > 0 && (
            <p className="mt-1 max-w-[var(--container-baca)] text-kecil text-tinta-lembut">
              Tidak dihitung sebagai tanda barang berbeda: {p.identitas.diabaikan.join(", ")}.
            </p>
          )}
          {kategori === "tidak-lengkap" && p.identitas.hasil === "berbeda" && (
            <p role="note" data-saran-kategori className="mt-2 max-w-[var(--container-baca)] border-l-4 border-perlu bg-perlu-muda px-3 py-2 text-kecil">
              {SARAN_CEK_KATEGORI}
            </p>
          )}
        </section>
      )}

      {foto.length > 0 && (
        <section aria-labelledby="judul-temuan">
          <h3 id="judul-temuan" className="text-sedang">Yang terbaca dari foto</h3>
          <ul className="mt-2 border-y border-garis">
            {foto.map((f) => {
              const t = temuan.get(f.nomor);
              const s = statusBaca(f);
              return (
                <li key={f.nomor} className="grid gap-1 border-t border-garis px-1 py-2.5 first:border-t-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <DaftarChip ids={[`B${f.nomor}` as IdBukti]} />
                    <span
                      className={cn(
                        "text-kecil font-bold",
                        s === "kurang_jelas" && "text-perlu",
                        (s === "tidak_terbaca" || s === "belum_dibaca") && "text-lemah",
                      )}
                    >
                      {LABEL_STATUS_BACA[s]}
                    </span>
                  </p>
                  {t ? (
                    <>
                      <p className="text-kecil">Terlihat: {t.terlihat}</p>
                      <p className="text-kecil text-tinta-lembut">Belum pasti: {t.tidakPasti}</p>
                    </>
                  ) : (
                    <p className="text-kecil text-tinta-lembut">Foto ini tidak dikirim ke pembaca foto pada pemeriksaan ini.</p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {p.perbandingan.length === 0 && foto.length > 0 && (
        <section aria-labelledby="judul-banding">
          <h3 id="judul-banding" className="text-sedang">Perbandingan foto</h3>
          <p className="mt-1 max-w-[var(--container-baca)] text-kecil">
            <strong>Tidak ada perbandingan.</strong> {alasanTanpaPerbandingan(foto)}
          </p>
        </section>
      )}

      {p.perbandingan.length > 0 && (
        <section aria-labelledby="judul-banding">
          <h3 id="judul-banding" className="text-sedang">Perbandingan foto</h3>
          <p className="mt-1 text-kecil text-tinta-lembut">
            Sama, berbeda, atau tidak pasti dihitung sistem dari pengamatan AI. Hanya yang terlihat di foto yang dibandingkan.
          </p>
          <ul className="mt-2 border-y border-garis">
            {p.perbandingan.map((c, i) => (
              <li key={i} className="grid gap-1 border-t border-garis px-1 py-2.5 first:border-t-0 sm:grid-cols-[1fr_auto]">
                <div>
                  <p className="font-bold">
                    {LABEL_JENIS_BANDING[c.jenis]}: {c.hal}
                    {c.diklaim && (
                      <>
                        {" "}
                        <span className="font-normal text-kecil text-tinta-lembut">(disebut di klaim Anda)</span>
                      </>
                    )}
                  </p>
                  <p className="text-kecil text-tinta-lembut">{c.keterangan}</p>
                </div>
                <div className="flex items-center gap-2 sm:justify-end">
                  <DaftarChip ids={[c.buktiAwal, c.buktiRetur].filter((x): x is NonNullable<typeof x> => !!x)} />
                  <span
                    className={cn(
                      "text-kecil font-bold",
                      c.hasil === "berbeda" && "text-tinta",
                      c.hasil === "tidak_pasti" && "text-perlu",
                      c.hasil === "sama" && "text-tinta-lembut",
                    )}
                  >
                    {LABEL_HASIL_BANDING[c.hasil]}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {p.fotoTambahan.length > 0 && (
        <section aria-labelledby="judul-tambahan">
          <h3 id="judul-tambahan" className="text-sedang">Usulan foto tambahan</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-kecil">
            {p.fotoTambahan.map((f, i) => (
              <li key={i}>{f.permintaan}</li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

/** POST lanjutan (pemeriksaan atau uji argumen) lalu muat ulang data halaman. */
function useLanjutkan(kasus: Kasus, pesanAwal: string) {
  const router = useRouter();
  const [sedang, setSedang] = useState(false);
  const [pesan, setPesan] = useState<string | null>(null);
  const [kuotaHabis, setKuotaHabis] = useState(false);
  async function lanjut() {
    setSedang(true);
    setPesan(null);
    try {
      const r = await fetch(`/api/kasus/${kasus.uuid}/periksa/lanjut`, { method: "POST" });
      const isi = (await r.json().catch(() => null)) as { ok?: boolean; pesan?: string } | null;
      if (!r.ok || !isi?.ok) {
        setPesan(isi?.pesan ?? pesanAwal);
        if (r.status === 429) setKuotaHabis(true);
        setSedang(false);
        return;
      }
      router.refresh();
    } catch {
      setPesan("Server tidak bisa dihubungi. Coba lagi.");
      setSedang(false);
    }
  }
  return { sedang, pesan, kuotaHabis, lanjut };
}

export function PesanGagal({ kasus, p }: { kasus: Kasus; p: Pemeriksaan }) {
  const bisaLanjut = !!p.bisaLanjutkan && !kasus.contoh;
  const l = useLanjutkan(kasus, "Pemeriksaan belum bisa dilanjutkan. Coba lagi.");
  const langkahBerikut = langkahGagalAi(p.kodeGalat, { bisaLanjut });
  return (
    <section aria-labelledby="judul-gagal" data-pesan-gagal className="border-l-4 border-lemah bg-lemah-muda px-3 py-2">
      <h3 id="judul-gagal" className="text-sedang">Pemeriksaan belum selesai</h3>
      <p className="mt-1 max-w-[var(--container-baca)] text-kecil">{pesanGagalAi(p.kodeGalat)}</p>
      {langkahBerikut && (
        <p className="mt-1 max-w-[var(--container-baca)] text-kecil">
          <strong>Langkah berikutnya:</strong> {langkahBerikut}
        </p>
      )}
      {bisaLanjut ? (
        <Button className="mt-2" disabled={l.sedang} onClick={l.lanjut}>
          {l.sedang ? "Memulai…" : "Lanjutkan pemeriksaan"}
        </Button>
      ) : (
        <p className="mt-1 text-kecil text-tinta-lembut" data-lanjutan-terpakai={p.dariLanjutan ? "" : undefined}>
          {p.dariLanjutan ? `${TEKS_LANJUTAN_TERPAKAI} ` : ""}Tidak ada hasil yang ditampilkan dari pemeriksaan ini.
        </p>
      )}
      <p role="status" aria-live="polite" className="mt-1 min-h-5 text-kecil font-bold text-lemah">
        {l.pesan}
      </p>
      {(p.kodeGalat === "kuota_habis" || l.kuotaHabis) && <TautanKasusContoh />}
    </section>
  );
}

/** Pembela atau Penguji gagal: hasil foto tetap tampil, dan seller bisa melanjutkan sekali tanpa membaca foto ulang. */
export function PesanGagalArgumen({ kasus, p }: { kasus: Kasus; p: Pemeriksaan }) {
  const { sedang, pesan, kuotaHabis: habis, lanjut } = useLanjutkan(kasus, "Uji argumen belum bisa dilanjutkan. Coba lagi.");
  const kuotaHabis = habis || p.kodeGalatArgumen === "kuota_habis";
  const bisaLanjut = !!p.bisaLanjutkanArgumen && !kasus.contoh;

  return (
    <section aria-labelledby="judul-argumen-gagal" data-argumen-gagal className="border-l-4 border-perlu bg-perlu-muda px-3 py-2">
      <h3 id="judul-argumen-gagal" className="text-sedang">
        {p.statusArgumen === "belum" ? "Uji argumen belum dijalankan" : "Uji argumen belum selesai"}
      </h3>
      <p className="mt-1 text-kecil">
        {p.statusArgumen === "belum"
          ? "Hasil ini dibuat sebelum Pembela dan Penguji tersedia."
          : pesanGagalArgumen(p.kodeGalatArgumen)}{" "}
        Hasil pemeriksaan foto dan syarat di bawah tetap berlaku.
      </p>
      {bisaLanjut ? (
        <>
          <Button className="mt-2" variant="outline" disabled={sedang} onClick={lanjut}>
            {sedang ? "Memulai…" : "Lanjutkan uji argumen"}
          </Button>
          <p className="mt-1 text-kecil text-tinta-lembut">Foto tidak dibaca ulang. Bisa dilanjutkan satu kali.</p>
        </>
      ) : (
        <>
          <p className="mt-1 text-kecil text-tinta-lembut" data-lanjutan-terpakai>
            {TEKS_LANJUTAN_ARGUMEN_TERPAKAI}
          </p>
          <p className="mt-1 max-w-[var(--container-baca)] text-kecil">
            <strong>Langkah berikutnya:</strong> {LANGKAH_SETELAH_ARGUMEN_TERPAKAI}
          </p>
        </>
      )}
      <p role="status" aria-live="polite" className="mt-1 min-h-5 text-kecil font-bold text-lemah">
        {pesan}
      </p>
      {kuotaHabis && <TautanKasusContoh />}
    </section>
  );
}

export function ArgumenBelumTersedia() {
  return (
    <section aria-labelledby="judul-argumen">
      <h3 id="judul-argumen" className="text-sedang">Argumen dan bantahan</h3>
      <dl className="mt-2 grid gap-2 text-kecil sm:grid-cols-2">
        <div className="border border-dashed border-garis-tegas p-3">
          <dt className="font-bold">Pembela</dt>
          <dd className="text-tinta-lembut">Belum tersedia</dd>
        </div>
        <div className="border border-dashed border-garis-tegas p-3">
          <dt className="font-bold">Penguji</dt>
          <dd className="text-tinta-lembut">Belum tersedia</dd>
        </div>
      </dl>
    </section>
  );
}
