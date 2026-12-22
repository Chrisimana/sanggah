"use client";

import Link from "next/link";
import { useId, useState, useTransition } from "react";
import { TriangleAlert } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input, kelasKontrol } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PengunggahFoto } from "@/components/unggah/pengunggah-foto";
import {
  ATURAN_SHOPEE,
  CATATAN_FOTO_PACKING,
  CATATAN_PERLU_DICEK_ULANG,
  CONTOH_ALASAN_PEMBELI,
  CONTOH_KLAIM_SELLER,
  DAFTAR_KATEGORI,
} from "@/data/aturan-shopee";
import { buatKasus, type HasilBuatKasus } from "@/lib/server/aksi-kasus";
import type { KategoriRetur } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Pesan {
  kunci: number;
  dari: "pembeli" | "seller";
  isi: string;
}

function Isian({
  id,
  label,
  galat,
  bantuan,
  children,
}: {
  id: string;
  label: React.ReactNode;
  galat?: string;
  bantuan?: string;
  children: React.ReactNode;
}) {
  // Tiga baris subgrid (label, kotak, galat): di dalam grid, kotak satu baris selalu sejajar walau label
  // salah satunya dua baris, dan galat hanya menambah tinggi baris di bawah kotak. Di luar grid,
  // subgrid jatuh ke grid biasa.
  return (
    <div className="row-span-3 grid grid-rows-subgrid gap-y-1">
      <div className="self-end">
        <Label htmlFor={id}>{label}</Label>
        {bantuan && (
          <p id={`${id}-bantuan`} className="text-kecil text-tinta-lembut">
            {bantuan}
          </p>
        )}
      </div>
      <div>{children}</div>
      {galat && (
        <p id={`${id}-galat`} className="text-kecil font-bold text-lemah">
          {galat}
        </p>
      )}
    </div>
  );
}

