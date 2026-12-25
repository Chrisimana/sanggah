"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LabelKekuatan, SkalaKekuatan } from "@/components/situs/status";
import { namaSyaratDariKode } from "@/data/aturan-shopee";
import { CATATAN_SARAN, SARAN_AKHIR } from "@/lib/agen/syarat";
import { dipakaiBawaan, kalimatTinjau, teksTombolSetujui } from "@/lib/keputusan";
import { PESAN_UJI_ARGUMEN_BELUM_SELESAI } from "@/lib/pesan-ai";
import { putuskan } from "@/lib/server/aksi-kasus";
import type { Kasus, Kekuatan, Keputusan } from "@/lib/types";
import { DAFTAR_KEKUATAN } from "@/lib/types";
import { cn } from "@/lib/utils";
import { formatWaktu } from "@/lib/waktu";
import { PenyuntingArgumen, type PilihanArgumen } from "./penyunting-argumen";

type Mode = null | "setujui" | "ubah" | "tolak";
type Aksi = "setujui" | "ubah" | "tolak" | "batal";

const PESAN_KONEKSI_PUTUS = "Koneksi terputus sebelum keputusan terkirim. Periksa internet Anda, lalu tekan tombolnya lagi.";

const PESAN_SUKSES: Record<Aksi, string> = {
  setujui: "Disetujui. Berkas banding siap dibuka. Tercatat di riwayat.",
  ubah: "Penilaian Anda disimpan. Penilaian sistem tidak berubah. Tercatat di riwayat.",
  tolak: "Ditolak. Tercatat di riwayat.",
  batal: "Keputusan dan penilaian Anda dibatalkan. Tercatat di riwayat.",
};

const LABEL_STATUS = { Setujui: "Disetujui seller", Ubah: "Penilaian diubah seller", Tolak: "Ditolak seller" } as const;

export function hrefBerkas(kasus: Kasus) {
  return `/kasus/${kasus.id}/berkas`;
}

function kunciBaru() {
  return crypto.randomUUID();
}

function RingkasKeputusan({ k, kasus }: { k: Keputusan; kasus: Kasus }) {
  const dipakai = k.argumen?.filter((a) => a.dipakai) ?? [];
  const diubah = dipakai.filter((a) => a.teksSeller !== null);
  return (
    <div className="mt-2 space-y-1 border-l-4 border-tinta py-1 pl-3">
      <p className="font-bold">{LABEL_STATUS[k.aksi]}</p>
      <p className="angka text-kecil text-tinta-lembut">{formatWaktu(k.waktu)} WIB</p>
      {k.aksi === "Setujui" && (
        <p className="text-kecil">
          {dipakai.length ? `Argumen dipakai: ${dipakai.map((a) => a.kode).join(", ")}.` : "Tanpa argumen."}
          {diubah.length > 0 && ` Teks ${diubah.map((a) => a.kode).join(", ")} diubah Anda.`}
        </p>
      )}
      {k.aksi === "Ubah" && k.catatan && <p className="text-kecil">Catatan: {k.catatan}</p>}
      {k.aksi === "Tolak" && <p className="text-kecil">{k.catatan ? `Alasan: ${k.catatan}` : "Tanpa alasan."}</p>}
      {k.aksi === "Setujui" && !kasus.persetujuan?.usang && (
        <Link href={hrefBerkas(kasus)} className={cn(buttonVariants({ variant: "default" }), "mt-2 w-full")}>
          Buka berkas banding
        </Link>
      )}
    </div>
  );
}

function TombolMati({ label }: { label: string[] }) {
  return (
    <div className="mt-3 grid gap-2" aria-hidden>
      {label.map((t) => (
        <Button key={t} variant="outline" className="w-full" disabled tabIndex={-1}>
          {t}
        </Button>
      ))}
    </div>
  );
}

