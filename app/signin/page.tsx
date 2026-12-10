import { Suspense } from "react"
import type { Metadata } from "next"
import { Instrument_Serif } from "next/font/google"

import { SignInCard } from "@/components/auth/sign-in-card"
import { SignUpFan } from "@/components/auth/sign-up-fan"
import { PromptsIcon, ReelsIcon, UploadIcon } from "@/components/icons"

export const metadata: Metadata = { title: "Sign up" }

/** The italic accent word (stand-in for the brand kit's Milesdane, which we don't have a web licence for) */
const accent = Instrument_Serif({
  weight: "400",
  style: "italic",
  subsets: ["latin"],
  display: "swap",
})

// Also the public front page (for visitors and Google's reviewers): what Ai Recipy is
const ABOUT = [
  {
    icon: ReelsIcon,
    title: "Watch",
    text: "AI-made videos, motion graphics and websites from creators.",
  },
  {
    icon: PromptsIcon,
    title: "Get the recipe",
    text: "The exact prompts, AI model, reference files and even the failed takes.",
  },
  {
    icon: UploadIcon,
    title: "Share yours",
    text: "Post your own AI work with the recipe behind it.",
  },
]

/** The small line under the button, for why they were sent here (`?reason=`, see useRequireAccount) */
const REASON_LINE: Record<string, string> = {
  recipe: "Free to join. Sign up to get this recipe.",
  post: "Free to join. Sign up to post your recipe.",
  join: "Free to join. Sign up to like, save, comment and follow.",
}

/**
 * Sign up / sign in. Browsing is open to everyone; people land here when they unlock a
 * recipe, post, or like/save/comment/follow, then go back (`?next=`). A fan of the team's posts
 * over a violet glow, the headline, and one Google button.
 */
export default async function SignInPage({ searchParams }: { searchParams: Promise<{ reason?: string | string[] }> }) {
  const { reason } = await searchParams
  const line = (typeof reason === "string" && REASON_LINE[reason]) || undefined

  const intro = (
    <div className="flex flex-col items-center gap-3 text-center">
      <h1 className="text-[2.6rem] leading-[1.02] font-bold tracking-[-0.03em] text-balance sm:text-6xl md:text-5xl lg:text-[3.25rem]">
        Every masterpiece has a <span className={`${accent.className} font-normal tracking-normal`}>recipe.</span>
      </h1>
      <p className="text-xl leading-tight font-semibold tracking-tight text-balance text-foreground/75 sm:text-2xl md:text-xl lg:text-[1.375rem]">
        Get the prompts. Tweaks. Fixes. <span className="text-foreground">All of it.</span>
      </p>
    </div>
  )

  return (
    <div className="flex flex-1 flex-col">
      {/* md+: exactly the canvas (screen minus the frame's top inset and the dock), so the headline and
          Google button are on screen without scrolling; the wheel takes whatever height is left */}
      <section className="relative isolate flex flex-1 flex-col overflow-hidden md:h-[calc(100dvh-1rem-var(--spacing-dock))] md:min-h-[34rem] md:flex-none">
        <div aria-hidden className="signup-glow pointer-events-none absolute inset-0 -z-10" />
        <Suspense>
          <SignInCard fan={<SignUpFan />} intro={intro} line={line} />
        </Suspense>
      </section>

      <section
        aria-labelledby="about-heading"
        className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-12 md:py-16"
      >
        <h2 id="about-heading" className="text-center text-lg font-semibold tracking-tight">
          Ai Recipy is where you see how AI work is made
        </h2>
        <ul className="grid gap-3 sm:grid-cols-3">
          {ABOUT.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex items-start gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-primary">
                <Icon className="size-4" aria-hidden />
              </span>
              <span className="flex flex-col">
                <span className="text-sm font-semibold">{title}</span>
                <span className="text-sm text-muted-foreground">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
