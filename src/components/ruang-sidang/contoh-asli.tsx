"use client";

import Link from "next/link";
import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  LABEL_HASIL_AI_ASLI,
  TEKS_BEDA_SIMULASI,
  TEKS_PERNYATAAN_SALINAN,
  TEKS_SALINAN_BISA_BERBEDA,
  TEKS_SUMBER_ASLI,
} from "@/lib/label-kasus";
import type { Kasus } from "@/lib/types";
import { formatWaktu } from "@/lib/waktu";

/**
 * Keterangan kasus contoh asli: tanggal dan model hasil AI, asal foto dan data, catatan tim (terpisah dari jawaban AI),
 * lalu "Coba periksa sendiri dengan foto ini".
 */
export function InfoContohAsli({ kasus }: { kasus: Kasus }) {
  const info = kasus.infoAsli;
  return (
    <section aria-labelledby="judul-contoh-asli" className="lembar mt-4 p-[var(--spacing-panel)]" data-info-contoh-asli>
      <div className="grid gap-x-8 gap-y-4 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,26rem)]">
        <div className="max-w-[var(--container-baca)]">
          <h2 id="judul-contoh-asli" className="text-sedang">{LABEL_HASIL_AI_ASLI}</h2>
          <p className="mt-1 text-kecil">{TEKS_SUMBER_ASLI}</p>
          <p className="mt-1 text-kecil text-tinta-lembut">{TEKS_BEDA_SIMULASI}</p>
          {info && (
            <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-kecil">
              <dt className="text-tinta-lembut">Diperiksa</dt>
              <dd className="angka" data-tanggal-asli>{formatWaktu(info.tanggal)} WIB</dd>
              {info.modelFoto && (
                <>
                  <dt className="text-tinta-lembut">Model foto</dt>
                  <dd data-model-foto-asli>
                    {info.modelFoto}
                    {info.modelFotoCadangan ? " (model cadangan)" : ""}
                  </dd>
                </>
              )}
              {info.modelAgen && (
                <>
                  <dt className="text-tinta-lembut">Model agen</dt>
                  <dd>{info.modelAgen}</dd>
                </>
              )}
            </dl>
          )}
          {info?.catatanTim && (
            <p className="mt-3 border-l-4 border-garis pl-3 text-kecil" data-catatan-tim>
              <span className="font-bold">Catatan tim Sanggah: </span>
              {info.catatanTim}
            </p>
          )}
        </div>
        <CobaPeriksaSendiri kasus={kasus} />
      </div>
    </section>
  );
}

function CobaPeriksaSendiri({ kasus }: { kasus: Kasus }) {
  const id = useId();
  const router = useRouter();
  const [setuju, setSetuju] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);
  // Klik ganda: kiriman kedua diabaikan di browser; server juga hanya membuat satu salinan per sesi.
  const terkirim = useRef(false);

  async function salin() {
    if (terkirim.current) return;
    terkirim.current = true;
    setSibuk(true);
    setGalat(null);
    try {
      const r = await fetch(`/api/kasus/${encodeURIComponent(kasus.id)}/salin`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ pernyataanData: setuju ? "ya" : "" }),
      });
      const data = (await r.json().catch(() => null)) as { ok?: boolean; id?: string; pesan?: string } | null;
      if (!r.ok || !data?.ok || !data.id) throw new Error(data?.pesan ?? "Kasus gagal disalin. Coba lagi.");
      router.push(`/kasus/${data.id}`);
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Kasus gagal disalin. Coba lagi.");
      terkirim.current = false;
      setSibuk(false);
    }
  }

  return (
    <div className="border-t border-garis pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6" data-coba-periksa-sendiri>
      <h3 className="text-sedang">Coba periksa sendiri</h3>
      <p className="mt-1 text-kecil text-tinta-lembut">
        Buat kasus Anda sendiri dengan foto dan data yang sama, lalu jalankan pemeriksaan AI. Memakai 1 dari 5 kasus baru
        dan dihitung ke batas {kasus.batasPeriksaHarian} pemeriksaan AI per hari. Kasus terhapus setelah 24 jam.
      </p>
      <label htmlFor={`${id}-setuju`} className="mt-3 flex items-start gap-2 text-kecil">
        <input
          id={`${id}-setuju`}
          type="checkbox"
          checked={setuju}
          onChange={(e) => setSetuju(e.target.checked)}
          className="mt-0.5 size-4 shrink-0 accent-tinta"
        />
        <span>{TEKS_PERNYATAAN_SALINAN}</span>
      </label>
      <Button type="button" className="mt-3" disabled={!setuju || sibuk} onClick={() => void salin()}>
        {sibuk ? "Menyalin foto…" : "Coba periksa sendiri dengan foto ini"}
      </Button>
      <p role="alert" className="mt-1 text-kecil font-bold text-lemah">
        {galat}
      </p>
    </div>
  );
}

/** Kasus pengunjung yang disalin dari kasus contoh asli. */
export function PemberitahuanSalinan({ kasus }: { kasus: Kasus }) {
  if (!kasus.disalinDari) return null;
  return (
    <p className="mt-3 border-l-4 border-garis bg-kertas px-3 py-2 text-kecil" data-pemberitahuan-salinan>
      Disalin dari kasus contoh{" "}
      <Link href={`/kasus/${kasus.disalinDari.id}`} className="underline">
        {kasus.disalinDari.judul}
      </Link>
      . {TEKS_SALINAN_BISA_BERBEDA}
    </p>
  );
}