export function FormulirKasus({ sisaKuota }: { sisaKuota: number }) {
  const id = useId();
  const [kategori, setKategori] = useState<KategoriRetur>("tidak-lengkap");
  const [chat, setChat] = useState<Pesan[]>([{ kunci: 0, dari: "pembeli", isi: "" }]);
  const [hasil, setHasil] = useState<HasilBuatKasus | null>(null);
  const [sedang, mulai] = useTransition();
  const g = hasil && !hasil.ok ? (hasil.galatIsian ?? {}) : {};
  const attr = (nama: string) => ({
    id: `${id}-${nama}`,
    name: nama,
    "aria-invalid": g[nama] ? true : undefined,
    "aria-describedby": g[nama] ? `${id}-${nama}-galat` : undefined,
  });

  if (hasil?.ok) {
    const kasusId = hasil.data.id;
    return (
      <div className="mt-6 grid gap-6 md:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="lembar space-y-5 p-[var(--spacing-panel)]">
          <p role="status" className="border-l-4 border-kuat bg-kuat-muda px-3 py-2 font-bold text-kuat">
            Kasus tersimpan. Status: Menunggu pemeriksaan.
          </p>
          <PengunggahFoto kasusId={kasusId} slotTersisa={6} />
          <div className="flex flex-wrap gap-3 border-t border-garis pt-4">
            <Link href={`/kasus/${kasusId}`} className={buttonVariants({ size: "lg" })}>
              Buka ruang sidang
            </Link>
            <Link href="/kasus" className={buttonVariants({ variant: "outline", size: "lg" })}>
              Lihat semua kasus
            </Link>
          </div>
        </div>
        <SyaratKategori kategori={kategori} />
      </div>
    );
  }

  if (sisaKuota <= 0) {
    return (
      <div className="lembar mt-6 p-[var(--spacing-panel)]">
        <p className="font-bold">Batas 5 kasus baru untuk sesi ini sudah tercapai.</p>
        <p className="mt-1 text-tinta-lembut">Anda tetap bisa membuka kasus contoh dan kasus yang sudah Anda buat.</p>
        <Link href="/kasus" className={cn(buttonVariants({ variant: "outline" }), "mt-4")}>
          Lihat daftar kasus
        </Link>
      </div>
    );
  }

  return (
    <form
      className="mt-6 grid gap-6 md:grid-cols-[minmax(0,1fr)_18rem]"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        data.set("chat", JSON.stringify(chat.filter((c) => c.isi.trim()).map(({ dari, isi }) => ({ dari, isi }))));
        mulai(async () => {
          try {
            setHasil(await buatKasus(null, data));
          } catch {
            setHasil({ ok: false, pesan: "Koneksi ke server terputus. Periksa internet lalu coba lagi." });
          }
        });
      }}
    >
      <div className="lembar space-y-6 p-[var(--spacing-panel)]">
        <p role="note" className="flex gap-2 border-l-4 border-lemah bg-lemah-muda px-3 py-2 font-bold text-lemah">
          <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          Jangan unggah data asli pembeli.
        </p>
        <p className="text-kecil text-tinta-lembut">
          Anda masih bisa membuat <strong className="angka text-tinta">{sisaKuota}</strong> kasus baru di sesi ini.
        </p>

        <fieldset className="space-y-4">
          <legend className="cap text-sedang">Pesanan</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Isian id={`${id}-nomorPesanan`} label="Nomor pesanan" galat={g.nomorPesanan}>
              <Input {...attr("nomorPesanan")} placeholder="SIM-2612-0001" autoComplete="off" maxLength={40} />
            </Isian>
            <Isian id={`${id}-produk`} label="Nama produk" galat={g.produk}>
              <Input {...attr("produk")} placeholder="Botol minum baja 750 ml" maxLength={120} />
            </Isian>
            <Isian id={`${id}-varian`} label="Varian (opsional)" galat={g.varian}>
              <Input {...attr("varian")} placeholder="Hijau, ukuran 41" maxLength={80} />
            </Isian>
            <Isian id={`${id}-dikirim`} label="Tanggal dikirim (opsional)" galat={g.dikirim}>
              <Input {...attr("dikirim")} type="date" />
            </Isian>
            <Isian id={`${id}-jumlah`} label="Jumlah" galat={g.jumlah}>
              <Input {...attr("jumlah")} type="number" inputMode="numeric" min={1} max={999} defaultValue={1} />
            </Isian>
            <Isian
              id={`${id}-harga`}
              label={
                <>
                  Harga<span className="sr-only"> dalam rupiah</span> (opsional)
                </>
              }
              galat={g.harga}
            >
              <div className="relative">
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-tinta-lembut"
                >
                  Rp
                </span>
                <Input {...attr("harga")} type="number" inputMode="numeric" min={0} className="pl-10" />
              </div>
            </Isian>
          </div>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="cap text-sedang">Klaim pembeli</legend>
          <Isian id={`${id}-kategori`} label="Kategori retur" galat={g.kategori}>
            <select
              {...attr("kategori")}
              value={kategori}
              onChange={(e) => setKategori(e.target.value as KategoriRetur)}
              className={cn(kelasKontrol, "h-11")}
            >
              {DAFTAR_KATEGORI.map((k) => (
                <option key={k.kategori} value={k.kategori}>
                  {k.judul}
                </option>
              ))}
            </select>
          </Isian>
          <Isian
            id={`${id}-alasanPembeli`}
            label="Alasan retur dari pembeli"
            bantuan={`Apa yang ditulis PEMBELI saat mengajukan retur. Contoh: ${CONTOH_ALASAN_PEMBELI[kategori]}`}
            galat={g.alasanPembeli}
          >
            <Textarea
              {...attr("alasanPembeli")}
              maxLength={500}
              placeholder="Tulis ulang dengan kata-kata sendiri, tanpa nama atau alamat pembeli."
              aria-describedby={[`${id}-alasanPembeli-bantuan`, g.alasanPembeli ? `${id}-alasanPembeli-galat` : null].filter(Boolean).join(" ")}
            />
          </Isian>
          <Isian id={`${id}-tuntutan`} label="Tuntutan pembeli" galat={g.tuntutan}>
            <Input {...attr("tuntutan")} maxLength={200} placeholder="Pengembalian barang dan dana penuh" />
          </Isian>
          <div className="grid gap-4 sm:grid-cols-2">
            <Isian id={`${id}-returDiajukan`} label="Retur diajukan (opsional)" galat={g.returDiajukan}>
              <Input {...attr("returDiajukan")} type="date" />
            </Isian>
            <Isian id={`${id}-paketReturDiterima`} label="Paket retur diterima (opsional)" galat={g.paketReturDiterima}>
              <Input {...attr("paketReturDiterima")} type="date" />
            </Isian>
          </div>
          <Isian
            id={`${id}-batasBanding`}
            label="Batas waktu banding (WIB)"
            bantuan="Salin dari Seller Centre. Sanggah tidak menghitung tenggat resmi."
            galat={g.batasBanding}
          >
            <Input {...attr("batasBanding")} type="datetime-local" required />
          </Isian>
        </fieldset>

        <fieldset className="space-y-4">
          <legend className="cap text-sedang">Klaim Anda sebagai seller</legend>
          <Isian
            id={`${id}-klaimSeller`}
            label="Klaim Anda (opsional)"
            bantuan={`Versi ANDA sebagai seller, bukan alasan pembeli: apa yang menurut Anda terjadi. Satu kalimat pendek. Agen membacanya sebagai pernyataan, bukan bukti. Contoh: ${CONTOH_KLAIM_SELLER[kategori]}`}
            galat={g.klaimSeller}
          >
            <Input
              {...attr("klaimSeller")}
              maxLength={200}
              placeholder="Boleh dikosongkan"
              aria-describedby={[`${id}-klaimSeller-bantuan`, g.klaimSeller ? `${id}-klaimSeller-galat` : null].filter(Boolean).join(" ")}
            />
          </Isian>
        </fieldset>

        <fieldset className="space-y-3">
          <legend className="cap text-sedang">Chat dengan pembeli (opsional)</legend>
          {g.chat && <p className="text-kecil font-bold text-lemah">{g.chat}</p>}
          {chat.map((c, i) => (
            <div key={c.kunci} className="grid gap-2 border-t border-garis pt-3 first:border-t-0 sm:grid-cols-[9rem_minmax(0,1fr)_auto]">
              <div>
                <Label htmlFor={`${id}-chat-dari-${c.kunci}`} className="text-kecil">
                  Pengirim pesan {i + 1}
                </Label>
                <select
                  id={`${id}-chat-dari-${c.kunci}`}
                  value={c.dari}
                  onChange={(e) =>
                    setChat((l) => l.map((x) => (x.kunci === c.kunci ? { ...x, dari: e.target.value as Pesan["dari"] } : x)))
                  }
                  className={cn(kelasKontrol, "mt-1 h-11")}
                >
                  <option value="pembeli">Pembeli</option>
                  <option value="seller">Seller</option>
                </select>
              </div>
              <div>
                <Label htmlFor={`${id}-chat-isi-${c.kunci}`} className="text-kecil">
                  Isi pesan {i + 1}
                </Label>
                <Textarea
                  id={`${id}-chat-isi-${c.kunci}`}
                  value={c.isi}
                  maxLength={500}
                  onChange={(e) => setChat((l) => l.map((x) => (x.kunci === c.kunci ? { ...x, isi: e.target.value } : x)))}
                  className="mt-1 min-h-16"
                />
              </div>
              <div className="self-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setChat((l) => l.filter((x) => x.kunci !== c.kunci))}
                  aria-label={`Hapus pesan ${i + 1}`}
                >
                  Hapus
                </Button>
              </div>
            </div>
          ))}
          {chat.length < 20 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setChat((l) => [...l, { kunci: Date.now(), dari: "pembeli", isi: "" }])}
            >
              Tambah pesan
            </Button>
          )}
        </fieldset>

        <div className="space-y-3 border-t border-garis pt-4">
          <div>
            <label className="flex items-start gap-3 font-bold">
              <input
                type="checkbox"
                name="konfirmasiSimulasi"
                value="ya"
                required
                aria-invalid={g.konfirmasiSimulasi ? true : undefined}
                aria-describedby={g.konfirmasiSimulasi ? `${id}-konfirmasi-galat` : undefined}
                className="mt-1 size-5 shrink-0 accent-tinta"
              />
              Data dan foto ini simulasi, bukan data asli pembeli.
            </label>
            {g.konfirmasiSimulasi && (
              <p id={`${id}-konfirmasi-galat`} className="mt-1 text-kecil font-bold text-lemah">
                {g.konfirmasiSimulasi}
              </p>
            )}
          </div>
          <Button type="submit" size="lg" disabled={sedang}>
            {sedang ? "Menyimpan…" : "Simpan kasus"}
          </Button>
          <p role="status" aria-live="polite" className="min-h-5 text-kecil font-bold text-lemah">
            {sedang ? "" : hasil && !hasil.ok ? hasil.pesan : ""}
          </p>
          <p className="text-kecil text-tinta-lembut">Foto bukti ditambahkan setelah kasus tersimpan.</p>
        </div>
      </div>

      <SyaratKategori kategori={kategori} judulId={`${id}-syarat`} />
    </form>
  );
}

function SyaratKategori({
  kategori,
  judulId = "syarat-kategori",
}: {
  kategori: KategoriRetur;
  judulId?: string;
}) {
  const aturan = ATURAN_SHOPEE[kategori];
  return (
    <aside aria-labelledby={judulId} className="self-start border-l-4 border-tinta pl-4">
      <h2 id={judulId} className="cap text-sedang">Syarat untuk kategori ini</h2>
      <p className="mt-1 font-bold">{aturan.judul}</p>
      <ul className="mt-2 list-disc space-y-1 pl-5">
        {aturan.syarat.map((s) => (
          <li key={s.id}>{s.nama}</li>
        ))}
      </ul>
      {aturan.perluDicekUlang && (
        <p className="mt-3 border-l-4 border-perlu bg-perlu-muda px-3 py-2 text-kecil">
          <strong>Perlu dicek ulang.</strong> {CATATAN_PERLU_DICEK_ULANG}
        </p>
      )}
      <p className="mt-3 text-kecil text-tinta-lembut">{CATATAN_FOTO_PACKING}</p>
    </aside>
  );
}
