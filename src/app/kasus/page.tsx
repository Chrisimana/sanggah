import type { Metadata } from "next";
import Link from "next/link";
import { ATURAN_SHOPEE } from "@/data/aturan-shopee";
import { kasusContoh } from "@/data/kasus-contoh";
import { LabelKekuatan } from "@/components/situs/status";
import { StatusKasusLive } from "@/components/situs/status-kasus-live";
import { Penanda } from "@/components/situs/penanda";
import { Ilustrasi } from "@/components/ilustrasi/ilustrasi";
import { buttonVariants } from "@/components/ui/button";
import { formatWaktu, sisaWaktu, WAKTU_SIMULASI } from "@/lib/waktu";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Daftar kasus" };

export default function HalamanKasus() {
  const urut = [...kasusContoh].sort(
    (a, b) => new Date(a.batasBanding).getTime() - new Date(b.batasBanding).getTime(),
  );
  return (
    <div className="mx-auto max-w-[90rem] px-[var(--spacing-halaman)] py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-tinta pb-4">
        <div>
          <h1 className="text-judul">Kasus retur</h1>
          <p className="mt-2 max-w-[var(--container-baca)] text-tinta-lembut">
            Tiga kasus simulasi, diurutkan dari batas waktu banding paling dekat. Sisa waktu
            dihitung dari waktu simulasi {formatWaktu(WAKTU_SIMULASI)} WIB, bukan jam perangkat Anda.
          </p>
        </div>
        <Link href="/kasus/baru" className={buttonVariants({ variant: "outline" })}>
          Buat kasus baru
        </Link>
      </div>

      <table className="mt-6 w-full border-collapse text-left">
        <caption className="sr-only">Daftar kasus retur simulasi</caption>
        <thead className="hidden text-kecil text-tinta-lembut md:table-header-group">
          <tr className="border-b border-garis">
            <th scope="col" className="py-2 pr-4 font-bold">Kasus</th>
            <th scope="col" className="py-2 pr-4 font-bold">Kategori retur</th>
            <th scope="col" className="py-2 pr-4 font-bold">Kekuatan</th>
            <th scope="col" className="py-2 pr-4 font-bold">Status</th>
            <th scope="col" className="py-2 pr-4 font-bold">Sisa waktu</th>
            <th scope="col" className="py-2 font-bold"><span className="sr-only">Aksi</span></th>
          </tr>
        </thead>
        <tbody>
          {urut.map((k) => {
            const sisa = sisaWaktu(k.batasBanding);
            return (
              <tr
                key={k.id}
                className="lembar mb-3 grid grid-cols-2 gap-x-4 gap-y-3 p-4 md:mb-0 md:table-row md:rounded-none md:border-x-0 md:border-t-0 md:p-0"
              >
                <th scope="row" className="col-span-2 text-left font-normal md:py-4 md:pr-4 md:align-top">
                  <span className="flex items-start gap-3">
                    <span className="relative block w-20 shrink-0 border-4 border-kertas ring-1 ring-garis">
                      <Ilustrasi
                        jenis={k.bukti[0].ilustrasi}
                        label={`${k.bukti[0].id}: ${k.bukti[0].keterangan}`}
                        teksResi={k.bukti[0].teksResi}
                        buram={k.bukti[0].kualitas === "Buram"}
                        className="aspect-[4/3]"
                      />
                      <Penanda id={k.bukti[0].id} ukuran="kecil" className="absolute top-0.5 left-0.5 h-5 min-w-7 text-[0.8125rem]" />
                    </span>
                    <span>
                      <span className="block font-bold">{k.judul}</span>
                      <span className="angka block text-kecil text-tinta-lembut">
                        {k.nomorPesanan}, {k.bukti.length} bukti
                      </span>
                    </span>
                  </span>
                </th>
                <td className="col-span-2 md:py-4 md:pr-4 md:align-top">
                  <span className="block text-kecil text-tinta-lembut md:hidden">Kategori retur</span>
                  {ATURAN_SHOPEE[k.kategori].judul}
                </td>
                <td className="md:py-4 md:pr-4 md:align-top">
                  <span className="block text-kecil text-tinta-lembut md:hidden">Kekuatan</span>
                  <LabelKekuatan kekuatan={k.kekuatan} className="text-kecil" />
                </td>
                <td className="md:py-4 md:pr-4 md:align-top">
                  <span className="block text-kecil text-tinta-lembut md:hidden">Status</span>
                  <StatusKasusLive id={k.id} />
                </td>
                <td className="md:py-4 md:pr-4 md:align-top">
                  <span className="block text-kecil text-tinta-lembut md:hidden">Sisa waktu</span>
                  <span className={cn("angka font-bold", sisa.mendesak && "text-lemah")}>
                    {sisa.teks}
                  </span>
                  {sisa.mendesak && !sisa.lewat && (
                    <span className="block text-kecil text-lemah">Mendesak</span>
                  )}
                </td>
                <td className="self-end md:py-4 md:text-right md:align-top">
                  <Link
                    href={`/kasus/${k.id}`}
                    className={buttonVariants({ size: "sm" })}
                    aria-label={`Periksa bukti: ${k.judul}`}
                  >
                    Periksa bukti
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
