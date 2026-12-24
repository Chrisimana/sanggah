import Link from "next/link";
import { SUMBER_ATURAN } from "@/data/aturan-shopee";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-garis bg-meja-gelap print:hidden">
      <div className="mx-auto grid max-w-[90rem] gap-x-8 gap-y-2 px-[var(--spacing-halaman)] py-6 text-kecil text-tinta-lembut sm:grid-cols-2">
        <p>
          <strong className="text-tinta">Tidak berafiliasi dengan Shopee.</strong>{" "}
          Data pesanan pada kasus contoh buatan tim. Kasus contoh asli memakai foto dan jawaban AI sungguhan, kasus simulasi
          memakai ilustrasi. Hasil AI dibuat layanan AI Google dan bisa keliru. Keputusan banding tetap di tangan Shopee. <strong className="text-tinta">Untuk pengguna 18 tahun ke atas.</strong>
        </p>
        <p className="sm:row-span-2 sm:text-right">
          Aturan bukti dari{" "}
          <a href={SUMBER_ATURAN.url} className="text-tinta underline" rel="noreferrer" target="_blank">
            seller.shopee.co.id/edu/article/24725
          </a>
          , per {SUMBER_ATURAN.tanggalTeks}, dicek {SUMBER_ATURAN.dicekPadaTeks}.
        </p>
        {/* Tautan privasi dipisah dari paragraf agar mudah ditemukan. */}
        <p>
          <Link href="/privasi" className="font-bold text-tinta underline underline-offset-2">
            Privasi dan data
          </Link>
        </p>
      </div>
    </footer>
  );
}
