import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RuangSidang } from "@/components/ruang-sidang/ruang-sidang";
import { cariKasus, kasusContoh } from "@/data/kasus-contoh";

export function generateStaticParams() {
  return kasusContoh.map((k) => ({ id: k.id }));
}

export async function generateMetadata({ params }: PageProps<"/kasus/[id]">): Promise<Metadata> {
  const { id } = await params;
  const kasus = cariKasus(id);
  return { title: kasus ? `Ruang sidang: ${kasus.judul}` : "Kasus tidak ditemukan" };
}

export default async function HalamanRuangSidang({ params }: PageProps<"/kasus/[id]">) {
  const { id } = await params;
  const kasus = cariKasus(id);
  if (!kasus) notFound();
  return <RuangSidang kasus={kasus} />;
}
