"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { CatatanRiwayat } from "@/lib/types";
import { cn } from "@/lib/utils";
import { formatWaktu } from "@/lib/waktu";

type Saring = "Semua" | CatatanRiwayat["pelaku"];
const PILIHAN: Saring[] = ["Semua", "Agen", "Seller", "Sistem"];

export function DaftarRiwayat({ catatan }: { catatan: CatatanRiwayat[] }) {
  const [saring, setSaring] = useState<Saring>("Semua");
  const daftar = catatan.filter((c) => saring === "Semua" || c.pelaku === saring);

  return (
    <div className="mt-6">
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

      {daftar.length === 0 ? (
        <p className="lembar mt-4 p-[var(--spacing-panel)]">
          {saring === "Seller"
            ? "Belum ada aksi Anda. Buka salah satu kasus lalu pilih Setujui, Ubah, atau Tolak."
            : "Belum ada catatan untuk pilihan ini."}
        </p>
      ) : (
        <ol className="lembar mt-4">
          {daftar.map((c) => (
            <li
              key={c.id}
              className="grid gap-x-4 gap-y-1 border-t border-garis px-[var(--spacing-panel)] py-3 first:border-t-0 sm:grid-cols-[8rem_5rem_1fr]"
            >
              <span className="angka text-kecil text-tinta-lembut">{formatWaktu(c.waktu)}</span>
              <span className={cn("text-kecil font-bold", c.pelaku === "Seller" ? "text-tinta" : "text-tinta-lembut")}>
                {c.pelaku}
              </span>
              <span>
                {c.aksi}{" "}
                <Link href={`/kasus/${c.idKasus}`} className="text-kecil whitespace-nowrap text-tinta-lembut underline">
                  {c.nomorPesanan}
                </Link>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
