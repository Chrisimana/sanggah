"use client";

import Link from "next/link";
import { UbahBukti } from "@/components/ruang-sidang/panel-bukti";
import { Penanda } from "@/components/situs/penanda";
import { buttonVariants } from "@/components/ui/button";
import { PengunggahFoto } from "@/components/unggah/pengunggah-foto";
import { sudahTermuat } from "@/lib/nama-bukti";
import { isianKasusDisamarkan, kalimatDisamarkan } from "@/lib/samarkan";
import { LABEL_JENIS_FOTO, type Kasus } from "@/lib/types";
import { SyaratKategori } from "./formulir-kasus";

/**
 * Langkah foto setelah kasus tersimpan. Data dari server (dibaca ulang lewat router.refresh setiap kali foto
 * diunggah, dihapus, atau diganti jenisnya), jadi sisa slot dan daftar foto sama dengan Ruang sidang.
 */
export function LangkahFoto({ kasus }: { kasus: Kasus }) {
  const bisaUbah = !kasus.fotoTerkunci;
  const disamarkan = isianKasusDisamarkan(kasus);
  return (
    <div className="mt-6 grid gap-6 md:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="lembar space-y-5 p-[var(--spacing-panel)]">
        <p role="status" className="border-l-4 border-kuat bg-kuat-muda px-3 py-2 font-bold text-kuat">
          Kasus tersimpan: {kasus.judul}. Status: Menunggu pemeriksaan.
        </p>
        {disamarkan.length > 0 && (
          <p className="border-l-4 border-perlu bg-perlu-muda px-3 py-2 text-kecil" data-pemberitahuan-samaran>
            {kalimatDisamarkan(disamarkan)}
          </p>
        )}

        <section aria-labelledby="judul-foto-tersimpan">
          <h3 id="judul-foto-tersimpan" className="text-sedang">
            Foto tersimpan <span className="angka font-normal text-tinta-lembut">({kasus.bukti.length})</span>
          </h3>
          {kasus.bukti.length === 0 ? (
            <p className="mt-2 border border-dashed border-garis-tegas p-3 text-kecil">Belum ada foto. Tambahkan foto di bawah.</p>
          ) : (
            <ul className="mt-2 grid gap-3 sm:grid-cols-2">
              {kasus.bukti.map((b) => (
                <li key={b.id} className="border border-garis p-2">
                  <div className="flex items-start gap-2">
                    <Penanda id={b.id} ukuran="sedang" className="shrink-0" />
                    <div className="min-w-0 text-kecil">
                      <p className="font-bold leading-snug">{b.judul}</p>
                      {!sudahTermuat(b.judul, LABEL_JENIS_FOTO[b.jenis]) && (
                        <p className="text-tinta-lembut">{LABEL_JENIS_FOTO[b.jenis]}</p>
                      )}
                    </div>
                  </div>
                  {b.url && (
                    // eslint-disable-next-line @next/next/no-img-element -- URL baca sementara dari bucket privat
                    <img src={b.url} alt={b.keterangan} className="mt-2 block aspect-[4/3] w-full bg-meja-gelap object-cover ring-1 ring-garis" />
                  )}
                  {bisaUbah && b.uuid && <UbahBukti b={b} />}
                </li>
              ))}
            </ul>
          )}
          {!bisaUbah && kasus.bukti.length > 0 && (
            <p className="mt-2 text-kecil text-tinta-lembut">
              Foto terkunci karena kasus ini sudah pernah diperiksa AI. Anda tetap bisa menambah foto untuk periksa ulang.
            </p>
          )}
        </section>

        <PengunggahFoto kasusId={kasus.uuid} slotTersisa={kasus.slotFotoTersisa} />

        <div className="flex flex-wrap gap-3 border-t border-garis pt-4">
          <Link href={`/kasus/${kasus.uuid}`} className={buttonVariants({ size: "lg" })}>
            Buka ruang sidang
          </Link>
          <Link href="/kasus" className={buttonVariants({ variant: "outline", size: "lg" })}>
            Lihat semua kasus
          </Link>
        </div>
      </div>
      <SyaratKategori kategori={kasus.kategori} />
    </div>
  );
}
