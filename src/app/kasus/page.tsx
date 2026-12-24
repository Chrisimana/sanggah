import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Ilustrasi } from "@/components/ilustrasi/ilustrasi";
import { Penanda } from "@/components/situs/penanda";
import { LabelKekuatan, LabelStatusKasus } from "@/components/situs/status";
import { buttonVariants } from "@/components/ui/button";
import { ATURAN_SHOPEE } from "@/data/aturan-shopee";
import { bacaAman } from "@/lib/server/galat";
import { daftarKasusUntuk, type RingkasanKasus } from "@/lib/server/kasus-repo";
import { ambilSesiId } from "@/lib/server/sesi";
import { cn } from "@/lib/utils";
import { formatWaktu, sisaWaktu, WAKTU_SIMULASI } from "@/lib/waktu";

export const metadata: Metadata = { title: "Daftar kasus" };

function Gambar({ k }: { k: RingkasanKasus }) {
  const b = k.buktiPertama;
  return (
    <span className="flex w-20 shrink-0 flex-col items-start gap-1">
      {/* Penanda di atas gambar kecil, tidak menimpa isinya. */}
      {b && <Penanda id={b.id} ukuran="kecil" className="h-5 min-w-7 text-[0.8125rem]" />}
      <span className="block w-full border-4 border-kertas ring-1 ring-garis">
        {b?.url ? (
          // eslint-disable-next-line @next/next/no-img-element -- URL baca sementara dari bucket privat
          <img src={b.url} alt={`${b.id}: ${b.keterangan}`} className="block aspect-[4/3] w-full object-cover" />
        ) : b?.ilustrasi ? (
          <Ilustrasi
            jenis={b.ilustrasi}
            label={`${b.id}: ${b.keterangan}`}
            teksResi={b.teksResi}
            buram={b.kualitas === "Buram"}
            className="aspect-[4/3]"
          />
        ) : (
          <span className="flex aspect-[4/3] items-center justify-center bg-meja-gelap text-[0.6875rem]">Belum ada foto</span>
        )}
      </span>
    </span>
  );
}

