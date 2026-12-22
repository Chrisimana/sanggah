"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LabelKekuatan, SkalaKekuatan } from "@/components/situs/status";
import { namaSyaratDariKode } from "@/data/aturan-shopee";
import { CATATAN_SARAN, SARAN_AKHIR } from "@/lib/agen/syarat";
import { PESAN_UJI_ARGUMEN_BELUM_SELESAI } from "@/lib/pesan-ai";
import { putuskan } from "@/lib/server/aksi-kasus";
import type { Kasus, Kekuatan } from "@/lib/types";
import { DAFTAR_KEKUATAN } from "@/lib/types";
import { formatWaktu } from "@/lib/waktu";

const PESAN_SUKSES = {
  setujui: "Disetujui. Tercatat di riwayat.",
  ubah: "Perubahan disimpan. Tercatat di riwayat.",
  tolak: "Ditolak. Tercatat di riwayat.",
  batal: "Keputusan dibatalkan. Tercatat di riwayat.",
} as const;

const LABEL_STATUS = { Setujui: "Disetujui seller", Ubah: "Diubah seller", Tolak: "Ditolak seller" } as const;

export function PanelKeputusan({ kasus }: { kasus: Kasus }) {
  const router = useRouter();
  const p = kasus.pemeriksaan;
  const k = kasus.keputusan;
  const [modeUbah, setModeUbah] = useState(false);
  const [kekuatanBaru, setKekuatanBaru] = useState<Kekuatan>(p?.kekuatan ?? "Perlu bukti");
  const [catatan, setCatatan] = useState("");
  const [pesan, setPesan] = useState<{ teks: string; galat: boolean } | null>(null);
  const [sedang, mulai] = useTransition();
  const [konfirmasi, setKonfirmasi] = useState(false);
  const idCatatan = useId();
  const idKonfirmasi = useId();
  const refKonfirmasi = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (konfirmasi) refKonfirmasi.current?.focus();
  }, [konfirmasi]);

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
          <div className="mt-3 grid gap-2" aria-hidden>
            {["Setujui", "Ubah", "Tolak"].map((t) => (
              <Button key={t} variant="outline" className="w-full" disabled tabIndex={-1}>
                {t}
              </Button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  const pemeriksaanId = p.id;
  // E2: tampilkan nama syarat. Hasil lama bisa masih berisi kode syarat.
  const buktiKurang = p.buktiKurang.map((b) => namaSyaratDariKode(kasus.kategori, b));
  const ai = p.sumber === "ai";
  const argumenBerjalan = ai && p.statusArgumen === "berjalan";
  const argumenBelumSelesai = ai && (p.statusArgumen === "gagal" || p.statusArgumen === "belum");
  const kuat = p.kekuatan === "Kuat";
  function kirim(aksi: "setujui" | "ubah" | "tolak" | "batal", tambahan?: { kekuatanSeller?: Kekuatan; catatan?: string }) {
    setPesan(null);
    mulai(async () => {
      const r = await putuskan({ kasus: kasus.id, pemeriksaanId, aksi, ...tambahan });
      if (!r.ok) {
        setPesan({ teks: r.pesan, galat: true });
        return;
      }
      setModeUbah(false);
      setCatatan("");
      setPesan({ teks: PESAN_SUKSES[aksi], galat: false });
      router.refresh();
    });
  }

  return (
    <div className="space-y-[var(--spacing-blok)]">
      <section aria-labelledby="judul-kekuatan">
        <h3 id="judul-kekuatan" className="text-sedang">Kekuatan kasus</h3>
        <p className="text-kecil text-tinta-lembut">
          Penilaian agen{p.sumber === "simulasi" ? " (simulasi)" : " (AI). Kekuatan dihitung sistem dari arah temuan dan syarat bukti."}
        </p>
        <div className="mt-3">
          <SkalaKekuatan kekuatan={p.kekuatan} />
        </div>
        {ai && p.kekuatanKoordinator && p.kekuatanKoordinator !== p.kekuatan && (
          <p className="mt-2 text-kecil text-tinta-lembut">
            Diturunkan dari {p.kekuatanKoordinator} setelah Penguji menguji argumen. Hasil Penguji tidak pernah menaikkan kekuatan.
          </p>
        )}
      </section>

      <section aria-labelledby="judul-saran" className="border-l-4 border-tinta pl-4">
        <h3 id="judul-saran" className="text-sedang">Saran</h3>
        <p className="cap mt-1 text-besar">{SARAN_AKHIR[p.kekuatan]}</p>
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

        {k ? (
          <div className="mt-2 space-y-2">
            <p className="text-isi font-bold">{LABEL_STATUS[k.aksi]}</p>
            <p className="angka text-kecil text-tinta-lembut">{formatWaktu(k.waktu)} WIB</p>
            {k.kekuatanSeller && (
              <p className="flex flex-wrap items-center gap-2 text-kecil">
                Penilaian Anda: <LabelKekuatan kekuatan={k.kekuatanSeller} />
              </p>
            )}
            {k.catatan && <p className="text-kecil">Catatan: {k.catatan}</p>}
            <Button variant="outline" className="w-full" disabled={sedang} onClick={() => kirim("batal")}>
              {sedang ? "Menyimpan…" : "Batalkan keputusan"}
            </Button>
          </div>
        ) : modeUbah ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              kirim("ubah", { kekuatanSeller: kekuatanBaru, catatan: catatan.trim() || undefined });
            }}
            className="mt-2 space-y-3"
          >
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
            <div className="flex gap-2">
              <Button type="submit" className="flex-1" disabled={sedang}>
                {sedang ? "Menyimpan…" : "Simpan perubahan"}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setModeUbah(false)} disabled={sedang}>
                Batal
              </Button>
            </div>
          </form>
        ) : argumenBerjalan ? (
          <div className="mt-2 space-y-2">
            <p className="text-kecil">Tunggu Pembela dan Penguji selesai. Tombol aktif lagi setelah itu.</p>
            <div className="grid gap-2" aria-hidden>
              {["Setujui", "Ubah", "Tolak"].map((t) => (
                <Button key={t} variant="outline" className="w-full" disabled tabIndex={-1}>
                  {t}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <div className="mt-2 space-y-3">
            {argumenBelumSelesai && (
              <p className="border-l-4 border-perlu bg-perlu-muda px-3 py-2 text-kecil font-bold">
                {PESAN_UJI_ARGUMEN_BELUM_SELESAI}. Anda tetap boleh memutuskan.
              </p>
            )}
            {p.kekuatan === "Lemah" && (
              <p className="border-l-4 border-lemah bg-lemah-muda px-3 py-2 text-kecil">
                Agen menilai kasus ini lemah. Anda tetap boleh mengajukan banding.
              </p>
            )}
            <div>
              {/* E5: bila kekuatan bukan Kuat, Setujui bukan tombol utama dan meminta konfirmasi. */}
              <Button
                className="w-full"
                variant={kuat ? "default" : "outline"}
                disabled={sedang || konfirmasi}
                onClick={() => (kuat ? kirim("setujui") : setKonfirmasi(true))}
                aria-expanded={kuat ? undefined : konfirmasi}
                aria-controls={kuat ? undefined : idKonfirmasi}
              >
                Setujui
              </Button>
              <p className="mt-1 text-kecil text-tinta-lembut">Ajukan banding dengan bukti ini.</p>
              {!kuat && konfirmasi && (
                <div
                  id={idKonfirmasi}
                  role="alertdialog"
                  aria-labelledby={`${idKonfirmasi}-judul`}
                  aria-describedby={`${idKonfirmasi}-isi`}
                  className="mt-2 border-2 border-tinta bg-kertas p-3"
                >
                  <p id={`${idKonfirmasi}-judul`} className="font-bold">
                    Tetap setujui banding?
                  </p>
                  <div id={`${idKonfirmasi}-isi`} className="mt-1 text-kecil">
                    <p>
                      Kekuatan kasus: <strong>{p.kekuatan}</strong>. Saran sistem: {SARAN_AKHIR[p.kekuatan]}.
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
                    {argumenBelumSelesai && <p className="mt-1 font-bold">{PESAN_UJI_ARGUMEN_BELUM_SELESAI}.</p>}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      ref={refKonfirmasi}
                      disabled={sedang}
                      onClick={() => {
                        setKonfirmasi(false);
                        kirim("setujui");
                      }}
                    >
                      Tetap setujui
                    </Button>
                    <Button variant="ghost" disabled={sedang} onClick={() => setKonfirmasi(false)}>
                      Kembali
                    </Button>
                  </div>
                </div>
              )}
            </div>
            <div>
              <Button variant="outline" className="w-full" disabled={sedang} onClick={() => setModeUbah(true)}>
                Ubah
              </Button>
              <p className="mt-1 text-kecil text-tinta-lembut">Ganti penilaian atau tambah catatan.</p>
            </div>
            <div>
              <Button variant="tolak" className="w-full" disabled={sedang} onClick={() => kirim("tolak")}>
                Tolak
              </Button>
              <p className="mt-1 text-kecil text-tinta-lembut">Jangan ajukan banding untuk kasus ini.</p>
            </div>
          </div>
        )}

        <p
          role="status"
          aria-live="polite"
          className={`mt-3 min-h-5 text-kecil font-bold ${pesan?.galat ? "text-lemah" : ""}`}
        >
          {sedang ? "Menyimpan keputusan…" : pesan?.teks}
        </p>
        <p className="mt-1 text-kecil text-tinta-lembut">
          Keputusan akhir ada di tangan Anda. Tidak ada yang dikirim ke Shopee.
        </p>
      </section>
    </div>
  );
}
