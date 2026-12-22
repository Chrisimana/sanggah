import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

// tailwind-merge perlu tahu bahwa text-kecil, text-isi, dst. adalah ukuran huruf
// (token di globals.css), bukan warna. Tanpa ini, text-kertas bisa terhapus.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["kecil", "isi", "sedang", "besar", "judul"],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