export function PanelKeputusan({ kasus }: { kasus: Kasus }) {
  const router = useRouter();
  const p = kasus.pemeriksaan;
  const k = kasus.keputusan;
  const setuju = kasus.persetujuan;
  const [mode, setMode] = useState<Mode>(null);
  const [kekuatanBaru, setKekuatanBaru] = useState<Kekuatan>(kasus.penilaianSeller ?? p?.kekuatan ?? "Perlu bukti");
  const [catatan, setCatatan] = useState("");
  const [pilihan, setPilihan] = useState<Record<string, PilihanArgumen>>({});
  const [pesan, setPesan] = useState<{ teks: string; galat: boolean; berkas?: boolean } | null>(null);
  const [sedang, mulai] = useTransition();
  const kunci = useRef<string | null>(null);
  const idCatatan = useId();
  const idForm = useId();
  const refJudulForm = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (mode) refJudulForm.current?.focus();
  }, [mode]);

  const pembela = p?.argumen.filter((a) => a.pihak === "Pembela" && a.uuid) ?? [];
  const bantahan = p?.argumen.filter((a) => a.pihak === "Penguji") ?? [];

  function buka(m: Mode) {
    setPesan(null);
    kunci.current = kunciBaru();
    if (m === "setujui") {
      // Persetujuan ulang atas pemeriksaan yang sama memakai pilihan sebelumnya; selain itu pilihan bawaan.
      const lama = setuju?.padaPemeriksaanIni ? setuju.keputusan.argumen : undefined;
      const awal: Record<string, PilihanArgumen> = {};
      for (const a of pembela) {
        const l = lama?.find((x) => x.kode === a.id);
        awal[a.uuid!] = l
          ? { dipakai: l.dipakai, teks: l.teksSeller ?? a.isi }
          : { dipakai: dipakaiBawaan(bantahan.find((b) => b.id === a.id)?.statusUji), teks: a.isi };
      }
      setPilihan(awal);
    }
    if (m === "ubah") setKekuatanBaru(kasus.penilaianSeller ?? p?.kekuatan ?? "Perlu bukti");
    setCatatan("");
    setMode(m);
  }

  if (!p || p.status !== "Selesai" || !p.kekuatan) {
    const statusTeks =
      p?.status === "Berjalan" || p?.status === "Menunggu"
        ? "Pemeriksaan berjalan"
        : p?.status === "Gagal"
          ? "Pemeriksaan gagal"
          : "Menunggu pemeriksaan";
    return (
      <div className="space-y-[var(--spacing-blok)]">
        <section aria-labelledby="judul-kekuatan">
          <h3 id="judul-kekuatan" className="text-sedang">Kekuatan kasus</h3>
          <p className="cap mt-2 text-[2rem] leading-none text-tinta-lembut">Belum diperiksa</p>
        </section>
        <section aria-labelledby="judul-putusan" className="border-t-4 border-tinta pt-4">
          <h3 id="judul-putusan" className="text-sedang">Keputusan Anda</h3>
          <p className="mt-1">
            Tombol aktif setelah pemeriksaan selesai. Status kasus ini: <strong>{statusTeks}</strong>.
          </p>
          {p?.status === "Gagal" && !kasus.contoh && (
            <p className="mt-1 text-kecil">
              <a href="#judul-periksa" className="underline">Periksa ulang dengan AI</a> di panel Pemeriksaan.
            </p>
          )}
          <TombolMati label={["Setujui", "Ubah penilaian", "Tolak"]} />
        </section>
      </div>
    );
  }

  const kekuatan = p.kekuatan;
  const pemeriksaanId = p.id;
  // Hasil lama bisa masih berisi kode syarat: tampilkan nama syarat.
  const buktiKurang = p.buktiKurang.map((b) => namaSyaratDariKode(kasus.kategori, b));
  const ai = p.sumber === "ai";
  const baruBerjalan = kasus.pemeriksaanBaru && kasus.pemeriksaanBaru.status !== "Gagal";
  const argumenBerjalan = ai && p.statusArgumen === "berjalan";
  const berjalan = !!baruBerjalan || argumenBerjalan;
  const argumenBelumSelesai = ai && (p.statusArgumen === "gagal" || p.statusArgumen === "belum");
  const kuat = kekuatan === "Kuat";
  const usang = !!setuju?.usang;
  const dicentang = pembela.filter((a) => pilihan[a.uuid!]?.dipakai);
  const adaKosong = dicentang.some((a) => !pilihan[a.uuid!]?.teks.trim());

  function kirim(aksi: Aksi, tambahan?: { kekuatanSeller?: Kekuatan; catatan?: string }) {
    setPesan(null);
    const kunciKirim = kunci.current ?? kunciBaru();
    kunci.current = kunciKirim;
    mulai(async () => {
      // Jaringan putus: pesan di panel, bukan halaman galat. Kunci kiriman dipertahankan, jadi mengulang tidak
      // membuat keputusan ganda bila kiriman pertama ternyata sudah sampai.
      const r = await putuskan({
        kasus: kasus.id,
        pemeriksaanId,
        aksi,
        kunci: kunciKirim,
        ...tambahan,
        ...(aksi === "setujui"
          ? {
              argumen: pembela.map((a) => ({
                argumenId: a.uuid!,
                dipakai: pilihan[a.uuid!]?.dipakai ?? false,
                teks: pilihan[a.uuid!]?.teks ?? a.isi,
              })),
            }
          : {}),
      }).catch(() => ({ ok: false as const, pesan: PESAN_KONEKSI_PUTUS, muatUlang: false }));
      if (!r.ok) {
        setPesan({ teks: r.pesan, galat: true });
        if (r.muatUlang) {
          setMode(null);
          router.refresh();
        }
        return;
      }
      kunci.current = null;
      setMode(null);
      setCatatan("");
      setPesan({ teks: PESAN_SUKSES[aksi], galat: false, berkas: aksi === "setujui" });
      router.refresh();
    });
  }

  return (
    <div className="space-y-[var(--spacing-blok)]">
      <section aria-labelledby="judul-kekuatan">
        <h3 id="judul-kekuatan" className="text-sedang">Kekuatan kasus</h3>
        <p className="text-kecil text-tinta-lembut">
          Penilaian sistem{p.sumber === "simulasi" ? " (simulasi)" : " dari arah temuan dan syarat bukti"}.
        </p>
        <div className="mt-3">
          <SkalaKekuatan kekuatan={kekuatan} />
        </div>
        {ai && p.kekuatanKoordinator && p.kekuatanKoordinator !== kekuatan && (
          <p className="mt-2 text-kecil text-tinta-lembut">
            Diturunkan dari {p.kekuatanKoordinator} setelah Penguji menguji argumen. Hasil Penguji tidak pernah menaikkan kekuatan.
          </p>
        )}
        <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-garis pt-3 text-kecil">
          <div>
            <dt className="text-tinta-lembut">Penilaian sistem</dt>
            <dd className="mt-1"><LabelKekuatan kekuatan={kekuatan} className="text-kecil" /></dd>
          </div>
          <div>
            <dt className="text-tinta-lembut">Penilaian Anda</dt>
            <dd className="mt-1">
              {kasus.penilaianSeller ? (
                <LabelKekuatan kekuatan={kasus.penilaianSeller} className="text-kecil" />
              ) : (
                <span className="font-bold">Belum diubah</span>
              )}
            </dd>
          </div>
        </dl>
        {kasus.penilaianSeller && (
          <p className="mt-1 text-kecil text-tinta-lembut">Penilaian Anda dicatat terpisah dan tidak mengubah hasil sistem.</p>
        )}
      </section>

      <section aria-labelledby="judul-saran" className="border-l-4 border-tinta pl-4">
        <h3 id="judul-saran" className="text-sedang">Saran</h3>
        <p className="cap mt-1 text-besar">{SARAN_AKHIR[kekuatan]}</p>
        <p className="mt-1 text-kecil text-tinta-lembut">
          Dihitung sistem dari kekuatan kasus{p.sumber === "simulasi" ? " (simulasi)" : ""}. {CATATAN_SARAN}
        </p>
        {argumenBerjalan && <p className="mt-1 text-kecil font-bold">Pembela dan Penguji masih bekerja; saran bisa turun.</p>}
        {argumenBelumSelesai && <p className="mt-1 text-kecil font-bold text-perlu">{PESAN_UJI_ARGUMEN_BELUM_SELESAI}. Saran ini dari pemeriksaan foto dan syarat saja.</p>}
      </section>

      <section aria-labelledby="judul-alasan">
        <h3 id="judul-alasan" className="text-sedang">Alasan</h3>
        <p className="mt-1">{p.alasan}</p>
      </section>

      <section aria-labelledby="judul-kurang">
        <h3 id="judul-kurang" className="text-sedang">Bukti yang kurang</h3>
        {buktiKurang.length === 0 ? (
          <p className="mt-1 text-tinta-lembut">Tidak ada. Semua syarat sudah terpenuhi.</p>
        ) : (
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {buktiKurang.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="judul-putusan" className="border-t-4 border-tinta pt-4" aria-busy={sedang}>
        <h3 id="judul-putusan" className="text-sedang">Keputusan Anda</h3>

        {setuju && usang && (
          <div className="mt-2 border-2 border-perlu bg-perlu-muda p-3 text-kecil">
            <p className="font-bold">Perlu ditinjau lagi</p>
            <p className="mt-1">{kalimatTinjau(setuju.sebab, setuju.fotoBaru)}</p>
            <p className="mt-1">
              Disetujui {formatWaktu(setuju.keputusan.waktu)} WIB. Berkas lama masih bisa dilihat, tetapi tidak bisa dicetak
              atau disalin sebagai versi terbaru.
            </p>
            <p className="mt-2 font-bold">Pilih salah satu:</p>
            <ul className="mt-1 list-disc space-y-1 pl-5">
              {!kasus.contoh && ai && (
                <li>
                  <a href="#judul-periksa" className="underline">Periksa ulang dengan AI</a> agar foto baru ikut dibaca.
                </li>
              )}
              <li>Tinjau hasil di atas, lalu setujui lagi dengan tombol Setujui di bawah.</li>
              <li>
                <Link href={hrefBerkas(kasus)} className="underline">Lihat berkas lama</Link>
              </li>
            </ul>
          </div>
        )}

        {k && <RingkasKeputusan k={k} kasus={kasus} />}

        {berjalan ? (
          <div className="mt-3 space-y-2">
            <p className="text-kecil">
              {baruBerjalan
                ? "Pemeriksaan ulang sedang berjalan. Keputusan dan cetak berkas aktif lagi setelah selesai."
                : "Tunggu Pembela dan Penguji selesai. Tombol aktif lagi setelah itu."}
            </p>
            <TombolMati label={["Setujui", "Ubah penilaian", "Tolak"]} />
          </div>
        ) : mode === "setujui" ? (
          <form
            id={idForm}
            onSubmit={(e) => {
              e.preventDefault();
              if (adaKosong || sedang) return;
              kirim("setujui");
            }}
            className="mt-3 space-y-3"
          >
            <h4 ref={refJudulForm} tabIndex={-1} className="text-isi font-bold">
              {usang ? "Tinjau dan setujui lagi" : "Setujui banding"}
            </h4>
            {!kuat && (
              <div className="border-l-4 border-perlu bg-perlu-muda px-3 py-2 text-kecil">
                <p>
                  Kekuatan kasus: <strong>{kekuatan}</strong>. Saran sistem: {SARAN_AKHIR[kekuatan]}.
                </p>
                {buktiKurang.length > 0 ? (
                  <>
                    <p className="mt-1">Bukti yang masih kurang:</p>
                    <ul className="list-disc pl-5">
                      {buktiKurang.map((b) => (
                        <li key={b}>{b}</li>
                      ))}
                    </ul>
                  </>
                ) : (
                  <p className="mt-1">Tidak ada syarat yang kurang, tetapi arah temuan belum mendukung banding.</p>
                )}
              </div>
            )}
            {argumenBelumSelesai && (
              <p className="border-l-4 border-perlu bg-perlu-muda px-3 py-2 text-kecil font-bold">{PESAN_UJI_ARGUMEN_BELUM_SELESAI}.</p>
            )}
            {kasus.fotoBelumDiperiksa.length > 0 && (
              <p className="border-l-4 border-perlu bg-perlu-muda px-3 py-2 text-kecil">
                <strong>Foto {kasus.fotoBelumDiperiksa.join(", ")} belum diperiksa AI.</strong> Foto itu ikut di berkas dengan
                tanda &quot;belum diperiksa AI&quot;. Periksa ulang dengan AI bila ingin foto itu ikut dinilai.
              </p>
            )}
            <PenyuntingArgumen
              pembela={pembela}
              bantahan={bantahan}
              pilihan={pilihan}
              nonaktif={sedang}
              ubah={(uuid, x) => setPilihan((lama) => ({ ...lama, [uuid]: x }))}
            />
            {pembela.length > 0 && dicentang.length === 0 && (
              <p className="border-l-4 border-perlu bg-perlu-muda px-3 py-2 text-kecil">
                Tidak ada argumen yang dicentang. Berkas banding hanya akan memuat data pesanan, foto, dan syarat bukti.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={sedang || adaKosong}>
                {sedang ? "Menyimpan…" : teksTombolSetujui(kuat, dicentang.length)}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setMode(null)} disabled={sedang}>
                Kembali
              </Button>
            </div>
          </form>
        ) : mode === "ubah" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (sedang) return;
              kirim("ubah", { kekuatanSeller: kekuatanBaru, catatan: catatan.trim() || undefined });
            }}
            className="mt-3 space-y-3"
          >
            <h4 ref={refJudulForm} tabIndex={-1} className="text-isi font-bold">Ubah penilaian</h4>
            <p className="text-kecil text-tinta-lembut">
              Penilaian sistem tetap {kekuatan}. Penilaian Anda dicatat di sampingnya. Sesudahnya Anda tetap bisa Setujui atau Tolak.
            </p>
            <fieldset>
              <legend className="font-bold">Penilaian Anda</legend>
              <div className="mt-1 space-y-1">
                {DAFTAR_KEKUATAN.map((opsi) => (
                  <label key={opsi} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="kekuatan"
                      value={opsi}
                      checked={kekuatanBaru === opsi}
                      onChange={() => setKekuatanBaru(opsi)}
                      className="size-4 accent-tinta"
                    />
                    {opsi}
                  </label>
                ))}
              </div>
            </fieldset>
            <div>
              <Label htmlFor={idCatatan}>Catatan (opsional)</Label>
              <Textarea
                id={idCatatan}
                value={catatan}
                maxLength={300}
                onChange={(e) => setCatatan(e.target.value)}
                className="mt-1"
                placeholder="Misalnya: akan foto ulang kemasan"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={sedang}>
                {sedang ? "Menyimpan…" : "Simpan penilaian"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setMode(null)} disabled={sedang}>
                Kembali
              </Button>
            </div>
          </form>
        ) : mode === "tolak" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (sedang) return;
              kirim("tolak", { catatan: catatan.trim() || undefined });
            }}
            className="mt-3 space-y-3"
          >
            <h4 ref={refJudulForm} tabIndex={-1} className="text-isi font-bold">Tolak banding</h4>
            <div>
              <Label htmlFor={idCatatan}>Alasan (opsional)</Label>
              <Textarea
                id={idCatatan}
                value={catatan}
                maxLength={300}
                onChange={(e) => setCatatan(e.target.value)}
                className="mt-1"
                placeholder="Misalnya: nilai barang lebih kecil dari ongkos kirim ulang"
              />
              <p className="angka mt-1 text-kecil text-tinta-lembut">{catatan.trim().length}/300 karakter</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="tolak" disabled={sedang}>
                {sedang ? "Menyimpan…" : "Tolak banding"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setMode(null)} disabled={sedang}>
                Kembali
              </Button>
            </div>
          </form>
        ) : (
          <div className="mt-3 space-y-3">
            {!k && argumenBelumSelesai && (
              <p className="border-l-4 border-perlu bg-perlu-muda px-3 py-2 text-kecil font-bold">
                {PESAN_UJI_ARGUMEN_BELUM_SELESAI}. Anda tetap boleh memutuskan.
              </p>
            )}
            {!k && kekuatan === "Lemah" && (
              <p className="border-l-4 border-lemah bg-lemah-muda px-3 py-2 text-kecil">
                Sistem menilai kasus ini lemah. Anda tetap boleh mengajukan banding.
              </p>
            )}
            <div>
              <Button
                className="w-full"
                variant={kuat && k?.aksi !== "Setujui" ? "default" : "outline"}
                disabled={sedang}
                onClick={() => buka("setujui")}
              >
                {usang ? "Tinjau dan setujui lagi" : k?.aksi === "Setujui" ? "Ubah pilihan argumen" : "Setujui"}
              </Button>
              <p className="mt-1 text-kecil text-tinta-lembut">Pilih argumen, ubah kalimatnya, lalu siapkan berkas banding.</p>
            </div>
            <div>
              <Button variant="outline" className="w-full" disabled={sedang} onClick={() => buka("ubah")}>
                Ubah penilaian
              </Button>
              <p className="mt-1 text-kecil text-tinta-lembut">Catat penilaian Anda di samping penilaian sistem.</p>
            </div>
            <div>
              <Button variant="tolak" className="w-full" disabled={sedang || k?.aksi === "Tolak"} onClick={() => buka("tolak")}>
                Tolak
              </Button>
              <p className="mt-1 text-kecil text-tinta-lembut">Jangan ajukan banding untuk kasus ini.</p>
            </div>
            {(k || kasus.penilaianSeller) && (
              <div className="border-t border-garis pt-3">
                <Button
                  variant="ghost"
                  className="w-full"
                  disabled={sedang}
                  onClick={() => {
                    kunci.current = kunciBaru();
                    kirim("batal");
                  }}
                >
                  {sedang ? "Menyimpan…" : "Batalkan keputusan"}
                </Button>
                <p className="mt-1 text-kecil text-tinta-lembut">Kembali ke awal. Keputusan lama tetap tercatat di riwayat.</p>
              </div>
            )}
          </div>
        )}

        <div role="status" aria-live="polite" className={cn("mt-3 min-h-5 text-kecil font-bold", pesan?.galat && "text-lemah")}>
          {sedang ? "Menyimpan keputusan…" : pesan?.teks}
          {!sedang && pesan?.berkas && (
            <>
              {" "}
              <Link href={hrefBerkas(kasus)} className="underline">Buka berkas banding</Link>
            </>
          )}
        </div>
        <p className="mt-1 text-kecil text-tinta-lembut">
          Keputusan akhir ada di tangan Anda. Tidak ada yang dikirim ke Shopee. <Link href={`/riwayat?kasus=${kasus.id}`} className="underline">Riwayat kasus ini</Link>
        </p>
      </section>
    </div>
  );
}
