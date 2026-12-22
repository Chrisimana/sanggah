import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function TidakDitemukan() {
  return (
    <div className="mx-auto max-w-[60rem] px-[var(--spacing-halaman)] py-16">
      <h1 className="text-judul">Halaman tidak ditemukan</h1>
      <p className="mt-3 max-w-[var(--container-baca)] text-tinta-lembut">
        Alamat ini tidak cocok dengan kasus atau halaman mana pun. Kasus simulasi yang tersedia ada di
        daftar kasus.
      </p>
      <Link href="/kasus" className={`${buttonVariants()} mt-6`}>
        Buka daftar kasus
      </Link>
    </div>
  );
}
