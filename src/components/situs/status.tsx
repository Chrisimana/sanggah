import { Check, CircleHelp, X } from "lucide-react";
import type { Kekuatan, StatusKasus, StatusSyarat } from "@/lib/types";
import { DAFTAR_KEKUATAN } from "@/lib/types";
import { cn } from "@/lib/utils";

/* Status selalu ditulis sebagai teks. Warna dan ikon hanya penguat. */

const GAYA_KEKUATAN: Record<Kekuatan, string> = {
  Kuat: "bg-kuat-muda text-kuat border-kuat",
  "Perlu bukti": "bg-perlu-muda text-perlu border-perlu",
  Lemah: "bg-lemah-muda text-lemah border-lemah",
};

export function LabelKekuatan({
  kekuatan,
  className,
}: {
  kekuatan: Kekuatan;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "cap inline-flex items-center border-l-4 px-2 py-0.5 text-isi",
        GAYA_KEKUATAN[kekuatan],
        className,
      )}
    >
      {kekuatan}
    </span>
  );
}

/** Tiga ruas Lemah – Perlu bukti – Kuat; ruas aktif diisi warna dan ditulis. */
export function SkalaKekuatan({ kekuatan }: { kekuatan: Kekuatan }) {
  const aktif = DAFTAR_KEKUATAN.indexOf(kekuatan);
  return (
    <div>
      <p className="cap text-[2.5rem] leading-none" data-kekuatan={kekuatan}>
        <span
          className={cn(
            kekuatan === "Kuat" && "text-kuat",
            kekuatan === "Perlu bukti" && "text-perlu",
            kekuatan === "Lemah" && "text-lemah",
          )}
        >
          {kekuatan}
        </span>
      </p>
      <ol className="mt-3 grid grid-cols-3 gap-1" aria-label="Skala kekuatan kasus">
        {DAFTAR_KEKUATAN.map((k, i) => (
          <li key={k} aria-current={i === aktif ? "true" : undefined}>
            <span
              className={cn(
                "block h-2",
                i === aktif
                  ? k === "Kuat"
                    ? "bg-kuat"
                    : k === "Perlu bukti"
                      ? "bg-perlu"
                      : "bg-lemah"
                  : "bg-meja-gelap",
              )}
            />
            <span
              className={cn(
                "mt-1 block text-kecil",
                i === aktif ? "font-bold text-tinta" : "text-tinta-lembut",
              )}
            >
              {k}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

const GAYA_SYARAT: Record<StatusSyarat, { kelas: string; Ikon: typeof Check }> = {
  Terpenuhi: { kelas: "bg-kuat-muda text-kuat", Ikon: Check },
  Kurang: { kelas: "bg-lemah-muda text-lemah", Ikon: X },
  "Tidak jelas": { kelas: "bg-perlu-muda text-perlu", Ikon: CircleHelp },
};

export function LabelSyarat({ status }: { status: StatusSyarat }) {
  const { kelas, Ikon } = GAYA_SYARAT[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-[var(--radius-kontrol)] px-2 py-0.5 text-kecil font-bold whitespace-nowrap",
        kelas,
      )}
    >
      <Ikon aria-hidden className="size-3.5" strokeWidth={3} />
      {status}
    </span>
  );
}

/** Status kasus selalu ditulis; kotak kosong = masih menunggu sesuatu, kotak penuh = sudah diputuskan. */
export function LabelStatusKasus({ status }: { status: StatusKasus }) {
  const tinjau = status === "Perlu ditinjau lagi";
  const menunggu = status.startsWith("Menunggu") || status === "Pemeriksaan berjalan";
  const gagal = status === "Pemeriksaan gagal";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-kecil font-bold",
        gagal ? "text-lemah" : tinjau ? "text-perlu" : menunggu ? "text-tinta" : "text-tinta-lembut",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "inline-block size-2.5",
          tinjau ? "border-2 border-perlu" : menunggu ? "border-2 border-tinta" : gagal ? "bg-lemah" : "bg-tinta-lembut",
        )}
      />
      {status}
    </span>
  );
}
