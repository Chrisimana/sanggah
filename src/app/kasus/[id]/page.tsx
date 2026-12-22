import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { RuangSidang } from "@/components/ruang-sidang/ruang-sidang";
import { bacaAman } from "@/lib/server/galat";
import { ambilKasusUntuk, statusKasus } from "@/lib/server/kasus-repo";
import { ambilSesiId } from "@/lib/server/sesi";

// Satu kali baca per permintaan, dipakai bersama oleh metadata dan halaman.
const muatKasus = cache(async (id: string) => {
  const sesiId = await bacaAman("ambilSesi", ambilSesiId);
  return bacaAman("ambilKasus", () => ambilKasusUntuk(sesiId, id));
});

export async function generateMetadata({ params }: PageProps<"/kasus/[id]">): Promise<Metadata> {
  const { id } = await params;
  const kasus = await muatKasus(id);
  return { title: kasus ? `Ruang sidang: ${kasus.judul}` : "Kasus tidak ditemukan" };
}

export default async function HalamanRuangSidang({ params }: PageProps<"/kasus/[id]">) {
  const { id } = await params;
  // Pemeriksaan kepemilikan terjadi di query. notFound() dipanggil sebelum ada Suspense,
  // sehingga status HTTP 404 terkirim sejak permintaan pertama.
  const kasus = await muatKasus(id);
  if (!kasus) notFound();
  return (
    <RuangSidang
      kasus={kasus}
      status={statusKasus(
        kasus.pemeriksaan ? { status: kasus.pemeriksaan.status.toLowerCase() } : null,
        kasus.keputusan,
      )}
      milikSaya={!kasus.contoh}
      waktuSekarang={new Date().toISOString()}
    />
  );
}
