"use client";

import { useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { kelasKontrol } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Penanda } from "@/components/situs/penanda";
import { JENIS_FOTO_UNGGAH, LABEL_JENIS_FOTO, type IdBukti } from "@/lib/types";
import { cn } from "@/lib/utils";
import { GalatFoto, type HasilFoto } from "./kecilkan-foto";
import { PenutupFoto } from "./penutup-foto";

type JenisUnggah = (typeof JENIS_FOTO_UNGGAH)[number];
type Tahap = "antre" | "mengunggah" | "memeriksa" | "sah" | "gagal";

/** Item hanya memegang hasil yang sudah ditutup; nama berkas asli tidak disimpan, ditampilkan, atau dikirim. */
interface Item {
  kunci: string;
  jenis: JenisUnggah;
  hasil: HasilFoto;
  pratinjau: string;
  tahap: Tahap;
  pesan?: string;
  kode?: IdBukti;
}

const LABEL_TAHAP: Record<Tahap, string> = {
  antre: "Menunggu giliran",
  mengunggah: "Mengunggah…",
  memeriksa: "Memeriksa berkas…",
  sah: "Sah",
  gagal: "Gagal",
};

async function kirimJson<T>(url: string, isi?: unknown): Promise<T> {
  let r: Response;
  try {
    r = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: isi === undefined ? undefined : JSON.stringify(isi),
    });
  } catch {
    throw new GalatFoto("Koneksi terputus. Periksa internet lalu coba lagi.");
  }
  const data = (await r.json().catch(() => null)) as { ok?: boolean; pesan?: string } | null;
  if (!r.ok || !data?.ok) throw new GalatFoto(data?.pesan ?? "Server tidak bisa memproses foto. Coba lagi.");
  return data as T;
}

/**
 * Unggah foto bukti satu per satu, agar nomor B mengikuti urutan unggah. Setiap foto melewati alat penutup
 * (PenutupFoto) dulu; yang diunggah hanya hasil yang sudah ditutup dan dikecilkan.
 */
