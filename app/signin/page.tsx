import { Suspense } from "react"
import type { Metadata } from "next"
import Link from "next/link"

import { SignInCard } from "@/components/auth/sign-in-card"
import { PromptsIcon, ReelsIcon, UploadIcon } from "@/components/icons"
import { LogoMark } from "@/components/shell/logo-mark"

export const metadata: Metadata = { title: "Sign in" }

// Also the public front page (for visitors and Google's reviewers): what Ai Recipy is
const ABOUT = [
  { icon: ReelsIcon, title: "Watch", text: "AI-made videos, motion graphics and websites from creators." },
  { icon: PromptsIcon, title: "Get the recipe", text: "The exact prompts, AI model, reference files and even the failed takes." },
  { icon: UploadIcon, title: "Share yours", text: "Post your own AI work with the recipe behind it." },
]

/** The line under the headline, for why they were sent here (`?reason=`, see useRequireAccount) */
const REASON_LINE: Record<string, string> = {
  recipe: "Sign up free to get this recipe: the prompts, the AI model and every step.",
  post: "Sign up free to post your recipe and show how you made it.",
  join: "Sign up free to like, save, comment and follow creators.",
}

/**
 * Sign in or sign up. Browsing is open to everyone; people land here when they
 * unlock a recipe, post, or like/save/comment/follow, then go back (`?next=`).
 */
export default async function SignInPage({ searchParams }: { searchParams: Promise<{ reason?: string | string[] }> }) {
  const { reason } = await searchParams
  const line =
    (typeof reason === "string" && REASON_LINE[reason]) || "Create your account and start making work worth envying."
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 px-4 py-12 md:py-16">
      <div className="flex max-w-xl flex-col items-center gap-3 text-center">
        {/* The brand: logo next to the name (Google checks the logo against the home page) */}
        <div className="mb-2 flex items-center gap-3">
          <LogoMark className="size-12 rounded-xl" />
          <span className="text-2xl font-bold tracking-tight">Ai Recipy</span>
        </div>
        {/* The card below holds the page h1 */}
        <p className="type-headline text-balance">Every masterpiece has a recipe.</p>
        <p className="type-read text-balance text-muted-foreground">
          {line}
        </p>
      </div>
      <Suspense>
        <SignInCard />
      </Suspense>
      <p className="max-w-sm text-center type-meta text-muted-foreground">
        By continuing, you agree to our{" "}
        <Link href="/terms" className="text-link underline underline-offset-2">
          Terms of Use
        </Link>{" "}
        and{" "}
        <Link href="/privacy" className="text-link underline underline-offset-2">
          Privacy Policy
        </Link>
        .
      </p>
      <section aria-labelledby="about-heading" className="flex w-full max-w-3xl flex-col gap-4">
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
