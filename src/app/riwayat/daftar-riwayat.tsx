"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { cariKasus, riwayatAgen } from "@/data/kasus-contoh";
import { hapusSimulasi, useSimulasi } from "@/lib/simulasi-store";
import type { CatatanRiwayat } from "@/lib/types";
import { cn } from "@/lib/utils";
import { formatWaktu } from "@/lib/waktu";

type Saring = "Semua" | CatatanRiwayat["pelaku"];
const PILIHAN: Saring[] = ["Semua", "Agen", "Seller"];

export function DaftarRiwayat() {
  const { riwayat } = useSimulasi();
  const [saring, setSaring] = useState<Saring>("Semua");

  const daftar = useMemo(
    () =>
      [...riwayatAgen, ...riwayat]
        .filter((c) => saring === "Semua" || c.pelaku === saring)
        .sort((a, b) => new Date(b.waktu).getTime() - new Date(a.waktu).getTime()),
    [riwayat, saring],
  );

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Saring pelaku" className="flex gap-1">
          {PILIHAN.map((p) => (
            <Button
              key={p}
              size="sm"
              variant={saring === p ? "default" : "outline"}
              aria-pressed={saring === p}
              onClick={() => setSaring(p)}
            >
              {p === "Agen" ? "Agen (simulasi)" : p}
            </Button>
          ))}
        </div>
        <Button size="sm" variant="ghost" onClick={hapusSimulasi} disabled={riwayat.length === 0}>
          Hapus keputusan simulasi
        </Button>
      </div>

      {daftar.length === 0 ? (
        <p className="lembar mt-4 p-[var(--spacing-panel)]">
          Belum ada keputusan seller. Buka salah satu kasus dan pilih Setujui, Ubah, atau Tolak.
        </p>
      ) : (
        <ol className="lembar mt-4">
          {daftar.map((c) => {
            const kasus = cariKasus(c.idKasus);
            return (
              <li
                key={c.id}
                className="grid gap-x-4 gap-y-1 border-t border-garis px-[var(--spacing-panel)] py-3 first:border-t-0 sm:grid-cols-[8rem_6rem_1fr]"
              >
                <span className="angka text-kecil text-tinta-lembut">{formatWaktu(c.waktu)}</span>
                <span
                  className={cn(
                    "text-kecil font-bold",
                    c.pelaku === "Seller" ? "text-tinta" : "text-tinta-lembut",
                  )}
                >
                  {c.pelaku === "Agen" ? "Agen (simulasi)" : "Seller"}
                </span>
                <span>
                  {c.aksi}
                  {kasus && (
                    <>
                      {" "}
                      <Link href={`/kasus/${kasus.id}`} className="text-kecil whitespace-nowrap text-tinta-lembut underline">
                        {kasus.nomorPesanan}
                      </Link>
                    </>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