export function PengunggahFoto({ kasusId, slotTersisa }: { kasusId: string; slotTersisa: number }) {
  const router = useRouter();
  const id = useId();
  // Tanpa pilihan bawaan: seller harus memilih jenis untuk setiap foto, agar foto packing tidak tercatat sebagai barang retur.
  const [jenis, setJenis] = useState<JenisUnggah | "">("");
  const [daftar, setDaftar] = useState<Item[]>([]);
  const [sibuk, setSibuk] = useState(false);
  const [tersimpan, setTersimpan] = useState<string | null>(null);
  const [disunting, setDisunting] = useState<{ berkas: File; jenis: JenisUnggah } | null>(null);
  const masukan = useRef<HTMLInputElement>(null);

  const dipakai = daftar.filter((i) => i.tahap !== "gagal" && i.tahap !== "sah").length;
  const sisa = Math.max(0, slotTersisa - dipakai);

  const ubah = (kunci: string, sebagian: Partial<Item>) =>
    setDaftar((lama) => lama.map((i) => (i.kunci === kunci ? { ...i, ...sebagian } : i)));

  async function proses(item: Item) {
    let buktiId: string | null = null;
    try {
      const hasil = item.hasil;
      ubah(item.kunci, { tahap: "mengunggah", pesan: undefined });
      const slot = await kirimJson<{ buktiId: string; url: string; tipeKonten: string }>(
        `/api/kasus/${kasusId}/unggah`,
        { jenis: item.jenis, tipeKonten: hasil.tipe, ukuran: hasil.blob.size },
      );
      buktiId = slot.buktiId;
      let put: Response;
      try {
        put = await fetch(slot.url, { method: "PUT", headers: { "Content-Type": slot.tipeKonten }, body: hasil.blob });
      } catch {
        throw new GalatFoto("Unggah ke penyimpanan terputus. Coba lagi.");
      }
      if (!put.ok) throw new GalatFoto(`Penyimpanan menolak unggahan (kode ${put.status}). Coba lagi.`);
      ubah(item.kunci, { tahap: "memeriksa" });
      const sah = await kirimJson<{ kode: IdBukti }>(`/api/bukti/${slot.buktiId}/konfirmasi`);
      buktiId = null;
      // Foto sah tampil di daftar foto dari server (dengan Hapus dan Ganti jenis), jadi keluar dari daftar proses ini.
      setDaftar((lama) => lama.filter((i) => i.kunci !== item.kunci));
      URL.revokeObjectURL(item.pratinjau);
      setTersimpan(`Foto ${sah.kode} tersimpan.`);
      // Setelah satu foto terunggah, pilihan kembali ke "Pilih jenis foto".
      setJenis("");
      router.refresh();
    } catch (e) {
      if (buktiId) await fetch(`/api/bukti/${buktiId}/batal`, { method: "POST" }).catch(() => {});
      ubah(item.kunci, {
        tahap: "gagal",
        pesan: e instanceof GalatFoto ? e.message : "Foto gagal diproses. Coba lagi.",
      });
    }
  }

  async function jalankan(antrean: Item[]) {
    setSibuk(true);
    for (const item of antrean) await proses(item);
    setSibuk(false);
  }

  function pilih(files: FileList | null) {
    const berkas = files?.[0];
    if (masukan.current) masukan.current.value = "";
    if (!berkas || !jenis || sisa < 1) return;
    setTersimpan(null);
    setDisunting({ berkas, jenis });
  }

  function siap(hasil: HasilFoto) {
    if (!disunting) return;
    const item: Item = {
      kunci: `${Date.now()}`,
      jenis: disunting.jenis,
      hasil,
      pratinjau: URL.createObjectURL(hasil.blob),
      tahap: "antre",
    };
    setDisunting(null);
    setDaftar((lama) => [...lama, item]);
    void jalankan([item]);
  }

  return (
    <section aria-labelledby={`${id}-judul`} className="@container space-y-3">
      <h3 id={`${id}-judul`} className="text-sedang">Tambah foto bukti</h3>
      <p className="text-kecil text-tinta-lembut">
        Sebelum diunggah, Anda menutup data pribadi di foto. Foto lalu dikecilkan di browser (maks 1600 px, di
        bawah 2 MB) tanpa metadata seperti lokasi. Foto asli dan nama berkasnya tidak dikirim. Sisa slot: <strong className="angka text-tinta">{sisa}</strong> dari 6.
      </p>
      <p className="border-l-4 border-lemah bg-lemah-muda px-3 py-1.5 text-kecil font-bold text-lemah">
        Jangan unggah data pribadi pembeli. Tutup nama, alamat, nomor telepon, dan barcode di foto.
      </p>
      <p role="status" aria-live="polite" className="min-h-5 text-kecil font-bold text-kuat">
        {tersimpan}
      </p>
      {sisa > 0 ? (
        <div className="space-y-2">
          <div className="grid gap-3 @md:grid-cols-[minmax(0,12rem)_minmax(0,1fr)] @md:items-end">
            <div>
              <Label htmlFor={`${id}-jenis`}>Jenis foto</Label>
              <select
                id={`${id}-jenis`}
                value={jenis}
                onChange={(e) => setJenis(e.target.value as JenisUnggah | "")}
                className={cn(kelasKontrol, "mt-1 h-11", !jenis && "text-tinta-lembut")}
                disabled={sibuk}
                aria-describedby={`${id}-jenis-bantuan`}
              >
                <option value="" disabled>
                  Pilih jenis foto
                </option>
                {JENIS_FOTO_UNGGAH.map((j) => (
                  <option key={j} value={j}>
                    {LABEL_JENIS_FOTO[j]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              {/* Input file bawaan disembunyikan: teks "Tidak ada file yang dipilih" dari browser terpotong di kolom sempit. */}
              <input
                ref={masukan}
                id={`${id}-berkas`}
                type="file"
                accept="image/*"
                tabIndex={-1}
                aria-hidden
                disabled={sibuk || !jenis || !!disunting}
                onChange={(e) => pilih(e.target.files)}
                className="sr-only"
              />
              <Button
                id={`${id}-tombol`}
                type="button"
                variant="outline"
                className="h-11 w-full @md:w-auto"
                disabled={sibuk || !jenis || !!disunting}
                aria-describedby={`${id}-jenis-bantuan`}
                onClick={() => masukan.current?.click()}
              >
                {sibuk ? "Mengunggah…" : "Pilih foto"}
              </Button>
            </div>
          </div>
          <p className="text-kecil">
            <Link href="/privasi" className="underline underline-offset-2">
              Bagaimana foto disimpan
            </Link>
          </p>
          <p id={`${id}-jenis-bantuan`} className="text-kecil text-tinta-lembut">
            {jenis
              ? jenis === "label_resi"
                ? "Foto label resi tertutup seluruhnya; buka bagian nomor resi saja."
                : `Foto berikutnya dicatat sebagai ${LABEL_JENIS_FOTO[jenis].toLowerCase()}.`
              : "Pilih jenis foto dulu. Tombol pilih foto aktif setelah jenis dipilih."}
          </p>
        </div>
      ) : (
        <p className="font-bold">Batas 6 foto untuk kasus ini sudah tercapai.</p>
      )}

      {daftar.length > 0 && (
        <ul className="space-y-2" aria-label="Foto yang diproses" aria-live="polite">
          {daftar.map((i) => (
            <li key={i.kunci} className="flex items-start gap-3 border-t border-garis pt-2 first:border-t-0">
              {/* eslint-disable-next-line @next/next/no-img-element -- pratinjau lokal (blob:), bukan aset situs */}
              <img src={i.pratinjau} alt="" className="h-12 w-16 shrink-0 object-cover ring-1 ring-garis" />
              <div className="min-w-0 flex-1 text-kecil">
                <p className="font-bold">Foto baru: {LABEL_JENIS_FOTO[i.jenis].toLowerCase()}</p>
                <p className={cn("font-bold", i.tahap === "gagal" ? "text-lemah" : "text-tinta")}>
                  {i.tahap === "sah" && i.kode ? (
                    <span className="inline-flex items-center gap-1.5">
                      Sah sebagai <Penanda id={i.kode} ukuran="kecil" />
                    </span>
                  ) : (
                    LABEL_TAHAP[i.tahap]
                  )}
                  {i.pesan && <span className="block font-normal">{i.pesan}</span>}
                </p>
              </div>
              {i.tahap === "gagal" && (
                <Button size="sm" variant="outline" disabled={sibuk || sisa < 1} onClick={() => void jalankan([i])}>
                  Coba lagi
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {disunting && (
        <PenutupFoto
          key={`${disunting.berkas.lastModified}-${disunting.berkas.size}`}
          berkas={disunting.berkas}
          jenis={disunting.jenis}
          onBatal={() => setDisunting(null)}
          onSiap={siap}
        />
      )}
    </section>
  );
}
