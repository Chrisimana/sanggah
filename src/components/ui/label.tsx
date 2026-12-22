import * as React from "react"
import { cn } from "@/lib/utils"

function Label({ className, ...props }: React.ComponentProps<"label">) {
  return (
    <label
      data-slot="label"
      className={cn("block font-bold text-tinta", className)}
      {...props}
    />
  )
}

export { Label }
