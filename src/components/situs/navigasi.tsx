"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

const TAUTAN = [
  { href: "/kasus", label: "Kasus" },
  { href: "/riwayat", label: "Riwayat" },
];

export function Navigasi() {
  const path = usePathname();
  return (
    <header className="border-b border-garis bg-kertas">
      <div className="mx-auto flex max-w-[90rem] flex-wrap items-center gap-x-6 gap-y-2 px-[var(--spacing-halaman)] py-3">
        <Link href="/" className="cap flex items-center gap-2 text-[1.625rem] leading-none no-underline">
          <span aria-hidden className="penanda h-7 w-5 text-[0.75rem]" />
          Sanggah
        </Link>
        <nav aria-label="Utama" className="order-3 w-full sm:order-none sm:w-auto">
          <ul className="flex gap-1">
            {TAUTAN.map((t) => {
              const aktif = path === t.href || (t.href === "/kasus" && path.startsWith("/kasus/") && path !== "/kasus/baru");
              return (
                <li key={t.href}>
                  <Link
                    href={t.href}
                    aria-current={aktif ? "page" : undefined}
                    className={cn(
                      "inline-block px-3 py-2 font-bold no-underline",
                      aktif ? "border-b-4 border-tinta pb-1" : "text-tinta-lembut hover:text-tinta",
                    )}
                  >
                    {t.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <Link
          href="/kasus/baru"
          aria-current={path === "/kasus/baru" ? "page" : undefined}
          className={cn(buttonVariants({ variant: "outline", size: "sm" }), "ml-auto")}
        >
          Buat kasus baru
        </Link>
      </div>
    </header>
  );
}
