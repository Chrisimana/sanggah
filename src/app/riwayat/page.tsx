import type { Metadata } from "next";
import { DaftarRiwayat } from "./daftar-riwayat";

export const metadata: Metadata = { title: "Riwayat" };

export default function HalamanRiwayat() {
  return (
    <div className="mx-auto max-w-[60rem] px-[var(--spacing-halaman)] py-8">
      <h1 className="text-judul">Riwayat</h1>
      <p className="mt-2 max-w-[var(--container-baca)] text-tinta-lembut">
        Catatan aksi agen dan keputusan Anda, terbaru di atas. Catatan agen adalah contoh
        simulasi. Keputusan Anda hanya tersimpan di browser ini.
      </p>
      <DaftarRiwayat />
    </div>
  );
}
