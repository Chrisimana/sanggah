"use client";

import { useId } from "react";
import { Button } from "@/components/ui/button";
import { TextareaOtomatis } from "@/components/ui/textarea";
import { MAKS_TEKS_ARGUMEN } from "@/lib/keputusan";
import { LABEL_STATUS_UJI } from "@/lib/pesan-ai";
import { ringkasCelah } from "@/lib/keputusan";
import type { Argumen } from "@/lib/types";
import { cn } from "@/lib/utils";
import { DaftarChip } from "./chip-bukti";

export interface PilihanArgumen {
  dipakai: boolean;
  teks: string;
}

/** Penyunting argumen saat menyetujui: pilih argumen dan ubah kalimatnya. Teks AI tetap tersimpan terpisah. */
export function PenyuntingArgumen({
  pembela,
  bantahan,
  pilihan,
  ubah,
  nonaktif,
}: {
  pembela: Argumen[];
  bantahan: Argumen[];
  pilihan: Record<string, PilihanArgumen>;
  ubah: (uuid: string, p: PilihanArgumen) => void;
  nonaktif: boolean;
}) {
  const id = useId();
  if (pembela.length === 0) {
    return (
      <p className="border-l-4 border-perlu bg-perlu-muda px-3 py-2 text-kecil">
        Pembela tidak menyusun argumen untuk kasus ini. Berkas banding hanya akan memuat data pesanan, foto, dan syarat bukti.
      </p>
    );
  }
  return (
    <fieldset className="space-y-3">
      <legend className="font-bold">Argumen yang dipakai</legend>
      <p className="text-kecil text-tinta-lembut">
        Centang argumen yang ingin Anda pakai dan ubah kalimatnya bila perlu. Argumen yang gugur di tangan Penguji tidak
        dicentang dari awal.
      </p>
      {pembela.map((a) => {
        const uuid = a.uuid!;
        const pil = pilihan[uuid] ?? { dipakai: false, teks: a.isi };
        const uji = bantahan.find((b) => b.id === a.id);
        const diubah = pil.teks.trim() !== a.isi.trim();
        const kosong = pil.dipakai && !pil.teks.trim();
        const idTeks = `${id}-${a.id}-teks`;
        const idKet = `${id}-${a.id}-ket`;
        return (
          <div
            key={uuid}
            className={cn("border-l-4 py-2 pl-3", pil.dipakai ? "border-tinta" : "border-dashed border-garis-tegas")}
          >
            <label className="flex items-start gap-2 font-bold">
              <input
                type="checkbox"
                checked={pil.dipakai}
                disabled={nonaktif}
                onChange={(e) => ubah(uuid, { ...pil, dipakai: e.target.checked })}
                className="mt-1 size-4 shrink-0 accent-tinta"
              />
              <span>
                Pakai argumen {a.id}
                {uji?.statusUji && " "}
                {uji?.statusUji && (
                  <span className="ml-1 font-normal text-kecil text-tinta-lembut">
                    Penguji: {LABEL_STATUS_UJI[uji.statusUji]}
                  </span>
                )}
              </span>
            </label>
            {uji && <CelahPenguji uji={uji} />}
            <label htmlFor={idTeks} className="mt-2 block text-kecil font-bold">
              Teks {a.id}
            </label>
            <TextareaOtomatis
              id={idTeks}
              value={pil.teks}
              maxLength={MAKS_TEKS_ARGUMEN}
              disabled={nonaktif || !pil.dipakai}
              aria-invalid={kosong || undefined}
              aria-describedby={idKet}
              onChange={(e) => ubah(uuid, { ...pil, teks: e.target.value })}
              className="mt-1"
            />
            <div id={idKet} className="mt-1 space-y-1 text-kecil">
              <p className="angka text-tinta-lembut">
                {pil.teks.trim().length}/{MAKS_TEKS_ARGUMEN} karakter
              </p>
              {kosong && <p className="font-bold text-lemah">Teks kosong. Isi teksnya atau hapus centangnya.</p>}
              {diubah && pil.dipakai && (
                <p className="border-l-4 border-perlu bg-perlu-muda px-2 py-1">
                  <strong>Diubah seller, belum diuji ulang oleh Penguji.</strong> Pastikan kalimatnya tetap sesuai bukti
                  {a.bukti.length ? ` ${a.bukti.join(", ")}` : ""}.
                </p>
              )}
            </div>
            {diubah && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="mt-1"
                disabled={nonaktif}
                onClick={() => ubah(uuid, { ...pil, teks: a.isi })}
              >
                Kembalikan teks AI
              </Button>
            )}
            {a.bukti.length > 0 && (
              <p className="mt-1 flex flex-wrap items-center gap-2 text-kecil text-tinta-lembut">
                Bukti: <DaftarChip ids={a.bukti} />
              </p>
            )}
          </div>
        );
      })}
    </fieldset>
  );
}

/** Celah Penguji yang diringkas di dekat argumen. Hasil lama tanpa label Celah memakai penilaiannya. */
function CelahPenguji({ uji }: { uji: Argumen }) {
  const teks = uji.celah ?? uji.isi;
  const { ringkas, terpotong } = ringkasCelah(teks);
  return (
    <div className="mt-1.5 border-l-4 border-dashed border-tinta-lembut py-1 pl-2 text-kecil">
      <p>
        <span className="font-bold">{uji.celah ? "Celah dari Penguji:" : "Bantahan Penguji:"}</span> {ringkas}
      </p>
      {terpotong && (
        <details className="mt-0.5">
          <summary className="cursor-pointer text-tinta-lembut underline">Baca celah lengkap</summary>
          <p className="mt-0.5">{teks}</p>
        </details>
      )}
    </div>
  );
}
