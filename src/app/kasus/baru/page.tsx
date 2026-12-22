import type { Metadata } from "next";
import { bacaAman } from "@/lib/server/galat";
import { sisaKuotaSesi } from "@/lib/server/kasus-repo";
import { ambilSesiId } from "@/lib/server/sesi";
import { FormulirKasus } from "./formulir-kasus";

export const metadata: Metadata = { title: "Kasus baru" };

export default async function HalamanKasusBaru() {
  const sesiId = await bacaAman("ambilSesi", ambilSesiId);
  const sisaKuota = await bacaAman("sisaKuota", () => sisaKuotaSesi(sesiId));
  return (
    <div className="mx-auto max-w-[64rem] px-[var(--spacing-halaman)] py-8">
      <h1 className="text-judul">Kasus baru</h1>
      <p className="mt-2 max-w-[var(--container-baca)] text-tinta-lembut">
        Isi data pesanan, lalu tambahkan foto bukti. Kasus dan fotonya tersimpan selama 24 jam lalu kedaluwarsa. Setelah foto
        terunggah, Anda bisa meminta agen AI memeriksa bukti di ruang sidang.
      </p>
      <FormulirKasus sisaKuota={sisaKuota} />
    </div>
  );
}
