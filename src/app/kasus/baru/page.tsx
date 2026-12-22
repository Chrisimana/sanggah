import type { Metadata } from "next";
import { FormulirKasus } from "./formulir-kasus";

export const metadata: Metadata = { title: "Kasus baru" };

export default function HalamanKasusBaru() {
  return (
    <div className="mx-auto max-w-[60rem] px-[var(--spacing-halaman)] py-8">
      <h1 className="text-judul">Kasus baru</h1>
      <p className="mt-2 max-w-[var(--container-baca)] text-tinta-lembut">
        Isi data pesanan dan pilih foto bukti. Formulir ini baru tampilan: tidak ada data yang
        dikirim, disimpan, atau diperiksa AI.
      </p>
      <FormulirKasus />
    </div>
  );
}
