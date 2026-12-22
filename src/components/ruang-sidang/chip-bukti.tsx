"use client";

import type { IdBukti } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useSorot } from "./konteks-sorot";

/** Tombol nomor bukti di argumen/syarat. Memilihnya menyorot foto terkait. */
export function ChipBukti({ id }: { id: IdBukti }) {
  const { terpilih, pilih, bukti } = useSorot();
  const aktif = terpilih === id;
  const b = bukti[id];
  return (
    <button
      type="button"
      onClick={() => pilih(id, { gulir: true })}
      aria-pressed={aktif}
      aria-label={`Sorot bukti ${id}${b ? `: ${b.judul}` : ""}`}
      title={b?.judul}
      className={cn(
        "penanda h-7 min-w-9 px-1.5 text-[1rem] transition-[filter]",
        "hover:brightness-95",
        aktif && "bg-tinta text-penanda",
      )}
    >
      {id}
    </button>
  );
}

export function DaftarChip({ ids, className }: { ids: IdBukti[]; className?: string }) {
  if (ids.length === 0) return null;
  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1.5", className)}>
      {ids.map((id) => (
        <ChipBukti key={id} id={id} />
      ))}
    </span>
  );
}
