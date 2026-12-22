"use client";

import { Ilustrasi } from "@/components/ilustrasi/ilustrasi";
import { Penanda } from "@/components/situs/penanda";
import type { Bukti, Kasus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { formatRupiah, formatTanggal, formatWaktu } from "@/lib/waktu";
import { useSorot } from "./konteks-sorot";

function KartuBukti({ b, utama }: { b: Bukti; utama: boolean }) {
  const { terpilih, pilih, rujukan } = useSorot();
  const aktif = terpilih === b.id;
  const daftarRujukan = rujukan[b.id] ?? [];
  return (
    <li className={cn(utama && "col-span-2")} id={`bukti-${b.id}`}>
      <button
        type="button"
        onClick={() => pilih(b.id)}
        aria-pressed={aktif}
        className="block w-full text-left"
      >
        <span className="sr-only">Sorot bukti {b.id}. </span>
        <span
          className={cn(
            "relative block overflow-hidden border-[6px] border-kertas bg-kertas ring-1 ring-garis",
            aktif && "bukti-tersorot",
          )}
        >
          <Ilustrasi
            jenis={b.ilustrasi}
            label={b.keterangan}
            teksResi={b.teksResi}
            buram={b.kualitas === "Buram"}
            className="aspect-[4/3]"
          />
          <Penanda id={b.id} ukuran={utama ? "besar" : "sedang"} className="absolute top-1.5 left-1.5" />
        </span>
        <span className="mt-1.5 block font-bold leading-snug">{b.judul}</span>
        <span className="mt-0.5 flex flex-wrap gap-x-2 text-kecil text-tinta-lembut">
          <span>{b.peran === "syarat" ? "Bukti syarat" : "Bukti pendukung"}</span>
          {b.kualitas === "Buram" && <span className="font-bold text-perlu">Buram</span>}
          {b.sumber === "Pembeli" && <span>Dari pembeli</span>}
        </span>
      </button>
      {aktif && (
        <div className="mt-2 border-l-4 border-penanda bg-penanda-muda px-2 py-1.5 text-kecil">
          <p>{b.keterangan}</p>
          {daftarRujukan.length > 0 ? (
            <p className="mt-1">
              <span className="font-bold">Dirujuk oleh: </span>
              {daftarRujukan.map((r, i) => (
                <span key={r.target + i}>
                  {i > 0 && ", "}
                  <a href={`#${r.target}`} className="underline">
                    {r.label}
                  </a>
                </span>
              ))}
            </p>
          ) : (
            <p className="mt-1">Belum dirujuk oleh argumen mana pun.</p>
          )}
        </div>
      )}
    </li>
  );
}

function Baris({ label, isi }: { label: string; isi: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[8.5rem_1fr] gap-2 border-t border-garis py-1.5 first:border-t-0">
      <dt className="text-tinta-lembut">{label}</dt>
      <dd className="angka">{isi}</dd>
    </div>
  );
}

export function PanelBukti({ kasus }: { kasus: Kasus }) {
  const p = kasus.pesanan;
  return (
    <div className="space-y-[var(--spacing-blok)]">
      <section aria-labelledby="judul-bukti">
        <h3 id="judul-bukti" className="text-sedang">
          Foto bukti <span className="angka font-normal text-tinta-lembut">({kasus.bukti.length})</span>
        </h3>
        <p className="mt-1 text-kecil text-tinta-lembut">
          Ilustrasi pengganti foto. Pilih foto atau nomor bukti untuk melihat argumen yang merujuknya.
        </p>
        <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-4">
          {kasus.bukti.map((b, i) => (
            <KartuBukti key={b.id} b={b} utama={i === 0} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="judul-pesanan">
        <h3 id="judul-pesanan" className="text-sedang">Data pesanan</h3>
        <dl className="mt-2 text-kecil">
          <Baris label="Nomor pesanan" isi={kasus.nomorPesanan} />
          <Baris label="Produk" isi={`${p.produk} (${p.varian})`} />
          <Baris label="Jumlah" isi={`${p.jumlah}`} />
          <Baris label="Harga" isi={formatRupiah(p.harga)} />
          <Baris label="Dikirim" isi={formatTanggal(p.dikirim)} />
          <Baris label="Retur diajukan" isi={formatTanggal(p.returDiajukan)} />
          {p.paketReturDiterima && (
            <Baris label="Paket retur tiba" isi={formatTanggal(p.paketReturDiterima)} />
          )}
          <Baris label="Alasan pembeli" isi={kasus.alasanPembeli} />
          <Baris label="Tuntutan" isi={p.tuntutan} />
        </dl>
      </section>

      <section aria-labelledby="judul-chat">
        <h3 id="judul-chat" className="text-sedang">Chat dengan pembeli</h3>
        <ol className="mt-2 space-y-2 text-kecil">
          {kasus.chat.map((c, i) => (
            <li
              key={i}
              className={cn(
                "max-w-[92%] px-2.5 py-1.5",
                c.dari === "Pembeli" ? "bg-meja" : "ml-auto bg-meja-gelap",
              )}
            >
              <p className="font-bold">
                {c.dari}{" "}
                <span className="angka font-normal text-tinta-lembut">{formatWaktu(c.waktu)}</span>
              </p>
              <p>{c.isi}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
