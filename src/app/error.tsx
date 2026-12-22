"use client";

import { Button } from "@/components/ui/button";

/** Galat saat memuat halaman, biasanya karena database tidak bisa dihubungi. Tanpa pesan galat mentah. */
export default function GalatHalaman({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <div className="mx-auto max-w-[60rem] px-[var(--spacing-halaman)] py-16">
      <h1 className="text-judul">Data belum bisa dimuat</h1>
      <p className="mt-3 max-w-[var(--container-baca)]">
        Biasanya ini karena database sedang tidak bisa dihubungi. Data Anda tidak hilang. Coba lagi sebentar lagi.
      </p>
      {error.digest && (
        <p className="mt-2 text-kecil text-tinta-lembut">
          Kode kejadian: <span className="angka">{error.digest}</span>
        </p>
      )}
      <Button className="mt-6" onClick={() => retry()}>
        Coba lagi
      </Button>
    </div>
  );
}
