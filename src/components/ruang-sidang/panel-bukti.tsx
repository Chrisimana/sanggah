"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { kelasKontrol } from "@/components/ui/input";
import { Ilustrasi } from "@/components/ilustrasi/ilustrasi";
import { Penanda } from "@/components/situs/penanda";
import { sudahTermuat } from "@/lib/nama-bukti";
import { PengunggahFoto } from "@/components/unggah/pengunggah-foto";
import { JENIS_FOTO_UNGGAH, LABEL_JENIS_FOTO, type Bukti, type JenisFoto, type Kasus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { formatRupiah, formatTanggal, formatWaktu } from "@/lib/waktu";
import { useSorot } from "./konteks-sorot";

/**
 * E6: ganti jenis dan hapus foto, hanya sebelum pemeriksaan AI pertama. Server memeriksa ulang kepemilikan dan kunci.
 * Dipakai di Ruang sidang dan di langkah foto /kasus/baru (route /api/bukti/[id] yang sama).
 */
export function UbahBukti({ b }: { b: Bukti }) {
  const router = useRouter();
  const id = useId();
  const [tanyaHapus, setTanyaHapus] = useState(false);
  const [sedang, setSedang] = useState(false);
  const [pesan, setPesan] = useState<string | null>(null);

  async function kirim(metode: "DELETE" | "PATCH", isi?: { jenis: JenisFoto }) {
    setSedang(true);
    setPesan(null);
    try {
      const r = await fetch(`/api/bukti/${b.uuid}`, {
        method: metode,
        headers: isi ? { "Content-Type": "application/json" } : undefined,
        body: isi ? JSON.stringify(isi) : undefined,
      });
      const j = (await r.json().catch(() => null)) as { ok?: boolean; pesan?: string } | null;
      if (!r.ok || !j?.ok) {
        setPesan(j?.pesan ?? "Perubahan belum tersimpan. Coba lagi.");
        setSedang(false);
        return;
      }
      setTanyaHapus(false);
      setSedang(false);
      router.refresh();
    } catch {
      setPesan("Server tidak bisa dihubungi. Coba lagi.");
      setSedang(false);
    }
  }

  return (
    <div className="mt-1.5 space-y-1.5">
      <div>
        <label htmlFor={`${id}-jenis`} className="text-kecil text-tinta-lembut">
          Jenis foto {b.id}
        </label>
        <select
          id={`${id}-jenis`}
          value={b.jenis}
          disabled={sedang}
          onChange={(e) => kirim("PATCH", { jenis: e.target.value as JenisFoto })}
          className={cn(kelasKontrol, "h-9 text-kecil")}
        >
          {JENIS_FOTO_UNGGAH.map((j) => (
            <option key={j} value={j}>
              {LABEL_JENIS_FOTO[j]}
            </option>
          ))}
        </select>
      </div>
      {!tanyaHapus ? (
        <Button
          type="button"
          size="sm"
          variant="tolak"
          disabled={sedang}
          onClick={() => setTanyaHapus(true)}
          aria-label={`Hapus foto ${b.id}`}
        >
          Hapus
        </Button>
      ) : (
        <div role="alertdialog" aria-labelledby={`${id}-tanya`} className="border-2 border-tinta bg-kertas p-2 text-kecil">
          <p id={`${id}-tanya`} className="font-bold">
            Hapus foto {b.id}?
          </p>
          <p className="mt-0.5">Berkas dihapus dari penyimpanan. Nomor {b.id} tidak dipakai lagi.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="tolak" disabled={sedang} onClick={() => kirim("DELETE")} autoFocus>
              {sedang ? "Menghapus…" : "Hapus foto"}
            </Button>
            <Button type="button" size="sm" variant="ghost" disabled={sedang} onClick={() => setTanyaHapus(false)}>
              Batal
            </Button>
          </div>
        </div>
      )}
      <p role="status" aria-live="polite" className="min-h-4 text-kecil font-bold text-lemah">
        {pesan}
      </p>
    </div>
  );
}

function KartuBukti({ b, utama, bisaUbah }: { b: Bukti; utama: boolean; bisaUbah: boolean }) {
  const { terpilih, pilih, rujukan } = useSorot();
  const labelPeran =
    b.peran === "syarat" ? "Bukti syarat" : b.peran === "pendukung" ? "Bukti pendukung" : LABEL_JENIS_FOTO[b.jenis];
  // Judul bawaan foto unggahan sama dengan jenisnya ("Foto packing"); jangan ditulis dua kali.
  const tampilPeran = !sudahTermuat(b.judul, labelPeran);
  // Keterangan foto unggahan sama dengan judulnya; kotak sorot hanya menampilkannya bila berisi hal baru.
  const tampilKeterangan = !sudahTermuat(b.judul, b.keterangan);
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
        {/* Penanda di atas foto, bukan menimpanya: tulisan penting di foto (misalnya di resi) tetap terlihat. */}
        <span className="flex items-start gap-2">
          <Penanda id={b.id} ukuran={utama ? "besar" : "sedang"} className="shrink-0" />
          <span className={cn("block font-bold leading-snug", utama ? "pt-2.5" : "pt-1")}>{b.judul}</span>
        </span>
        <span
          className={cn(
            "relative mt-1.5 block overflow-hidden border-[6px] border-kertas bg-kertas ring-1 ring-garis",
            aktif && "bukti-tersorot",
          )}
        >
          {b.url ? (
            // eslint-disable-next-line @next/next/no-img-element -- URL baca sementara dari bucket privat
            <img src={b.url} alt={b.keterangan} className="block aspect-[4/3] w-full bg-meja-gelap object-cover" />
          ) : b.ilustrasi ? (
            <Ilustrasi
              jenis={b.ilustrasi}
              label={b.keterangan}
              teksResi={b.teksResi}
              buram={b.kualitas === "Buram"}
              className="aspect-[4/3]"
            />
          ) : (
            <span className="flex aspect-[4/3] items-center justify-center bg-meja-gelap text-kecil">
              Foto tidak tersedia
            </span>
          )}
        </span>
        <span className="mt-1 flex flex-wrap gap-x-2 text-kecil text-tinta-lembut">
          {tampilPeran && <span>{labelPeran}</span>}
          {b.kualitas === "Buram" && <span className="font-bold text-perlu">Buram</span>}
          {b.sumber === "Pembeli" && <span>Dari pembeli</span>}
        </span>
      </button>
      {bisaUbah && b.uuid && <UbahBukti b={b} />}
      {aktif && (
        <div className="mt-2 border-l-4 border-penanda bg-penanda-muda px-2 py-1.5 text-kecil">
          {tampilKeterangan && <p>{b.keterangan}</p>}
          {daftarRujukan.length > 0 ? (
            <p className={cn(tampilKeterangan && "mt-1")}>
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
            <p className={cn(tampilKeterangan && "mt-1")}>Belum dirujuk oleh argumen mana pun.</p>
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

export function PanelBukti({ kasus, milikSaya }: { kasus: Kasus; milikSaya: boolean }) {
  const p = kasus.pesanan;
  return (
    <div className="space-y-[var(--spacing-blok)]">
      <section aria-labelledby="judul-bukti">
        <h3 id="judul-bukti" className="text-sedang">
          Foto bukti <span className="angka font-normal text-tinta-lembut">({kasus.bukti.length})</span>
        </h3>
        <p className="mt-1 text-kecil text-tinta-lembut">
          {kasus.contoh && kasus.jenisContoh !== "asli" ? "Ilustrasi pengganti foto. " : ""}
          Pilih foto atau nomor bukti untuk melihat argumen yang merujuknya.
        </p>
        {kasus.bukti.length === 0 ? (
          <p className="mt-3 border border-dashed border-garis-tegas p-4 text-kecil">
            Belum ada foto bukti.{milikSaya ? " Tambahkan foto di bawah." : ""}
          </p>
        ) : (
          <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-4">
            {kasus.bukti.map((b, i) => (
              <KartuBukti key={b.id} b={b} utama={i === 0} bisaUbah={milikSaya && !kasus.fotoTerkunci} />
            ))}
          </ul>
        )}
        {milikSaya && kasus.fotoTerkunci && kasus.bukti.length > 0 && (
          <p className="mt-3 text-kecil text-tinta-lembut">
            Foto terkunci karena kasus ini sudah pernah diperiksa AI. Anda tetap bisa menambah foto untuk periksa ulang.
          </p>
        )}
      </section>

      {milikSaya && (
        <PengunggahFoto kasusId={kasus.uuid} slotTersisa={kasus.slotFotoTersisa} />
      )}

      <details open className="group">
        <summary className="cursor-pointer list-none">
          <h3 className="inline text-sedang">
            Data pesanan
            {" "}
            <span aria-hidden className="ml-1 font-sans text-kecil font-normal text-tinta-lembut underline group-open:hidden">Tampilkan</span>{" "}
            <span aria-hidden className="ml-1 hidden font-sans text-kecil font-normal text-tinta-lembut underline group-open:inline">Lipat</span>
          </h3>
        </summary>
        <dl className="mt-2 text-kecil">
          <Baris label="Nomor pesanan" isi={kasus.nomorPesanan} />
          <Baris label="Produk" isi={p.varian ? `${p.produk} (${p.varian})` : p.produk} />
          <Baris label="Jumlah" isi={`${p.jumlah}`} />
          {p.harga !== null && <Baris label="Harga" isi={formatRupiah(p.harga)} />}
          {p.dikirim && <Baris label="Dikirim" isi={formatTanggal(p.dikirim)} />}
          {p.returDiajukan && <Baris label="Retur diajukan" isi={formatTanggal(p.returDiajukan)} />}
          {p.paketReturDiterima && (
            <Baris label="Paket retur tiba" isi={formatTanggal(p.paketReturDiterima)} />
          )}
          <Baris label="Alasan pembeli" isi={kasus.alasanPembeli} />
          <Baris label="Tuntutan" isi={p.tuntutan} />
          {(kasus.klaimSeller || !kasus.contoh) && (
            <Baris
              label="Klaim Anda"
              isi={
                kasus.klaimSeller ? (
                  `${kasus.klaimSeller} (pernyataan, bukan bukti)`
                ) : (
                  <span className="text-tinta-lembut">Tidak diisi</span>
                )
              }
            />
          )}
          <Baris label="Batas banding" isi={`${formatWaktu(kasus.batasBanding)} WIB`} />
        </dl>
      </details>

      <details className="group">
        <summary className="cursor-pointer list-none">
          <h3 className="inline text-sedang">
            Chat dengan pembeli <span className="angka font-normal text-tinta-lembut">({kasus.chat.length})</span>
            {" "}
            <span aria-hidden className="ml-1 font-sans text-kecil font-normal text-tinta-lembut underline group-open:hidden">Tampilkan</span>{" "}
            <span aria-hidden className="ml-1 hidden font-sans text-kecil font-normal text-tinta-lembut underline group-open:inline">Lipat</span>
          </h3>
        </summary>
        {kasus.chat.length === 0 && <p className="mt-2 text-kecil text-tinta-lembut">Tidak ada chat yang dicatat.</p>}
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
                {c.waktu && <span className="angka font-normal text-tinta-lembut">{formatWaktu(c.waktu)}</span>}
              </p>
              <p>{c.isi}</p>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}
