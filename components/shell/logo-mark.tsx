import { LogoGlyph } from "@/lib/logo-glyph"
import { cn } from "@/lib/utils"

/** The app icon: the white R on a Violet Indigo rounded tile (brand kit profile picture). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("flex size-8 shrink-0 items-center justify-center rounded-lg bg-logo text-logo-foreground", className)}
    >
      <LogoGlyph fill="currentColor" width="62%" />
    </span>
  )
}

/**
 * The brand kit's wordmark ("ai recipy"), drawn in the current text colour via a
 * mask so one file serves both themes. Height comes from the className (e.g. h-5).
 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("block aspect-[806/173] h-5 shrink-0 bg-current", className)}
      style={{
        maskImage: "url(/brand/wordmark.svg)",
        WebkitMaskImage: "url(/brand/wordmark.svg)",
        maskSize: "contain",
        WebkitMaskSize: "contain",
        maskRepeat: "no-repeat",
        WebkitMaskRepeat: "no-repeat",
      }}
    />
  )
}
