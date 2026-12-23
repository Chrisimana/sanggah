import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { LabelKekuatan, LabelStatusKasus } from "@/components/situs/status";
import { namaSyaratDariKode } from "@/data/aturan-shopee";
import { SARAN_AKHIR } from "@/lib/agen/syarat";
import type { Kasus } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Ringkasan hasil untuk layar sempit, tepat di bawah judul kasus: kekuatan, saran, bukti yang kurang,
 * dan status keputusan. Di layar lebar isi yang sama sudah terlihat di panel Keputusan.
 */
export function RingkasanHasil({ kasus }: { kasus: Kasus }) {
  const p = kasus.pemeriksaan;
  const selesai = p?.status === "Selesai" && p.kekuatan;
  const berkas = kasus.persetujuan;
  return (
    <section aria-labelledby="judul-ringkasan" className="lembar mt-4 p-[var(--spacing-panel)] lg:hidden">
      <h2 id="judul-ringkasan" className="text-sedang">Ringkasan hasil</h2>
      {selesai ? (
        <>
          <dl className="mt-2 grid grid-cols-2 gap-3 text-kecil">
            <div>
              <dt className="text-tinta-lembut">Kekuatan{p.sumber === "simulasi" ? " (simulasi)" : ""}</dt>
              <dd className="mt-1"><LabelKekuatan kekuatan={p.kekuatan!} className="text-kecil" /></dd>
            </div>
            <div>
              <dt className="text-tinta-lembut">Status</dt>
              <dd className="mt-1"><LabelStatusKasus status={kasus.status} /></dd>
            </div>
          </dl>
          <p className="cap mt-3 text-sedang">Saran: {SARAN_AKHIR[p.kekuatan!]}</p>
          {p.buktiKurang.length > 0 ? (
            <div className="mt-2 text-kecil">
              <p className="font-bold">Bukti yang kurang</p>
              <ul className="mt-1 list-disc pl-5">
                {p.buktiKurang.map((b) => (
                  <li key={b}>{namaSyaratDariKode(kasus.kategori, b)}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="mt-2 text-kecil text-tinta-lembut">Tidak ada bukti yang kurang.</p>
          )}
          {kasus.pemeriksaanBaru && (
            <p className="mt-2 text-kecil font-bold">
              {kasus.pemeriksaanBaru.status === "Gagal"
                ? "Pemeriksaan ulang gagal. Hasil di atas tetap berlaku."
                : "Pemeriksaan ulang sedang berjalan. Hasil di atas tetap berlaku sampai selesai."}
            </p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <a href="#panel-keputusan" className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
              Ke keputusan
            </a>
            {berkas && (
              <Link href={`/kasus/${kasus.id}/berkas`} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
                {berkas.usang ? "Lihat berkas lama" : "Buka berkas banding"}
              </Link>
            )}
          </div>
        </>
      ) : (
        <>
          <p className="mt-1 text-kecil">
            Status: <LabelStatusKasus status={kasus.status} />
          </p>
          <p className="mt-1 text-kecil text-tinta-lembut">
            {p?.status === "Berjalan" || p?.status === "Menunggu"
              ? "Agen sedang memeriksa. Saran dan bukti yang kurang muncul di sini setelah selesai."
              : p?.status === "Gagal"
                ? "Pemeriksaan gagal. Lihat penyebab dan coba lagi di panel Pemeriksaan."
                : kasus.contoh
                  ? "Kasus contoh ini belum punya hasil."
                  : "Belum diperiksa. Unggah foto, lalu periksa bukti dengan AI."}
          </p>
          <a href="#panel-pemeriksaan" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "mt-3")}>
            Ke pemeriksaan
          </a>
        </>
      )}
    </section>
  );
}