function TabelKasus({ daftar, sekarang, judul }: { daftar: RingkasanKasus[]; sekarang: string; judul: string }) {
  return (
    <table className="mt-3 w-full border-collapse text-left">
      <caption className="sr-only">{judul}</caption>
      <thead className="hidden text-kecil text-tinta-lembut md:table-header-group">
        <tr className="border-b border-garis">
          <th scope="col" className="py-2 pr-4 pl-4 font-bold">Kasus</th>
          <th scope="col" className="py-2 pr-4 font-bold">Kategori retur</th>
          <th scope="col" className="py-2 pr-4 font-bold">Kekuatan</th>
          <th scope="col" className="py-2 pr-4 font-bold">Status</th>
          <th scope="col" className="py-2 pr-4 font-bold">Sisa waktu banding</th>
          <th scope="col" className="py-2 pr-4 font-bold"><span className="sr-only">Aksi</span></th>
        </tr>
      </thead>
      <tbody>
        {daftar.map((k) => {
          // Kasus contoh: jam tetap (jam simulasi, atau waktu pemeriksaan asli selesai).
          const sisa = sisaWaktu(k.batasBanding, k.contoh ? (k.waktuAcuan ?? WAKTU_SIMULASI) : sekarang);
          const kedaluwarsa = k.kedaluwarsaPada ? sisaWaktu(k.kedaluwarsaPada, sekarang) : null;
          return (
            <tr
              key={k.id}
              className="lembar mb-3 grid grid-cols-2 gap-x-4 gap-y-3 p-4 md:mb-0 md:table-row md:rounded-none md:border-x-0 md:border-t-0 md:p-0"
            >
              <th scope="row" className="col-span-2 text-left font-normal md:py-4 md:pr-4 md:pl-4 md:align-top">
                <span className="flex items-start gap-3">
                  <Gambar k={k} />
                  <span>
                    <span className="block font-bold">{k.judul}</span>
                    <span className="angka block text-kecil text-tinta-lembut">
                      {k.nomorPesanan}, {k.jumlahBukti} bukti
                    </span>
                    {kedaluwarsa && (
                      <span className="block text-kecil text-tinta-lembut">{kedaluwarsa.lewat ? "Kedaluwarsa: sudah lewat" : `Kedaluwarsa dalam ${kedaluwarsa.teks}`}</span>
                    )}
                  </span>
                </span>
              </th>
              <td className="col-span-2 md:py-4 md:pr-4 md:align-top">
                <span className="block text-kecil text-tinta-lembut md:hidden">Kategori retur</span>
                {ATURAN_SHOPEE[k.kategori].judul}
              </td>
              <td className="md:py-4 md:pr-4 md:align-top">
                <span className="block text-kecil text-tinta-lembut md:hidden">Kekuatan</span>
                {k.kekuatan ? (
                  <LabelKekuatan kekuatan={k.kekuatan} className="text-kecil" />
                ) : (
                  <span className="text-kecil font-bold">Belum diperiksa</span>
                )}
              </td>
              <td className="md:py-4 md:pr-4 md:align-top">
                <span className="block text-kecil text-tinta-lembut md:hidden">Status</span>
                <LabelStatusKasus status={k.status} />
              </td>
              <td className="md:py-4 md:pr-4 md:align-top">
                <span className="block text-kecil text-tinta-lembut md:hidden">Sisa waktu banding</span>
                <span className={cn("angka font-bold", sisa.mendesak && "text-lemah")}>{sisa.teks}</span>
                {sisa.mendesak && !sisa.lewat && <span className="block text-kecil text-lemah">Mendesak</span>}
              </td>
              <td className="self-end md:py-4 md:pr-4 md:text-right md:align-top">
                {/* Kasus contoh tidak menjalankan AI, jadi tombolnya hanya membuka kasus. */}
                <Link
                  href={`/kasus/${k.id}`}
                  className={cn(buttonVariants({ size: "sm" }), "whitespace-nowrap")}
                  aria-label={`${k.contoh ? "Buka kasus" : "Periksa bukti"}: ${k.judul}`}
                >
                  {k.contoh ? "Buka kasus" : "Periksa bukti"}
                </Link>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

async function IsiDaftar() {
  const sesiId = await bacaAman("ambilSesi", ambilSesiId);
  const daftar = await bacaAman("daftarKasus", () => daftarKasusUntuk(sesiId));
  const sekarang = new Date().toISOString();
  const milik = daftar.filter((k) => !k.contoh);
  const asli = daftar.filter((k) => k.contoh && k.jenisContoh === "asli");
  const contoh = daftar.filter((k) => k.contoh && k.jenisContoh !== "asli");
  return (
    <>
      {/* Hanya tampil bila kasus contoh asli ada di database (tahap 8B). */}
      {asli.length > 0 && (
        <section aria-labelledby="judul-asli" className="mt-8" data-daftar-contoh-asli>
          <h2 id="judul-asli" className="text-besar">Kasus contoh dengan hasil AI asli</h2>
          <p className="mt-1 max-w-[var(--container-baca)] text-kecil text-tinta-lembut">
            Foto milik tim Sanggah, data pesanan buatan, hasil pemeriksaan ditulis layanan AI Google dan ditampilkan apa
            adanya. Sisa waktu dihitung dari saat kasus diperiksa. Anda bisa mencoba memeriksa foto yang sama di kasus
            Anda sendiri.
          </p>
          <TabelKasus daftar={asli} sekarang={sekarang} judul="Kasus contoh dengan hasil AI asli" />
        </section>
      )}
      <section aria-labelledby="judul-milik" className="mt-8">
        <h2 id="judul-milik" className="text-besar">Kasus Anda</h2>
        {milik.length === 0 ? (
          <p className="lembar mt-3 p-[var(--spacing-panel)]">
            Anda belum membuat kasus. Kasus yang Anda buat tersimpan selama 24 jam.
          </p>
        ) : (
          <TabelKasus daftar={milik} sekarang={sekarang} judul="Kasus yang Anda buat" />
        )}
      </section>
      <section aria-labelledby="judul-contoh" className="mt-10">
        <h2 id="judul-contoh" className="text-besar">Kasus contoh simulasi</h2>
        <p className="mt-1 max-w-[var(--container-baca)] text-kecil text-tinta-lembut">
          Memakai ilustrasi pengganti foto dan hasil yang ditulis tim, bukan jawaban AI. Tersedia untuk semua pengunjung. Keputusan Anda pada kasus contoh hanya terlihat oleh Anda. Sisa waktu kasus
          contoh dihitung dari jam simulasi {formatWaktu(WAKTU_SIMULASI)} WIB.
        </p>
        <TabelKasus daftar={contoh} sekarang={sekarang} judul="Kasus contoh simulasi" />
      </section>
    </>
  );
}

function KerangkaDaftar() {
  return (
    <div className="mt-8 space-y-3" role="status" aria-live="polite">
      <p className="text-tinta-lembut">Memuat daftar kasus…</p>
      {[0, 1, 2].map((i) => (
        <div key={i} aria-hidden className="lembar h-24 bg-kertas" />
      ))}
    </div>
  );
}

export default async function HalamanKasus({ searchParams }: PageProps<"/kasus">) {
  const dihapus = (await searchParams).dihapus === "1";
  return (
    <div className="mx-auto max-w-[90rem] px-[var(--spacing-halaman)] py-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-tinta pb-4">
        <div>
          <h1 className="text-judul">Kasus retur</h1>
          <p className="mt-2 max-w-[var(--container-baca)] text-tinta-lembut">
            Kasus Anda dan kasus contoh, diurutkan dari batas waktu banding paling dekat. Data pesanan pada kasus contoh buatan tim; kasus Anda tidak bisa dibuka lagi setelah 24 jam.
          </p>
        </div>
        <Link href="/kasus/baru" className={buttonVariants({ variant: "outline" })}>
          Buat kasus baru
        </Link>
      </div>
      {dihapus && (
        <p role="status" className="mt-4 border-l-4 border-kuat bg-kuat-muda px-3 py-2 font-bold text-kuat">
          Kasus sudah dihapus beserta foto dan catatannya.
        </p>
      )}
      <Suspense fallback={<KerangkaDaftar />}>
        <IsiDaftar />
      </Suspense>
    </div>
  );
}
