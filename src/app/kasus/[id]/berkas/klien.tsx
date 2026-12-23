"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { Ilustrasi } from "@/components/ilustrasi/ilustrasi";
import { Button } from "@/components/ui/button";
import type { Bukti } from "@/lib/types";

/* ---------- Status muat foto ---------- */

type StatusFoto = "muat" | "ok" | "gagal";

const KonteksFoto = createContext<{
  status: Record<string, StatusFoto>;
  lapor: (id: string, s: StatusFoto) => void;
} | null>(null);

export function PenyediaFoto({ ids, children }: { ids: string[]; children: React.ReactNode }) {
  const [status, setStatus] = useState<Record<string, StatusFoto>>(() =>
    Object.fromEntries(ids.map((id) => [id, "muat" as StatusFoto])),
  );
  const lapor = useCallback((id: string, s: StatusFoto) => setStatus((l) => (l[id] === s ? l : { ...l, [id]: s })), []);
  const nilai = useMemo(() => ({ status, lapor }), [status, lapor]);
  const gagal = Object.values(status).some((s) => s === "gagal");
  // Penanda untuk gaya cetak: bila ada foto gagal, versi cetak menampilkan peringatan.
  useEffect(() => {
    document.documentElement.toggleAttribute("data-foto-gagal", gagal);
    return () => document.documentElement.removeAttribute("data-foto-gagal");
  }, [gagal]);
  return <KonteksFoto.Provider value={nilai}>{children}</KonteksFoto.Provider>;
}

function useFoto() {
  const k = useContext(KonteksFoto);
  if (!k) throw new Error("PenyediaFoto tidak ada");
  return k;
}

export function FotoBerkas({ b }: { b: Bukti }) {
  const { status, lapor } = useFoto();
  const ref = useRef<HTMLImageElement>(null);
  const s = status[b.id];
  // Foto bisa selesai dimuat sebelum React terpasang; periksa sekali saat terpasang.
  useEffect(() => {
    const img = ref.current;
    if (!img) return;
    if (img.complete) lapor(b.id, img.naturalWidth > 0 ? "ok" : "gagal");
    else lapor(b.id, "muat"); // tautan baru sesudah muat ulang
  }, [b.id, b.url, lapor]);
  if (!b.url) {
    return b.ilustrasi ? (
      <Ilustrasi jenis={b.ilustrasi} label={b.keterangan} teksResi={b.teksResi} buram={b.kualitas === "Buram"} className="berkas-foto aspect-[4/3]" />
    ) : (
      <span className="berkas-foto flex aspect-[4/3] items-center justify-center border border-dashed border-garis-tegas text-kecil">
        Foto tidak tersedia
      </span>
    );
  }
  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element -- URL baca sementara dari bucket privat */}
      <img
        ref={ref}
        src={b.url}
        alt={b.keterangan}
        className="berkas-foto block w-full bg-meja-gelap object-contain"
        onLoad={() => lapor(b.id, "ok")}
        onError={() => lapor(b.id, "gagal")}
      />
      {s === "gagal" && (
        <span className="mt-1 block text-kecil font-bold text-lemah">Foto {b.id} gagal dimuat atau tautannya kedaluwarsa.</span>
      )}
    </>
  );
}

/* ---------- Salin dan cetak ---------- */

export function TombolSalin({ teks, aktif, alasan }: { teks: string; aktif: boolean; alasan?: string }) {
  const [pesan, setPesan] = useState("");
  async function salin() {
    try {
      await navigator.clipboard.writeText(teks);
      setPesan("Teks banding disalin.");
    } catch {
      setPesan("Browser menolak menyalin. Pilih teks di atas lalu salin manual.");
    }
  }
  return (
    <div className="print:hidden">
      <Button type="button" variant="outline" disabled={!aktif} onClick={salin}>
        Salin teks banding
      </Button>
      <p role="status" aria-live="polite" className="mt-1 min-h-5 text-kecil font-bold">
        {aktif ? pesan : alasan}
      </p>
    </div>
  );
}

export function AksiCetak({
  bolehCetak,
  alasan,
  peringatan,
}: {
  bolehCetak: boolean;
  alasan?: string;
  /** Syarat yang belum terpenuhi, ditampilkan sebelum mencetak. */
  peringatan: string[];
}) {
  const router = useRouter();
  const { status } = useFoto();
  const [tanya, setTanya] = useState(false);
  const idTanya = useId();
  const refTanya = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (tanya) refTanya.current?.focus();
  }, [tanya]);

  const semua = Object.values(status);
  const dimuat = semua.filter((s) => s === "ok").length;
  const gagal = semua.filter((s) => s === "gagal").length;
  const siap = dimuat === semua.length;
  const aktif = bolehCetak && siap;

  const keterangan = !bolehCetak
    ? alasan
    : gagal > 0
      ? `${gagal} foto gagal dimuat. Muat ulang foto sebelum mencetak.`
      : !siap
        ? `Memuat foto ${dimuat} dari ${semua.length}… Tombol cetak aktif setelah semua foto tampil.`
        : "Semua foto sudah dimuat. Berkas siap dicetak atau disimpan sebagai PDF.";

  return (
    <div className="space-y-2 print:hidden">
      {peringatan.length > 0 && bolehCetak && (
        <div className="border-l-4 border-perlu bg-perlu-muda px-3 py-2 text-kecil">
          <p className="font-bold">Syarat bukti belum lengkap</p>
          <ul className="mt-1 list-disc pl-5">
            {peringatan.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
          <p className="mt-1">Banding tetap bisa diajukan, tetapi bukti yang kurang bisa membuat banding ditolak Shopee.</p>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          disabled={!aktif || tanya}
          onClick={() => (peringatan.length ? setTanya(true) : window.print())}
          aria-describedby={`${idTanya}-ket`}
        >
          Cetak berkas
        </Button>
        {gagal > 0 && (
          <Button type="button" variant="outline" onClick={() => router.refresh()}>
            Muat ulang foto
          </Button>
        )}
      </div>
      <p id={`${idTanya}-ket`} role="status" aria-live="polite" className="text-kecil">
        {keterangan}
      </p>
      {tanya && (
        <div role="alertdialog" aria-labelledby={`${idTanya}-judul`} className="border-2 border-tinta bg-kertas p-3 text-kecil">
          <p id={`${idTanya}-judul`} className="font-bold">
            Tetap cetak dengan {peringatan.length} syarat belum terpenuhi?
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              ref={refTanya}
              type="button"
              onClick={() => {
                setTanya(false);
                window.print();
              }}
            >
              Tetap cetak
            </Button>
            <Button type="button" variant="ghost" onClick={() => setTanya(false)}>
              Kembali
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
