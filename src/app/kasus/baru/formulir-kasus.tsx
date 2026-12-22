"use client";

import { useId, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, kelasKontrol } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Penanda } from "@/components/situs/penanda";
import {
  ATURAN_SHOPEE,
  CATATAN_FOTO_PACKING,
  CATATAN_PERLU_DICEK_ULANG,
  DAFTAR_KATEGORI,
} from "@/data/aturan-shopee";
import type { IdBukti, KategoriRetur } from "@/lib/types";
import { cn } from "@/lib/utils";

export function FormulirKasus() {
  const [kategori, setKategori] = useState<KategoriRetur>("tidak-lengkap");
  const [berkas, setBerkas] = useState<string[]>([]);
  const [terkirim, setTerkirim] = useState(false);
  const id = useId();
  const aturan = ATURAN_SHOPEE[kategori];

  return (
    <form
      className="mt-6 grid gap-6 md:grid-cols-[minmax(0,1fr)_18rem]"
      onSubmit={(e) => {
        e.preventDefault();
        setTerkirim(true);
      }}
    >
      <div className="lembar space-y-5 p-[var(--spacing-panel)]">
        <p
          role="note"
          className="flex gap-2 border-l-4 border-lemah bg-lemah-muda px-3 py-2 font-bold text-lemah"
        >
          <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0" />
          Jangan unggah data asli pembeli.
        </p>

        <fieldset className="space-y-4">
          <legend className="cap text-sedang">Data pesanan</legend>
          <div>
            <Label htmlFor={`${id}-pesanan`}>Nomor pesanan</Label>
            <Input id={`${id}-pesanan`} name="nomorPesanan" placeholder="SIM-2612-0001" className="mt-1" autoComplete="off" />
          </div>
          <div>
            <Label htmlFor={`${id}-produk`}>Nama produk</Label>
            <Input id={`${id}-produk`} name="produk" placeholder="Botol minum baja 750 ml" className="mt-1" />
          </div>
          <div>
            <Label htmlFor={`${id}-kategori`}>Kategori retur</Label>
            <select
              id={`${id}-kategori`}
              name="kategori"
              value={kategori}
              onChange={(e) => setKategori(e.target.value as KategoriRetur)}
              className={cn(kelasKontrol, "mt-1 h-11")}
            >
              {DAFTAR_KATEGORI.map((k) => (
                <option key={k.kategori} value={k.kategori}>
                  {k.judul}
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor={`${id}-alasan`}>Alasan retur dari pembeli</Label>
            <Textarea
              id={`${id}-alasan`}
              name="alasan"
              className="mt-1"
              placeholder="Tulis ulang dengan kata-kata sendiri, tanpa nama atau alamat pembeli."
            />
          </div>
        </fieldset>

        <fieldset className="space-y-2">
          <legend className="cap text-sedang">Foto bukti</legend>
          <Label htmlFor={`${id}-foto`}>Pilih foto</Label>
          <p id={`${id}-foto-bantuan`} className="text-kecil text-tinta-lembut">
            Setiap foto akan diberi nomor bukti B1, B2, dan seterusnya. Foto tidak diunggah ke mana pun.
          </p>
          <input
            id={`${id}-foto`}
            type="file"
            accept="image/*"
            multiple
            aria-describedby={`${id}-foto-bantuan`}
            onChange={(e) => setBerkas(Array.from(e.target.files ?? []).map((f) => f.name))}
            className="block w-full text-kecil file:mr-3 file:h-10 file:cursor-pointer file:rounded-[var(--radius-kontrol)] file:border file:border-tinta file:bg-kertas file:px-4 file:font-bold file:text-tinta"
          />
          {berkas.length > 0 && (
            <ul className="mt-2 space-y-1.5" aria-label="Foto yang dipilih">
              {berkas.map((nama, i) => (
                <li key={`${nama}-${i}`} className="flex items-center gap-2 text-kecil">
                  <Penanda id={`B${i + 1}` as IdBukti} ukuran="kecil" />
                  <span className="truncate">{nama}</span>
                </li>
              ))}
            </ul>
          )}
        </fieldset>

        <div className="border-t border-garis pt-4">
          <Button type="submit" size="lg">Periksa bukti</Button>
          <p role="status" aria-live="polite" className="mt-2 text-kecil font-bold">
            {terkirim &&
              "Formulir ini hanya tampilan. Tidak ada data yang dikirim atau disimpan. Buka kasus simulasi di halaman Kasus untuk melihat hasil pemeriksaan."}
          </p>
        </div>
      </div>

      <aside aria-labelledby={`${id}-syarat`} className="self-start border-l-4 border-tinta pl-4">
        <h2 id={`${id}-syarat`} className="cap text-sedang">Syarat untuk kategori ini</h2>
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
    </form>
  );
}
