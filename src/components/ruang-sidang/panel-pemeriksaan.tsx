"use client";

import {
  ATURAN_SHOPEE,
  CATATAN_FOTO_PACKING,
  CATATAN_PERLU_DICEK_ULANG,
  SUMBER_ATURAN,
  namaSyarat,
} from "@/data/aturan-shopee";
import { LabelSyarat } from "@/components/situs/status";
import type { Argumen, Kasus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { DaftarChip } from "./chip-bukti";
import { useSorot } from "./konteks-sorot";

export function idArgumen(a: Argumen) {
  return `argumen-${a.pihak.toLowerCase()}-${a.id}`;
}

function BlokArgumen({ a }: { a: Argumen }) {
  const { terpilih } = useSorot();
  const merujuk = terpilih !== null && a.bukti.includes(terpilih);
  const pembela = a.pihak === "Pembela";
  return (
    <article
      id={idArgumen(a)}
      className={cn(
        "scroll-mt-4 py-3 pr-2 pl-4",
        pembela ? "border-l-4 border-tinta" : "ml-5 border-l-4 border-dashed border-tinta-lembut",
        merujuk && "bg-penanda-muda",
      )}
    >
      <h4 className="cap text-isi">
        {pembela ? `Pembela ${a.id}` : `Penguji membantah ${a.id}`}
        {merujuk && <span className="ml-2 font-sans text-kecil font-normal">merujuk {terpilih}</span>}
      </h4>
      <p className="mt-1 max-w-[var(--container-baca)]">{a.isi}</p>
      <p className="mt-2 flex flex-wrap items-center gap-2 text-kecil text-tinta-lembut">
        Bukti: <DaftarChip ids={a.bukti} />
      </p>
    </article>
  );
}

function SumberAturan() {
  return (
    <>
      Sumber:{" "}
      <a href={SUMBER_ATURAN.url} target="_blank" rel="noreferrer" className="underline">
        seller.shopee.co.id/edu/article/24725
      </a>
      , per {SUMBER_ATURAN.tanggalTeks}.
    </>
  );
}

/** Kasus tanpa hasil pemeriksaan: tampilkan syarat yang akan dicek, tanpa hasil karangan. */
function BelumDiperiksa({ kasus }: { kasus: Kasus }) {
  const aturan = ATURAN_SHOPEE[kasus.kategori];
  const p = kasus.pemeriksaan;
  const judul =
    p?.status === "Berjalan" ? "Pemeriksaan berjalan" : p?.status === "Gagal" ? "Pemeriksaan gagal" : "Menunggu pemeriksaan";
  return (
    <div className="space-y-[var(--spacing-blok)]">
      <section aria-labelledby="judul-menunggu" className="border-l-4 border-tinta pl-4">
        <h3 id="judul-menunggu" className="text-sedang">{judul}</h3>
        <p className="mt-1 max-w-[var(--container-baca)]">
          {p?.status === "Gagal"
            ? "Pemeriksaan terakhir gagal. Belum ada hasil yang bisa dipakai."
            : "Agen belum memeriksa kasus ini. Di tahap ini pemeriksaan agen belum tersedia, jadi tidak ada hasil yang ditampilkan."}
        </p>
      </section>
      <section aria-labelledby="judul-syarat-tunggu">
        <h3 id="judul-syarat-tunggu" className="text-sedang">Syarat bukti yang akan dicek</h3>
        <p className="mt-1 font-bold">{aturan.judul}</p>
        {aturan.perluDicekUlang && (
          <p className="mt-2 border-l-4 border-perlu bg-perlu-muda px-3 py-2 text-kecil">
            <strong>Perlu dicek ulang.</strong> {CATATAN_PERLU_DICEK_ULANG}
          </p>
        )}
        <ul className="mt-3 border-y border-garis">
          {aturan.syarat.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-garis px-1 py-2.5 first:border-t-0">
              <span className="font-bold">{s.nama}</span>
              <span className="text-kecil text-tinta-lembut">Belum diperiksa</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-kecil text-tinta-lembut">
          {CATATAN_FOTO_PACKING} <SumberAturan />
        </p>
      </section>
    </div>
  );
}

export function PanelPemeriksaan({ kasus }: { kasus: Kasus }) {
  const { terpilih } = useSorot();
  const p = kasus.pemeriksaan;
  if (!p || p.status !== "Selesai") return <BelumDiperiksa kasus={kasus} />;
  const aturan = ATURAN_SHOPEE[kasus.kategori];
  const adaPendukung = kasus.bukti.some((b) => b.peran === "pendukung");
  const idArg = [...new Set(p.argumen.map((a) => a.id))];

  return (
    <div className="space-y-[var(--spacing-blok)]">
      {p.sumber === "simulasi" && (
        <p className="text-kecil text-tinta-lembut">
          Hasil pemeriksaan ini simulasi contoh, bukan keluaran AI.
        </p>
      )}
      <section aria-labelledby="judul-rencana">
        <h3 id="judul-rencana" className="text-sedang">Rencana agen</h3>
        <ol className="mt-2">
          {p.rencana.map((l) => (
            <li key={l.urutan} className="grid grid-cols-[1.75rem_1fr] gap-x-2 border-t border-garis py-2 first:border-t-0">
              <span className="cap angka text-sedang leading-6 text-tinta-lembut">{l.urutan}</span>
              <div>
                <p className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="font-bold">{l.judul}</span>
                  <span className={cn("text-kecil", l.status === "Selesai" ? "text-tinta-lembut" : "font-bold text-tinta")}>
                    {l.status}
                  </span>
                </p>
                {l.hasil && <p className="text-kecil text-tinta-lembut">{l.hasil}</p>}
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="judul-syarat">
        <h3 id="judul-syarat" className="text-sedang">Syarat bukti Shopee</h3>
        <p className="mt-1 font-bold">{aturan.judul}</p>
        {aturan.perluDicekUlang && (
          <p className="mt-2 border-l-4 border-perlu bg-perlu-muda px-3 py-2 text-kecil">
            <strong>Perlu dicek ulang.</strong> {CATATAN_PERLU_DICEK_ULANG}
          </p>
        )}
        <ul className="mt-3 border-y border-garis">
          {p.syarat.map((s) => {
            const merujuk = terpilih !== null && s.bukti.includes(terpilih);
            return (
              <li
                key={s.idSyarat}
                id={`syarat-${s.idSyarat}`}
                className={cn(
                  "grid scroll-mt-4 gap-x-3 gap-y-1 border-t border-garis px-1 py-2.5 first:border-t-0 sm:grid-cols-[1fr_auto]",
                  merujuk && "bg-penanda-muda",
                )}
              >
                <div>
                  <p className="font-bold">{namaSyarat(kasus.kategori, s.idSyarat)}</p>
                  <p className="text-kecil text-tinta-lembut">{s.catatan}</p>
                </div>
                <div className="flex items-center gap-2 sm:justify-end">
                  <DaftarChip ids={s.bukti} />
                  <LabelSyarat status={s.status} />
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-kecil text-tinta-lembut">
          {adaPendukung && <>{CATATAN_FOTO_PACKING} </>}
          <SumberAturan />
        </p>
      </section>

      <section aria-labelledby="judul-argumen">
        <h3 id="judul-argumen" className="text-sedang">Argumen dan bantahan</h3>
        <p className="mt-1 max-w-[var(--container-baca)] text-kecil text-tinta-lembut">
          Pembela menyusun alasan banding. Penguji mencari celahnya. Setiap klaim menunjuk nomor bukti.
        </p>
        <div className="mt-3 space-y-4">
          {idArg.map((id) => (
            <div key={id} className="space-y-1">
              {p.argumen
                .filter((a) => a.id === id)
                .sort((a, b) => Number(a.pihak === "Penguji") - Number(b.pihak === "Penguji"))
                .map((a) => (
                  <BlokArgumen key={idArgumen(a)} a={a} />
                ))}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
