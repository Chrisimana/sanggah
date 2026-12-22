import type { Metadata } from "next";
import { bacaAman } from "@/lib/server/galat";
import { riwayatUntuk } from "@/lib/server/kasus-repo";
import { ambilSesiId } from "@/lib/server/sesi";
import { DaftarRiwayat } from "./daftar-riwayat";

export const metadata: Metadata = { title: "Riwayat" };

export default async function HalamanRiwayat() {
  const sesiId = await bacaAman("ambilSesi", ambilSesiId);
  const catatan = await bacaAman("riwayat", () => riwayatUntuk(sesiId));
  return (
    <div className="mx-auto max-w-[60rem] px-[var(--spacing-halaman)] py-8">
      <h1 className="text-judul">Riwayat</h1>
      <p className="mt-2 max-w-[var(--container-baca)] text-tinta-lembut">
        Catatan aksi agen, sistem, dan keputusan Anda, terbaru di atas. Catatan hanya bisa ditambah, tidak bisa diubah.
        Catatan agen pada kasus contoh adalah simulasi.
      </p>
      <DaftarRiwayat catatan={catatan} />
    </div>
  );
}
