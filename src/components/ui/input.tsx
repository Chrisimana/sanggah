import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "@/lib/utils"

export const kelasKontrol =
  "w-full min-w-0 rounded-[var(--radius-kontrol)] border border-garis-tegas bg-kertas px-3 text-isi text-tinta placeholder:text-tinta-lembut disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-lemah"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(kelasKontrol, "h-11 py-2", className)}
      {...props}
    />
  )
}

export { Input }
