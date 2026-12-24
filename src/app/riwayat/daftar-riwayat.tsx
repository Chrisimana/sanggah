"use client";

import { labelKasus } from "@/lib/label-kasus";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { LabelStatusKasus } from "@/components/situs/status";
import type { CatatanRiwayat, PelakuRiwayat, RiwayatKasus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { formatWaktu } from "@/lib/waktu";

type Saring = "Semua" | PelakuRiwayat;
const PILIHAN: Saring[] = ["Semua", "AI", "Seller", "Sistem"];

/** Pelaku selalu ditulis sebagai teks; bentuk garis hanya penguat (AI putus-putus, seller tebal, sistem titik). */
const GAYA_PELAKU: Record<PelakuRiwayat, string> = {
  AI: "border-l-4 border-dashed border-tinta-lembut",
  Seller: "border-l-4 border-tinta",
  Sistem: "border-l-4 border-dotted border-garis-tegas",
};

function Entri({ c }: { c: CatatanRiwayat }) {
  return (
    <li className={cn("py-2 pr-2 pl-3", GAYA_PELAKU[c.pelaku])}>
      <p className="flex flex-wrap items-baseline gap-x-3 text-kecil">
        <span className="angka text-tinta-lembut">{formatWaktu(c.waktu)} WIB</span>
        <span className="cap border border-tinta-lembut px-1.5">
          {c.pelaku}
          {c.simulasi ? " (simulasi)" : ""}
        </span>
      </p>
      <p className="mt-0.5">{c.aksi}</p>
      {c.perubahan && (
        <dl className="mt-1 grid gap-1 text-kecil sm:grid-cols-2 sm:gap-3">
          <div>
            <dt className="font-bold">Teks AI</dt>
            <dd className="text-tinta-lembut">{c.perubahan.teksAi}</dd>
          </div>
          <div>
            <dt className="font-bold">Teks seller</dt>
            <dd>{c.perubahan.teksSeller}</dd>
          </div>
        </dl>
      )}
    </li>
  );
}

function BagianKasus({ r, saring, tingkat = 3 }: { r: RiwayatKasus; saring: Saring; tingkat?: 2 | 3 }) {
  const daftar = r.catatan.filter((c) => saring === "Semua" || c.pelaku === saring);
  const Judul = tingkat === 2 ? "h2" : "h3";
  return (
    <section aria-labelledby={`riwayat-${r.idKasus}`} className="lembar p-[var(--spacing-panel)]">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <Judul id={`riwayat-${r.idKasus}`} className="text-sedang">
          <Link href={`/kasus/${r.idKasus}`} className="underline">{r.judul}</Link>
        </Judul>
        <LabelStatusKasus status={r.status} />
      </div>
      <p className="angka text-kecil text-tinta-lembut">
        {r.nomorPesanan}. {labelKasus(r.contoh, r.jenisContoh)}.
      </p>
      {daftar.length === 0 ? (
        <p className="mt-3 text-kecil text-tinta-lembut">
          {saring === "Seller"
            ? "Belum ada tindakan Anda di kasus ini. Buka kasusnya lalu pilih Setujui, Ubah penilaian, atau Tolak."
            : saring === "AI"
              ? "Belum ada langkah AI. Periksa bukti dengan AI dari halaman kasus."
              : "Belum ada catatan untuk pilihan ini."}
        </p>
      ) : (
        <ol className="mt-3 space-y-1">
          {daftar.map((c) => (
            <Entri key={c.id} c={c} />
          ))}
        </ol>
      )}
    </section>
  );
}

export function DaftarRiwayat({ daftar, satuKasus }: { daftar: RiwayatKasus[]; satuKasus: boolean }) {
  const [saring, setSaring] = useState<Saring>("Semua");
  const milik = daftar.filter((r) => !r.contoh);
  const contoh = daftar.filter((r) => r.contoh);

  return (
    <div className="mt-6 space-y-6">
      <div role="group" aria-label="Saring pelaku" className="flex flex-wrap gap-1">
        {PILIHAN.map((p) => (
          <Button
            key={p}
            size="sm"
            variant={saring === p ? "default" : "outline"}
            aria-pressed={saring === p}
            onClick={() => setSaring(p)}
          >
            {p}
          </Button>
        ))}
      </div>

      {!satuKasus && (
        <section aria-labelledby="judul-milik" className="space-y-3">
          <h2 id="judul-milik" className="text-besar">Kasus Anda</h2>
          {milik.length === 0 ? (
            <div className="lembar p-[var(--spacing-panel)]">
              <p className="font-bold">Belum ada kasus milik Anda.</p>
              <p className="mt-1 max-w-[var(--container-baca)] text-kecil">
                Setelah Anda membuat kasus, setiap langkah agen, hasil pemeriksaan, keputusan, dan perubahan teks argumen
                tercatat di sini. Kasus pengunjung kedaluwarsa setelah 24 jam.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Link href="/kasus/baru" className={buttonVariants({ size: "sm" })}>Buat kasus baru</Link>
                <Link href="/kasus" className={buttonVariants({ variant: "outline", size: "sm" })}>Buka kasus contoh</Link>
              </div>
            </div>
          ) : (
            milik.map((r) => <BagianKasus key={r.idKasus} r={r} saring={saring} />)
          )}
        </section>
      )}
      {satuKasus && milik.map((r) => <BagianKasus key={r.idKasus} r={r} saring={saring} tingkat={2} />)}

      {contoh.length > 0 && (
        <section aria-labelledby="judul-contoh" className="space-y-3">
          {!satuKasus && <h2 id="judul-contoh" className="text-besar">Kasus contoh</h2>}
          {contoh.map((r) => (
            <BagianKasus key={r.idKasus} r={r} saring={saring} tingkat={satuKasus ? 2 : 3} />
          ))}
        </section>
      )}
    </div>
  );
}
