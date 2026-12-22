import type { IdBukti } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Penanda nomor bukti (B1, B2, ...). Elemen khas Sanggah. */
export function Penanda({
  id,
  ukuran = "sedang",
  className,
}: {
  id: IdBukti;
  ukuran?: "kecil" | "sedang" | "besar";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "penanda",
        ukuran === "kecil" && "h-6 min-w-8 px-1.5 text-[0.9375rem]",
        ukuran === "sedang" && "h-8 min-w-10 px-2 text-[1.125rem]",
        ukuran === "besar" && "h-11 min-w-14 px-2.5 text-[1.625rem]",
        className,
      )}
    >
      {id}
    </span>
  );
}
