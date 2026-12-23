"use client";

import {
  ATURAN_SHOPEE,
  CATATAN_FOTO_PACKING,
  CATATAN_PERLU_DICEK_ULANG,
  SUMBER_ATURAN,
  namaSyarat,
  namaSyaratDariKode,
} from "@/data/aturan-shopee";
import { LabelSyarat } from "@/components/situs/status";
import { LABEL_STATUS_UJI, PENJELASAN_STATUS_UJI, TEKS_TANPA_ARGUMEN } from "@/lib/pesan-ai";
import type { Argumen, Kasus, KategoriRetur, Pemeriksaan } from "@/lib/types";
import { catatanPembelaTampil } from "@/lib/catatan-pembela";
import { cn } from "@/lib/utils";
import { DaftarChip } from "./chip-bukti";
import { useSorot } from "./konteks-sorot";
import {
  ArgumenBelumTersedia,
  DaftarLangkah,
  HasilFotoAi,
  KeteranganAi,
  KontrolPeriksa,
  PesanGagal,
  PesanGagalArgumen,
  ProgresPemeriksaan,
} from "./pemeriksaan-ai";

export function idArgumen(a: Argumen) {
  return `argumen-${a.pihak.toLowerCase()}-${a.id}`;
}

function BlokArgumen({ a, kategori }: { a: Argumen; kategori: KategoriRetur }) {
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
      {!pembela && a.statusUji && (
        <p className="mt-1 text-kecil">
          <span
            className={cn(
              "cap border px-1.5 font-bold",
              a.statusUji === "bertahan" && "border-kuat text-kuat",
              a.statusUji === "lemah" && "border-perlu text-perlu",
              a.statusUji === "gugur" && "border-lemah text-lemah",
            )}
          >
            {LABEL_STATUS_UJI[a.statusUji]}
          </span>{" "}
          <span className="text-tinta-lembut">{PENJELASAN_STATUS_UJI[a.statusUji]}</span>
        </p>
      )}
      {!pembela && a.celah ? (
        <dl className="mt-2 max-w-[var(--container-baca)] space-y-2">
          <div>
            <dt className="text-kecil font-bold">Celah</dt>
            <dd className="mt-0.5">{a.celah}</dd>
          </div>
          <div>
            <dt className="text-kecil font-bold">Penilaian</dt>
            <dd className="mt-0.5">{a.isi}</dd>
          </div>
        </dl>
      ) : (
        <p className="mt-1 max-w-[var(--container-baca)]">{a.isi}</p>
      )}
      {!pembela && a.keteranganSistem && (
        <p className="mt-1 max-w-[var(--container-baca)] text-kecil text-tinta-lembut">{a.keteranganSistem}</p>
      )}
      {a.bukti.length > 0 && (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-kecil text-tinta-lembut">
          Bukti: <DaftarChip ids={a.bukti} />
        </p>
      )}
      {!!a.syaratKurang?.length && (
        <p className="mt-1 text-kecil text-tinta-lembut">
          Syarat yang belum terpenuhi: {a.syaratKurang.map((id) => namaSyaratDariKode(kategori, id)).join(", ")}
        </p>
      )}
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

/** Daftar syarat yang akan dicek, tanpa hasil karangan. */
function SyaratAkanDicek({ kasus }: { kasus: Kasus }) {
  const aturan = ATURAN_SHOPEE[kasus.kategori];
  return (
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
  );
}

/** Kasus pengunjung yang belum punya hasil selesai: tombol periksa, progres, atau pesan gagal. */
function BelumAdaHasil({ kasus }: { kasus: Kasus }) {
  const p = kasus.pemeriksaan;
  if (p && (p.status === "Menunggu" || p.status === "Berjalan")) {
    return (
      <div className="space-y-[var(--spacing-blok)]">
        <ProgresPemeriksaan key={p.id} kasus={kasus} awal={p} />
        <SyaratAkanDicek kasus={kasus} />
      </div>
    );
  }
  return (
    <div className="space-y-[var(--spacing-blok)]">
      {p?.status === "Gagal" && <PesanGagal p={p} />}
      {p?.status === "Gagal" && p.rencana.length > 0 && (
        <section aria-labelledby="judul-langkah-gagal">
          <h3 id="judul-langkah-gagal" className="text-sedang">Langkah terakhir</h3>
          <DaftarLangkah langkah={p.rencana} selesai />
        </section>
      )}
      <KontrolPeriksa kasus={kasus} ulang={p?.status === "Gagal"} />
      <SyaratAkanDicek kasus={kasus} />
      <ArgumenBelumTersedia />
    </div>
  );
}

/** Argumen dan bantahan (simulasi atau AI). Untuk AI juga menampilkan catatan Pembela dan risiko dari Penguji. */
function BagianArgumen({ kasus, p }: { kasus: Kasus; p: Pemeriksaan }) {
  const ai = p.sumber === "ai";
  const idArg = [...new Set(p.argumen.map((a) => a.id))];
  const jumlahPembela = p.argumen.filter((a) => a.pihak === "Pembela").length;
  // Catatan yang memakai istilah penilaian kekuatan diganti kalimat netral; argumennya tidak disentuh.
  const catatan = p.catatanPembela !== null ? catatanPembelaTampil(p.catatanPembela, jumlahPembela) : null;
  if (ai && p.statusArgumen !== "selesai" && p.argumen.length === 0 && p.catatanPembela === null) return <ArgumenBelumTersedia />;
  return (
    <section aria-labelledby="judul-argumen">
      <h3 id="judul-argumen" className="text-sedang">Argumen dan bantahan</h3>
      <p className="mt-1 max-w-[var(--container-baca)] text-kecil text-tinta-lembut">
        Pembela menyusun alasan banding dari bukti. Penguji mencari celahnya. Setiap klaim menunjuk nomor bukti atau syarat
        yang belum terpenuhi.{ai ? " Klaim seller dibaca sebagai pernyataan, bukan bukti." : ""}
      </p>
      {ai && catatan && jumlahPembela === 0 && (
        <p className="mt-3 border-l-4 border-tinta py-2 pl-4">
          <strong>Pembela: {TEKS_TANPA_ARGUMEN}.</strong> {catatan.teks}
        </p>
      )}
      {ai && catatan && jumlahPembela > 0 && (
        <p className="mt-2 text-kecil text-tinta-lembut">Catatan Pembela: {catatan.teks}</p>
      )}
      <div className="mt-3 space-y-4">
        {idArg.map((id) => (
          <div key={id} className="space-y-1">
            {p.argumen
              .filter((a) => a.id === id)
              .sort((a, b) => Number(a.pihak === "Penguji") - Number(b.pihak === "Penguji"))
              .map((a) => (
                <BlokArgumen key={idArgumen(a)} a={a} kategori={kasus.kategori} />
              ))}
          </div>
        ))}
      </div>
      {ai && p.risikoPenguji && (
        <div className="mt-3 border-l-4 border-dashed border-tinta-lembut py-2 pl-4">
          <p className="font-bold">Risiko menurut Penguji</p>
          <p className="mt-1 max-w-[var(--container-baca)]">{p.risikoPenguji}</p>
        </div>
      )}
    </section>
  );
}

export function PanelPemeriksaan({ kasus }: { kasus: Kasus }) {
  const { terpilih } = useSorot();
  const p = kasus.pemeriksaan;
  if (!kasus.contoh && (!p || p.status !== "Selesai")) return <BelumAdaHasil kasus={kasus} />;
  if (!p || p.status !== "Selesai") {
    return (
      <div className="space-y-[var(--spacing-blok)]">
        <p className="text-kecil text-tinta-lembut">Kasus contoh memakai ilustrasi, jadi tidak bisa diperiksa AI.</p>
        <SyaratAkanDicek kasus={kasus} />
      </div>
    );
  }
  const ai = p.sumber === "ai";
  const aturan = ATURAN_SHOPEE[kasus.kategori];
  const adaPendukung = kasus.bukti.some((b) => b.peran === "pendukung");
  const argumenBerjalan = ai && p.statusArgumen === "berjalan";
  const baru = kasus.pemeriksaanBaru;
  const baruBerjalan = !!baru && baru.status !== "Gagal";

  return (
    <div className="space-y-[var(--spacing-blok)]">
      {baru && baruBerjalan && (
        <div className="space-y-2">
          <ProgresPemeriksaan key={baru.id} kasus={kasus} awal={baru} />
          <p className="text-kecil text-tinta-lembut">
            Hasil sebelumnya di bawah tetap berlaku sampai pemeriksaan ini selesai. Cetak berkas banding dinonaktifkan sementara.
          </p>
        </div>
      )}
      {baru && !baruBerjalan && (
        <div className="space-y-2">
          <PesanGagal p={baru} />
          <p className="text-kecil font-bold">
            Hasil pemeriksaan sebelumnya di bawah tetap berlaku, termasuk keputusan Anda atasnya.
          </p>
        </div>
      )}
      {p.sumber === "simulasi" ? (
        <p className="text-kecil text-tinta-lembut">
          Hasil pemeriksaan ini simulasi contoh, bukan keluaran AI. Kasus contoh memakai ilustrasi, jadi tidak bisa diperiksa AI.
        </p>
      ) : (
        <KeteranganAi p={p} />
      )}
      {argumenBerjalan && !kasus.contoh && <ProgresPemeriksaan key={`${p.id}-argumen`} kasus={kasus} awal={p} />}
      {ai && !kasus.contoh && (p.statusArgumen === "gagal" || p.statusArgumen === "belum") && <PesanGagalArgumen kasus={kasus} p={p} />}
      {!argumenBerjalan && (
        <section aria-labelledby="judul-rencana">
          <h3 id="judul-rencana" className="text-sedang">Rencana agen</h3>
          <DaftarLangkah langkah={p.rencana} selesai />
        </section>
      )}

      {ai && <HasilFotoAi p={p} bukti={kasus.bukti} />}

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
            const merujuk = terpilih !== null && s.status !== "Kurang" && s.bukti.includes(terpilih);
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
                  {/* Syarat Kurang tidak menampilkan nomor bukti, agar tidak terlihat seolah foto itu memenuhinya. */}
                  {s.status !== "Kurang" && <DaftarChip ids={s.bukti} />}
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

      <BagianArgumen kasus={kasus} p={p} />

      {ai && !kasus.contoh && !argumenBerjalan && !baruBerjalan && <KontrolPeriksa kasus={kasus} ulang />}
    </div>
  );
}
