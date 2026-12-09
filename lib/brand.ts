// Literal colours for contexts that cannot read CSS variables (web manifest,
// ImageResponse icons). Keep in sync with :root tokens in app/globals.css.
export const BRAND = {
  name: "Ai Recipy",
  tagline: "A hub for AI creators: share and discover the recipes behind amazing shots.",
  description: "Get the step-by-step recipes behind AI-made videos, motion graphics and websites.",
  background: "#faf8f5", // --background
  backgroundDark: "#141210", // .dark --background
  primary: "#e8613c", // --brand (paprika, the single accent)
  onPrimary: "#ffffff",
  logo: "#6422f5", // --logo
  logoForeground: "#ffffff", // --logo-foreground
  /** Contact for people, legal pages and the footer */
  email: "hello@airecipy.com",
}

// Social profiles in the footer. Null = not set up yet (the icon shows but doesn't link).
export const SOCIAL_LINKS: Record<"facebook" | "instagram" | "x" | "linkedin", string | null> = {
  facebook: null,
  instagram: null,
  x: "https://x.com/AiRecipy",
  linkedin: null,
}
