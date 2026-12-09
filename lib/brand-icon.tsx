import { BRAND } from "@/lib/brand"
import { LOGO_GLYPH_RATIO, LogoGlyph } from "@/lib/logo-glyph"

/**
 * App icon artwork for ImageResponse: the white R on Violet Indigo, sized like
 * the brand kit's profile picture (the mark is ~56% of the width), so it stays
 * inside the maskable safe zone too.
 */
export function BrandIcon({ size }: { size: number }) {
  const w = Math.round(size * 0.56)
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: BRAND.logo,
      }}
    >
      <LogoGlyph fill={BRAND.logoForeground} width={w} height={Math.round(w * LOGO_GLYPH_RATIO)} />
    </div>
  )
}
