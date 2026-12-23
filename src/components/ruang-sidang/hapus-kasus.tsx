"use client";

import { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

/**
 * "Hapus kasus ini sekarang" untuk kasus milik sendiri. Dua langkah: tombol lalu konfirmasi.
 * Data yang sudah dikirim ke layanan AI Google tidak bisa ditarik kembali; itu disebut di konfirmasi.
 */
export function HapusKasus({ kasusId, berjalan }: { kasusId: string; berjalan: boolean }) {
  const id = useId();
  const router = useRouter();
  const [tanya, setTanya] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState<string | null>(null);

  async function hapus() {
    setSibuk(true);
    setGalat(null);
    try {
      const r = await fetch(`/api/kasus/${kasusId}`, { method: "DELETE" });
      const data = (await r.json().catch(() => null)) as { ok?: boolean; pesan?: string } | null;
      if (!r.ok || !data?.ok) throw new Error(data?.pesan ?? "Kasus gagal dihapus. Coba lagi.");
      router.replace("/kasus?dihapus=1");
      router.refresh();
    } catch (e) {
      setGalat(e instanceof Error ? e.message : "Kasus gagal dihapus. Coba lagi.");
      setSibuk(false);
    }
  }

  return (
    <section aria-labelledby={`${id}-judul`} className="mt-8 border-t border-garis pt-4 text-kecil">
      <h2 id={`${id}-judul`} className="font-bold">Hapus kasus</h2>
      <p className="mt-1 max-w-prose text-tinta-lembut">
        Kasus ini otomatis tidak bisa dibuka lagi setelah 24 jam. Anda juga bisa menghapusnya sekarang beserta semua foto,
        hasil pemeriksaan, dan catatannya.
      </p>
      {!tanya ? (
        <Button
          type="button"
          variant="outline"
          className="mt-2"
          disabled={berjalan}
          aria-describedby={berjalan ? `${id}-berjalan` : undefined}
          onClick={() => setTanya(true)}
        >
          Hapus kasus ini sekarang
        </Button>
      ) : (
        <div role="group" aria-labelledby={`${id}-tanya`} className="mt-2 max-w-prose border-l-4 border-lemah bg-lemah-muda px-3 py-2">
          <p id={`${id}-tanya`} className="font-bold text-lemah">
            Hapus permanen? Kasus tidak bisa dikembalikan. Data yang sudah dikirim ke layanan AI Google saat pemeriksaan
            tidak ikut tertarik kembali.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" variant="tolak" disabled={sibuk} onClick={() => void hapus()}>
              {sibuk ? "Menghapus…" : "Ya, hapus permanen"}
            </Button>
            <Button type="button" variant="outline" disabled={sibuk} onClick={() => setTanya(false)} autoFocus>
              Batal
            </Button>
          </div>
        </div>
      )}
      {berjalan && (
        <p id={`${id}-berjalan`} className="mt-1 text-tinta-lembut">
          Tunggu pemeriksaan AI selesai sebelum menghapus.
        </p>
      )}
      <p role="alert" className="mt-1 font-bold text-lemah">
        {galat}
      </p>
    </section>
  );
}
