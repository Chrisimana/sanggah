import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { batasPemeriksaanDariEnv } from "@/lib/agen/konfigurasi";
import { teksBatasAi } from "@/lib/pesan-ai";
import { bacaAman } from "@/lib/server/galat";
import { ambilKasusUntuk, sisaKuotaSesi } from "@/lib/server/kasus-repo";
import { ambilSesiId } from "@/lib/server/sesi";
import { FormulirKasus } from "./formulir-kasus";
import { LangkahFoto } from "./langkah-foto";

export const metadata: Metadata = { title: "Kasus baru" };

export default async function HalamanKasusBaru({ searchParams }: PageProps<"/kasus/baru">) {
  const { kasus: idKasus } = await searchParams;
  const sesiId = await bacaAman("ambilSesi", ambilSesiId);

  // Langkah foto: hanya untuk kasus pengunjung milik sesi ini; selain itu 404 seperti halaman kasus.
  if (idKasus !== undefined) {
    const id = Array.isArray(idKasus) ? "" : idKasus;
    const kasus = sesiId && id ? await bacaAman("ambilKasus", () => ambilKasusUntuk(sesiId, id)) : null;
    if (!kasus || kasus.contoh) notFound();
    return (
      <div className="mx-auto max-w-[64rem] px-[var(--spacing-halaman)] py-8">
        <h1 className="text-judul">Kasus baru: foto bukti</h1>
        <p className="mt-2 max-w-[var(--container-baca)] text-tinta-lembut">
          Tambahkan foto bukti. Foto bisa dihapus atau diganti jenisnya selama kasus belum diperiksa AI.
        </p>
        <LangkahFoto kasus={kasus} />
      </div>
    );
  }

  const sisaKuota = await bacaAman("sisaKuota", () => sisaKuotaSesi(sesiId));
  return (
    <div className="mx-auto max-w-[64rem] px-[var(--spacing-halaman)] py-8">
      <h1 className="text-judul">Kasus baru</h1>
      <p className="mt-2 max-w-[var(--container-baca)] text-tinta-lembut">
        Isi data pesanan, lalu tambahkan foto bukti. Kasus dan fotonya bisa dibuka selama 24 jam, lalu dihapus paling lambat 48 jam. Setelah foto
        terunggah, Anda bisa meminta agen AI memeriksa bukti di ruang sidang.
      </p>
      <p className="mt-2 max-w-[var(--container-baca)] text-kecil text-tinta-lembut">
        {teksBatasAi(batasPemeriksaanDariEnv(process.env))} Kalau kuota habis,{" "}
        <Link href="/kasus" className="underline">kasus contoh</Link> tetap bisa dibuka tanpa kuota.
      </p>
      <FormulirKasus sisaKuota={sisaKuota} />
    </div>
  );
}
