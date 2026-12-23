import type { Metadata } from "next";
import { Archivo, Atkinson_Hyperlegible } from "next/font/google";
import { Footer } from "@/components/situs/footer";
import { Navigasi } from "@/components/situs/navigasi";
import { PitaSimulasi } from "@/components/situs/pita-simulasi";
import { alamatSitus, DESKRIPSI_SITUS, JUDUL_SITUS, NAMA_SITUS } from "@/lib/situs";
import "./globals.css";

const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin"],
  axes: ["wdth"],
});

const atkinson = Atkinson_Hyperlegible({
  variable: "--font-atkinson",
  subsets: ["latin"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  metadataBase: alamatSitus(),
  title: {
    default: JUDUL_SITUS,
    template: `%s | ${NAMA_SITUS}`,
  },
  description: DESKRIPSI_SITUS,
  applicationName: NAMA_SITUS,
  // Gambar pratinjau dari src/app/opengraph-image.tsx (logo yang ada) otomatis dipasang oleh Next.js.
  openGraph: {
    type: "website",
    locale: "id_ID",
    siteName: NAMA_SITUS,
    title: JUDUL_SITUS,
    description: DESKRIPSI_SITUS,
  },
  twitter: {
    card: "summary_large_image",
    title: JUDUL_SITUS,
    description: DESKRIPSI_SITUS,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className={`${archivo.variable} ${atkinson.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <a
          href="#isi"
          className="sr-only z-50 bg-penanda px-4 py-2 font-bold text-tinta focus:not-sr-only focus:absolute focus:top-2 focus:left-2"
        >
          Langsung ke isi
        </a>
        <PitaSimulasi />
        <Navigasi />
        <main id="isi" className="flex-1">
          {children}
        </main>
        <Footer />
      </body>
    </html>
  );
}
