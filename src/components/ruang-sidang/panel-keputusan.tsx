"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LabelKekuatan, SkalaKekuatan } from "@/components/situs/status";
import {
  batalkanKeputusan,
  catatKeputusan,
  statusDariKeputusan,
  useSimulasi,
} from "@/lib/simulasi-store";
import type { Kasus, Kekuatan } from "@/lib/types";
import { DAFTAR_KEKUATAN } from "@/lib/types";
import { formatWaktu } from "@/lib/waktu";

const PESAN: Record<string, string> = {
  Setujui: "Disetujui. Tercatat di riwayat simulasi.",
  Ubah: "Perubahan disimpan. Tercatat di riwayat simulasi.",
  Tolak: "Ditolak. Tercatat di riwayat simulasi.",
  Batal: "Keputusan dibatalkan. Tercatat di riwayat simulasi.",
};

export function PanelKeputusan({ kasus }: { kasus: Kasus }) {
  const { keputusan } = useSimulasi();
  const k = keputusan[kasus.id];
  const [modeUbah, setModeUbah] = useState(false);
  const [kekuatanBaru, setKekuatanBaru] = useState<Kekuatan>(kasus.kekuatan);
  const [catatan, setCatatan] = useState("");
  const [pesan, setPesan] = useState("");
  const idCatatan = useId();

  function putuskan(aksi: "Setujui" | "Tolak") {
    catatKeputusan({ idKasus: kasus.id, aksi });
    setPesan(PESAN[aksi]);
  }

  function simpanUbah(e: React.FormEvent) {
    e.preventDefault();
    catatKeputusan({
      idKasus: kasus.id,
      aksi: "Ubah",
      kekuatanSeller: kekuatanBaru,
      catatan: catatan.trim() || undefined,
    });
    setModeUbah(false);
    setPesan(PESAN.Ubah);
  }

  return (
    <div className="space-y-[var(--spacing-blok)]">
      <section aria-labelledby="judul-kekuatan">
        <h3 id="judul-kekuatan" className="text-sedang">Kekuatan kasus</h3>
        <p className="text-kecil text-tinta-lembut">Penilaian agen (simulasi)</p>
        <div className="mt-3">
          <SkalaKekuatan kekuatan={kasus.kekuatan} />
        </div>
      </section>

      <section aria-labelledby="judul-alasan">
        <h3 id="judul-alasan" className="text-sedang">Alasan</h3>
        <p className="mt-1">{kasus.alasan}</p>
      </section>

      <section aria-labelledby="judul-kurang">
        <h3 id="judul-kurang" className="text-sedang">Bukti yang kurang</h3>
        {kasus.buktiKurang.length === 0 ? (
          <p className="mt-1 text-tinta-lembut">Tidak ada. Semua syarat sudah terpenuhi.</p>
        ) : (
          <ul className="mt-1 list-disc space-y-1 pl-5">
            {kasus.buktiKurang.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="judul-putusan" className="border-t-4 border-tinta pt-4">
        <h3 id="judul-putusan" className="text-sedang">Keputusan Anda</h3>

        {k ? (
          <div className="mt-2 space-y-2">
            <p className="text-isi font-bold">{statusDariKeputusan(k)}</p>
            <p className="angka text-kecil text-tinta-lembut">{formatWaktu(k.waktu)}</p>
            {k.kekuatanSeller && (
              <p className="flex flex-wrap items-center gap-2 text-kecil">
                Penilaian Anda: <LabelKekuatan kekuatan={k.kekuatanSeller} />
              </p>
            )}
            {k.catatan && <p className="text-kecil">Catatan: {k.catatan}</p>}
            <Button
              variant="outline"
              className="w-full"
              onClick={() => {
                batalkanKeputusan(kasus.id);
                setPesan(PESAN.Batal);
              }}
            >
              Batalkan keputusan
            </Button>
          </div>
        ) : modeUbah ? (
          <form onSubmit={simpanUbah} className="mt-2 space-y-3">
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
                onChange={(e) => setCatatan(e.target.value)}
                className="mt-1"
                placeholder="Misalnya: akan foto ulang kemasan"
              />
            </div>
            <div className="flex gap-2">
              <Button type="submit" className="flex-1">Simpan perubahan</Button>
              <Button type="button" variant="ghost" onClick={() => setModeUbah(false)}>
                Batal
              </Button>
            </div>
          </form>
        ) : (
          <div className="mt-2 space-y-3">
            {kasus.kekuatan === "Lemah" && (
              <p className="border-l-4 border-lemah bg-lemah-muda px-3 py-2 text-kecil">
                Agen menilai kasus ini lemah. Anda tetap boleh mengajukan banding.
              </p>
            )}
            <div>
              <Button className="w-full" onClick={() => putuskan("Setujui")}>
                Setujui
              </Button>
              <p className="mt-1 text-kecil text-tinta-lembut">Ajukan banding dengan bukti ini.</p>
            </div>
            <div>
              <Button variant="outline" className="w-full" onClick={() => setModeUbah(true)}>
                Ubah
              </Button>
              <p className="mt-1 text-kecil text-tinta-lembut">Ganti penilaian atau tambah catatan.</p>
            </div>
            <div>
              <Button variant="tolak" className="w-full" onClick={() => putuskan("Tolak")}>
                Tolak
              </Button>
              <p className="mt-1 text-kecil text-tinta-lembut">Jangan ajukan banding untuk kasus ini.</p>
            </div>
          </div>
        )}

        <p role="status" aria-live="polite" className="mt-3 min-h-5 text-kecil font-bold">
          {pesan}
        </p>
        <p className="mt-1 text-kecil text-tinta-lembut">
          Keputusan akhir ada di tangan Anda. Ini simulasi: tidak ada yang dikirim ke Shopee.
        </p>
      </section>
    </div>
  );
}
