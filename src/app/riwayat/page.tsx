import type { Metadata } from "next";
import Link from "next/link";
import { bacaAman } from "@/lib/server/galat";
import { riwayatPerKasus } from "@/lib/server/kasus-repo";
import { ambilSesiId } from "@/lib/server/sesi";
import { DaftarRiwayat } from "./daftar-riwayat";

export const metadata: Metadata = { title: "Riwayat" };

export default async function HalamanRiwayat({ searchParams }: PageProps<"/riwayat">) {
  const { kasus } = await searchParams;
  const hanya = typeof kasus === "string" && kasus.length <= 64 ? kasus : undefined;
  const sesiId = await bacaAman("ambilSesi", ambilSesiId);
  const daftar = await bacaAman("riwayat", () => riwayatPerKasus(sesiId, hanya));
  return (
    <div className="mx-auto max-w-[60rem] px-[var(--spacing-halaman)] py-8">
      <h1 className="text-judul">{hanya && daftar[0] ? `Riwayat ${daftar[0].nomorPesanan}` : "Riwayat"}</h1>
      <p className="mt-2 max-w-[var(--container-baca)] text-tinta-lembut">
        Jejak setiap kasus: langkah agen AI, hasil, tindakan sistem, keputusan Anda, dan perubahan teks argumen. Waktu dalam
        WIB, terbaru di atas. Catatan hanya bisa ditambah, tidak bisa diubah. Catatan pada kasus contoh adalah simulasi
        {daftar.some((r) => r.jenisContoh === "asli") ? ", kecuali langkah agen pada kasus contoh dengan hasil AI asli" : ""}.
      </p>
      {hanya && (
        <p className="mt-2">
          <Link href="/riwayat" className="underline">Lihat riwayat semua kasus</Link>
        </p>
      )}
      {hanya && daftar.length === 0 ? (
        <div className="lembar mt-6 p-[var(--spacing-panel)]">
          <p className="font-bold">Kasus tidak ditemukan.</p>
          <p className="mt-1 text-kecil">Kasus ini mungkin sudah kedaluwarsa atau bukan milik sesi ini.</p>
          <Link href="/kasus" className="mt-2 inline-block underline">Buka daftar kasus</Link>
        </div>
      ) : (
        <DaftarRiwayat daftar={daftar} satuKasus={!!hanya} />
      )}
    </div>
  );
}
