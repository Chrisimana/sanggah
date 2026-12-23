"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { Ilustrasi } from "@/components/ilustrasi/ilustrasi";
import { Button } from "@/components/ui/button";
import type { Bukti } from "@/lib/types";

/* ---------- Status muat foto ---------- */

type StatusFoto = "muat" | "ok" | "gagal";

/** Setelah selama ini foto belum selesai dimuat, tampilkan pesan dan tombol muat ulang. */
export const BATAS_TUNGGU_FOTO_MS = 15_000;

const KonteksFoto = createContext<{
  ids: string[];
  status: Record<string, StatusFoto>;
  lapor: (id: string, s: StatusFoto) => void;
  /** true setelah BATAS_TUNGGU_FOTO_MS berlalu dan masih ada foto yang dimuat. */
  lama: boolean;
} | null>(null);

/** Status satu elemen foto. complete tanpa ukuran berarti gagal (tautan rusak atau kedaluwarsa). */
function statusElemen(img: HTMLImageElement): StatusFoto {
  if (!img.complete) return "muat";
  return img.naturalWidth > 0 ? "ok" : "gagal";
}

/**
 * Mencatat status muat setiap foto berkas.
 * - Jumlah foto dihitung dari ids terbaru, bukan dari kunci status lama: foto yang tidak ada lagi tidak menahan cetak,
 *   foto baru yang belum melapor dihitung masih dimuat.
 * - Selain onLoad dan onError, setiap foto yang masih dimuat diperiksa ulang lewat img.complete. Foto dari cache bisa
 *   selesai sebelum React memasang pendengarnya, sehingga kejadian load tidak pernah sampai.
 */
export function PenyediaFoto({ ids, tautan, children }: { ids: string[]; tautan: string[]; children: React.ReactNode }) {
  const [status, setStatus] = useState<Record<string, StatusFoto>>({});
  const lapor = useCallback((id: string, s: StatusFoto) => setStatus((l) => (l[id] === s ? l : { ...l, [id]: s })), []);
  const masihMuat = ids.some((id) => (status[id] ?? "muat") === "muat");
  const gagal = ids.some((id) => status[id] === "gagal");

  // Hitungan waktu tunggu dimulai ulang setiap kali tautan foto berubah (Muat ulang foto memberi tautan baru).
  const kunci = tautan.join("\n");
  const [lamaUntuk, setLamaUntuk] = useState<string | null>(null);
  useEffect(() => {
    if (!masihMuat) return;
    const t = window.setTimeout(() => setLamaUntuk(kunci), BATAS_TUNGGU_FOTO_MS);
    return () => window.clearTimeout(t);
  }, [masihMuat, kunci]);
  const lama = masihMuat && lamaUntuk === kunci;

  const nilai = useMemo(() => ({ ids, status, lapor, lama }), [ids, status, lapor, lama]);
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
  // Periksa saat terpasang dan saat tautan berubah, lalu ulangi selama foto masih dimuat. Pemeriksaan ini murah
  // dan menangkap foto yang selesai tanpa kejadian load yang sampai ke React (cache, pulihan Back/Forward).
  useEffect(() => {
    const img = ref.current;
    if (!img) return;
    const cek = () => {
      const st = statusElemen(img);
      lapor(b.id, st);
      return st;
    };
    if (cek() !== "muat") return;
    const t = window.setInterval(() => {
      if (cek() !== "muat") window.clearInterval(t);
    }, 500);
    return () => window.clearInterval(t);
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
        onLoad={(e) => lapor(b.id, statusElemen(e.currentTarget))}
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
  const { ids, status, lama } = useFoto();
  const [tanya, setTanya] = useState(false);
  const idTanya = useId();
  const refTanya = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (tanya) refTanya.current?.focus();
  }, [tanya]);

  const semua = ids.map((id) => status[id] ?? "muat");
  const dimuat = semua.filter((s) => s === "ok").length;
  const gagal = semua.filter((s) => s === "gagal").length;
  const siap = dimuat === semua.length;
  const aktif = bolehCetak && siap;
  const tawarMuatUlang = gagal > 0 || (lama && !siap);

  const keterangan = !bolehCetak
    ? alasan
    : gagal > 0
      ? `${gagal} foto gagal dimuat. Muat ulang foto sebelum mencetak.`
      : !siap && lama
        ? `Foto belum selesai dimuat setelah ${BATAS_TUNGGU_FOTO_MS / 1000} detik (${dimuat} dari ${semua.length} tampil). Periksa koneksi, lalu pilih Muat ulang foto. Cetak tetap nonaktif agar berkas tidak tercetak tanpa foto.`
        : !siap
          ? `Memuat foto ${dimuat} dari ${semua.length}… Tombol cetak aktif setelah semua foto tampil.`
          : "Semua foto sudah dimuat. Berkas siap dicetak atau disimpan sebagai PDF."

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
        {tawarMuatUlang && (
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
