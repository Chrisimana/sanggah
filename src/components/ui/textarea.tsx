"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { kelasKontrol } from "@/components/ui/input"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(kelasKontrol, "min-h-24 py-2", className)}
      {...props}
    />
  )
}

/**
 * Textarea yang tingginya mengikuti isi, tanpa gulir di dalam kotak.
 * Tinggi dihitung ulang saat isi berubah dan saat lebar kotak berubah (baris bisa terlipat berbeda).
 */
function TextareaOtomatis({ className, value, ...props }: React.ComponentProps<"textarea">) {
  const ref = React.useRef<HTMLTextAreaElement>(null)
  const sesuaikan = React.useCallback(() => {
    const el = ref.current
    if (!el) return
    el.style.height = "auto"
    // Tambah tebal garis atas dan bawah supaya scrollHeight (tanpa garis) tidak memunculkan gulir.
    const garis = el.offsetHeight - el.clientHeight
    el.style.height = `${el.scrollHeight + garis}px`
  }, [])
  React.useLayoutEffect(sesuaikan, [value, sesuaikan])
  React.useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === "undefined") return
    let lebar = el.clientWidth
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === lebar) return
      lebar = el.clientWidth
      sesuaikan()
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [sesuaikan])
  return (
    <textarea
      ref={ref}
      data-slot="textarea"
      rows={2}
      value={value}
      className={cn(kelasKontrol, "min-h-16 resize-none overflow-hidden py-2", className)}
      {...props}
    />
  )
}

export { Textarea, TextareaOtomatis }
