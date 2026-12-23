import { SUMBER_ATURAN } from "@/data/aturan-shopee";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-garis bg-meja-gelap print:hidden">
      <div className="mx-auto grid max-w-[90rem] gap-2 px-[var(--spacing-halaman)] py-6 text-kecil text-tinta-lembut sm:grid-cols-2">
        <p>
          <strong className="text-tinta">Tidak berafiliasi dengan Shopee.</strong>{" "}
          Sanggah adalah prototipe. Semua data adalah simulasi. Hasil pada kasus contoh adalah simulasi; hasil AI pada kasus
          Anda dibuat layanan AI Google. <strong className="text-tinta">Untuk pengguna 18 tahun ke atas.</strong>
        </p>
        <p className="sm:text-right">
          Aturan bukti dari{" "}
          <a href={SUMBER_ATURAN.url} className="text-tinta underline" rel="noreferrer" target="_blank">
            seller.shopee.co.id/edu/article/24725
          </a>
          , per {SUMBER_ATURAN.tanggalTeks}.
        </p>
      </div>
    </footer>
  );
}
