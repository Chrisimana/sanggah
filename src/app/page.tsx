import Image from "next/image";
import Link from "next/link";
import { Ilustrasi } from "@/components/ilustrasi/ilustrasi";
import { Penanda } from "@/components/situs/penanda";
import { LabelKekuatan, LabelSyarat } from "@/components/situs/status";
import { buttonVariants } from "@/components/ui/button";
import { ATURAN_SHOPEE, namaSyarat } from "@/data/aturan-shopee";
import { kasusContoh } from "@/data/kasus-contoh";
import { batasPemeriksaanDariEnv } from "@/lib/agen/konfigurasi";
import { LABEL_STATUS_UJI, teksBatasAi } from "@/lib/pesan-ai";
import { cn } from "@/lib/utils";

const kasusDemo = kasusContoh[0];

/** Cuplikan Ruang sidang dari kasus simulasi yang sama dengan di aplikasi. */
function CuplikanKasus() {
  const k = kasusDemo;
  const b1 = k.bukti[0];
  const pembela = k.argumen.find((a) => a.pihak === "Pembela")!;
  const penguji = k.argumen.find((a) => a.pihak === "Penguji" && a.id === pembela.id)!;
  return (
    <figure className="lembar">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-garis px-[var(--spacing-panel)] py-2 text-kecil">
        <span>
          <span className="border border-tinta-lembut px-1.5 font-bold text-tinta-lembut">Kasus contoh simulasi</span>{" "}
          <span className="font-bold">{k.judul}</span>
        </span>
        <span className="angka text-tinta-lembut">{k.nomorPesanan}</span>
      </figcaption>
      <div className="grid gap-[var(--spacing-panel)] p-[var(--spacing-panel)] sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div>
          <p className="flex items-start gap-2">
            <Penanda id={b1.id} ukuran="besar" className="shrink-0" />
            <span className="pt-2.5 font-bold leading-snug">{b1.judul}</span>
          </p>
          <div className="mt-1.5 border-[6px] border-kertas ring-1 ring-garis">
            <Ilustrasi jenis={b1.ilustrasi} label={b1.keterangan} className="aspect-[4/3]" />
          </div>
          <p className="flex flex-wrap items-center gap-1.5 pt-2">
            <span className="text-kecil text-tinta-lembut">Bukti lain ({k.bukti.length - 1}):</span>
            {k.bukti.slice(1).map((b) => (
              <Penanda key={b.id} id={b.id} ukuran="kecil" />
            ))}
          </p>
        </div>
        <div className="space-y-4">
          <div>
            <p className="text-kecil text-tinta-lembut">Syarat: {ATURAN_SHOPEE[k.kategori].judul}</p>
            <ul className="mt-1">
              {k.syarat.map((s) => (
                <li key={s.idSyarat} className="flex items-center justify-between gap-2 border-t border-garis py-1.5 text-kecil first:border-t-0">
                  <span className="flex items-center gap-2">
                    {s.bukti.map((id) => (
                      <Penanda key={id} id={id} ukuran="kecil" />
                    ))}
                    {namaSyarat(k.kategori, s.idSyarat)}
                  </span>
                  <LabelSyarat status={s.status} />
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-2 text-kecil">
            <blockquote className="border-l-4 border-tinta pl-3">
              <p className="cap text-isi">Pembela {pembela.id}</p>
              <p>{pembela.isi}</p>
              <p className="mt-1 flex items-center gap-1.5 text-tinta-lembut">
                Bukti:
                {pembela.bukti.map((id) => (
                  <Penanda key={id} id={id} ukuran="kecil" />
                ))}
              </p>
            </blockquote>
            <blockquote className="ml-4 border-l-4 border-dashed border-tinta-lembut pl-3">
              <p className="cap text-isi">
                Penguji membantah {penguji.id}
                {penguji.statusUji && (
                  <span
                    className={cn(
                      "ml-2 border px-1.5 text-kecil",
                      penguji.statusUji === "bertahan" && "border-kuat text-kuat",
                      penguji.statusUji === "lemah" && "border-perlu text-perlu",
                      penguji.statusUji === "gugur" && "border-lemah text-lemah",
                    )}
                  >
                    {LABEL_STATUS_UJI[penguji.statusUji]}
                  </span>
                )}
              </p>
              {penguji.celah && (
                <p>
                  <span className="font-bold">Celah:</span> {penguji.celah}
                </p>
              )}
              <p className={cn(penguji.celah && "mt-1")}>
                <span className="font-bold">Penilaian:</span> {penguji.isi}
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-tinta-lembut">
                Bukti:
                {penguji.bukti.map((id) => (
                  <Penanda key={id} id={id} ukuran="kecil" />
                ))}
              </p>
            </blockquote>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-tinta pt-3">
            <p className="flex items-center gap-2 text-kecil">
              Kekuatan kasus <LabelKekuatan kekuatan={k.kekuatan} />
            </p>
            <Link href={`/kasus/${k.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}>
              Buka ruang sidang
            </Link>
          </div>
        </div>
      </div>
    </figure>
  );
}

// Hanya hal yang bisa dicek: aturan bukti Shopee (seller.shopee.co.id/edu/article/24725) dan cara kerja Sanggah.
const MASALAH = [
  {
    judul: "Syarat bukti bergantung pada kategori retur",
    isi: "Menurut panduan Shopee, barang retur yang tidak lengkap, berbeda, atau sudah dipakai meminta foto kemasan saat diterima, jumlah barang, dan resi paket retur. Jumlah atau dana yang salah meminta foto atau video ketidaksesuaian beserta penjelasannya.",
  },
  {
    judul: "Foto packing tidak ada di daftar syarat",
    isi: "Foto packing saat mengirim tidak tercantum di daftar bukti Shopee. Sanggah memakainya sebagai pembanding bersama foto paket retur, bukan pengganti syarat.",
  },
  {
    judul: "Setiap alasan banding diuji dulu",
    isi: "Sanggah menyusun alasan banding dari foto Anda, lalu menandai setiap alasan bertahan, lemah, atau gugur beserta nomor bukti yang dipakai.",
  },
];

const LANGKAH = [
  {
    judul: "Masukkan pesanan dan foto",
    isi: "Setiap foto diberi nomor bukti: B1, B2, B3.",
  },
  {
    judul: "Agen mengecek syarat",
    isi: "Kategori retur dicocokkan, lalu setiap syarat ditandai Terpenuhi, Kurang, atau Tidak jelas.",
  },
  {
    judul: "Alasan banding disusun lalu diuji",
    isi: "Satu agen menyusun alasan banding, agen lain mencari kelemahannya. Setiap alasan menunjuk nomor bukti.",
  },
  {
    judul: "Anda memutuskan",
    isi: "Lihat kekuatan kasus dan bukti yang kurang, lalu setujui, ubah, atau tolak.",
  },
];

export default function Beranda() {
  return (
    <>
      <section className="mx-auto grid max-w-[90rem] items-start gap-8 px-[var(--spacing-halaman)] pt-10 pb-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:gap-12 lg:pt-14">
        <div className="lg:pt-4">
          {/* Logo lengkap apa adanya dari public/logo, cukup besar agar taglinenya terbaca. */}
          <Image
            src="/logo/logo-lengkap.svg"
            alt="Sanggah: Uji bukti sebelum banding"
            width={253}
            height={66}
            unoptimized
            className="mb-6 h-auto w-[15.8rem] sm:w-[19rem]"
          />
          <h1 className="text-judul">Uji bukti banding retur sebelum Anda mengajukannya.</h1>
          <p className="mt-5 max-w-[34rem] text-sedang leading-normal text-tinta-lembut">
            Sanggah memeriksa foto retur terhadap syarat bukti Shopee, lalu membantah alasan banding
            Anda sendiri agar celahnya terlihat lebih dulu. Keputusan tetap di tangan Anda.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href={`/kasus/${kasusDemo.id}`} className={buttonVariants({ size: "lg" })}>
              Buka kasus contoh
            </Link>
            <Link
              href="/kasus/baru"
              aria-describedby="ket-kasus-baru"
              className={buttonVariants({ variant: "outline", size: "lg" })}
            >
              Buat kasus baru
            </Link>
          </div>
          <p className="mt-4 max-w-[34rem] text-kecil text-tinta-lembut">
            Kasus contoh langsung terbuka, tanpa daftar atau masuk, dan tidak memakai kuota AI.{" "}
            <span id="ket-kasus-baru">
              Kasus baru memakai foto Anda sendiri. {teksBatasAi(batasPemeriksaanDariEnv(process.env))}
            </span>{" "}
            <Link href="/kasus" className="underline">
              Lihat semua kasus
            </Link>
          </p>
        </div>
        <CuplikanKasus />
      </section>

      <section aria-labelledby="judul-masalah" className="border-y border-garis bg-kertas">
        <div className="mx-auto grid max-w-[90rem] gap-6 px-[var(--spacing-halaman)] py-12 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
          <h2 id="judul-masalah" className="text-besar md:text-[2rem]">
            Yang dicek sebelum banding
          </h2>
          <dl className="divide-y divide-garis border-y border-garis">
            {MASALAH.map((m) => (
              <div key={m.judul} className="grid gap-1 py-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] sm:gap-6">
                <dt className="font-bold">{m.judul}</dt>
                <dd className="text-tinta-lembut">{m.isi}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section aria-labelledby="judul-cara" className="mx-auto max-w-[90rem] px-[var(--spacing-halaman)] py-12">
        <h2 id="judul-cara" className="text-besar md:text-[2rem]">Cara kerja</h2>
        <ol className="mt-6 grid gap-x-6 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
          {LANGKAH.map((l, i) => (
            <li key={l.judul} className="border-t-4 border-tinta pt-3">
              <span className="cap angka block text-[2.5rem] leading-none text-tinta-lembut" aria-hidden>
                {i + 1}
              </span>
              <h3 className="mt-2 text-sedang">{l.judul}</h3>
              <p className="mt-1 text-tinta-lembut">{l.isi}</p>
            </li>
          ))}
        </ol>
        <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-garis pt-6">
          <Link href={`/kasus/${kasusDemo.id}`} className={buttonVariants({ size: "lg" })}>
            Buka kasus contoh
          </Link>
          <p className={cn("max-w-[var(--container-baca)] text-kecil text-tinta-lembut")}>
            Sanggah tidak mengajukan banding untuk Anda, tidak menuduh pembeli menipu, dan bukan
            chatbot. Sanggah memeriksa bukti. Anda yang memutuskan.
          </p>
        </div>
      </section>
    </>
  );
}
