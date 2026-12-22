import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

// Gaya bawaan shadcn/ui diganti: sudut 4px, tinggi sentuh 40px, tanpa bayangan.
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-[var(--radius-kontrol)] border font-sans font-bold whitespace-nowrap select-none transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "border-tinta bg-tinta text-kertas hover:bg-[#33403a] hover:border-[#33403a]",
        outline:
          "border-tinta bg-kertas text-tinta hover:bg-meja",
        tolak:
          "border-lemah bg-kertas text-lemah hover:bg-lemah-muda",
        ghost:
          "border-transparent bg-transparent text-tinta hover:bg-meja-gelap",
        link: "border-transparent bg-transparent px-0 text-tinta underline underline-offset-4 hover:decoration-2",
      },
      size: {
        default: "h-10 px-4 text-isi",
        sm: "h-8 px-3 text-kecil",
        lg: "h-12 px-5 text-isi",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
