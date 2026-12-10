"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { ArrowLeftIcon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { useAppStore } from "@/components/providers/app-store"
import { LogoMark } from "@/components/shell/logo-mark"
import { createProfile } from "@/lib/supabase/account"
import { createClient } from "@/lib/supabase/client"
import { SUPABASE_KEY, SUPABASE_URL, supabaseConfigured } from "@/lib/supabase/env"
import { MAINTENANCE_MESSAGE, friendlyError } from "@/lib/supabase/errors"
import type { SessionUser } from "@/lib/types"
import { EMAIL_SIGNIN_ENABLED } from "@/lib/flags"
import { identify, track } from "@/lib/analytics"
import { detectInAppBrowser, openInChromeUrl, type InAppBrowser } from "@/lib/in-app-browser"

type Step = "method" | "email" | "sent" | "username"

const USERNAME_RE = /^[a-z0-9_.]{3,20}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** The user agent never changes, so there's nothing to subscribe to. */
const noSubscribe = () => () => {}

/** Only allow relative in-app redirects. */
function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/"
}

export function SignInCard({
  fan,
  intro,
  line,
}: {
  /** Covers fanned out above the headline */
  fan?: React.ReactNode
  /** The headline (holds the page h1 on the first step) */
  intro?: React.ReactNode
  /** Small line under the button: why they're here (only when they were sent to sign up for something) */
  line?: string
}) {
  const router = useRouter()
  const params = useSearchParams()
  const { signIn, authIdentity, user, hydrated } = useAppStore()
  const signup = params.get("mode") === "signup"
  // Demo mode keeps both buttons; with Supabase, email shows only once it's enabled
  const showEmail = !supabaseConfigured || EMAIL_SIGNIN_ENABLED
  const [step, setStep] = React.useState<Step>("method")
  const [provider, setProvider] = React.useState<SessionUser["provider"]>("email")
  const [email, setEmail] = React.useState("")
  const [username, setUsername] = React.useState("")
  const [code, setCode] = React.useState("")
  const [error, setError] = React.useState<string | null>(
    params.get("error") === "link" ? "Sign-in didn't finish. Please try again." : null
  )
  const [busy, setBusy] = React.useState(false)
  const next = safeNext(params.get("next"))
  // Inside X, Instagram, LinkedIn…: Google sign-in fails there, so send people to their browser first
  const userAgent = React.useSyncExternalStore(
    noSubscribe,
    () => navigator.userAgent,
    () => "" // server render: assume a normal browser
  )
  const inApp = React.useMemo(() => detectInAppBrowser(userAgent), [userAgent])

  React.useEffect(() => {
    if (inApp) track("in_app_browser_seen", { app: inApp.app, os: inApp.os })
  }, [inApp])

  // Supabase: back from Google or an email link, signed in but no profile yet → pick a username
  const needsUsername = supabaseConfigured && !!authIdentity && !user
  const shownStep: Step = needsUsername ? "username" : step
  const shownEmail = needsUsername ? authIdentity!.email : email

  // If the backend is paused (e.g. a plan limit), say so up front instead of failing on click
  React.useEffect(() => {
    if (!supabaseConfigured) return
    fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_KEY! },
    })
      .then((r) => r.status === 402 && setError(MAINTENANCE_MESSAGE))
      .catch(() => {})
  }, [])

  // A new step is shorter than the hero: start it at the top (the page scrolls on phones, #canvas from md)
  React.useEffect(() => {
    window.scrollTo(0, 0)
    document.getElementById("canvas")?.scrollTo(0, 0)
  }, [step])

  // Already fully signed in: carry on to where they were going
  React.useEffect(() => {
    if (supabaseConfigured && hydrated && user) router.replace(next)
  }, [hydrated, user, next, router])

  /** Where Supabase sends them after Google or the email link */
  function callbackUrl() {
    const back = `/signin?next=${encodeURIComponent(next)}`
    return `${window.location.origin}/auth/callback?next=${encodeURIComponent(back)}`
  }

  async function continueWithGoogle() {
    if (supabaseConfigured) {
      setError(null)
      // Supabase shows a raw JSON error page if Google is off (or the service is paused), so check first
      const status = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
        headers: { apikey: SUPABASE_KEY! },
      })
        .then(async (r) => {
          if (r.status === 402) return "paused"
          const d = (await r.json()) as { external?: { google?: boolean } }
          return d.external?.google ? "on" : "off"
        })
        .catch(() => "on") // can't tell: let Supabase decide
      if (status === "paused") {
        setError(MAINTENANCE_MESSAGE)
        return
      }
      if (status === "off") {
        setError("Google sign-in isn't switched on yet. Use email for now.")
        return
      }
      const { error } = await createClient().auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: callbackUrl() },
      })
      if (error) {
        setError(
          /provider is not enabled/i.test(error.message)
            ? "Google sign-in isn't switched on yet. Use email for now."
            : friendlyError(error.message)
        )
      }
      return
    }
    // Demo mode: pretend Google returned an address
    setProvider("google")
    setEmail("google.user@example.com")
    setStep("username")
  }

  async function submitEmail(e: React.FormEvent) {
    e.preventDefault()
    if (!EMAIL_RE.test(email)) return setError("Enter a valid email address.")
    setError(null)
    if (supabaseConfigured) {
      setBusy(true)
      // Sends a code (and a link, which works only in this browser). The code is typed here, so it
      // works even when the email is opened in another app or browser.
      const { error } = await createClient().auth.signInWithOtp({
        email,
        options: { emailRedirectTo: callbackUrl() },
      })
      setBusy(false)
      if (error) return setError(friendlyError(error.message))
      setCode("")
      setStep("sent")
      return
    }
    setProvider("email")
    setUsername(
      (u) =>
        u ||
        email
          .split("@")[0]!
          .toLowerCase()
          .replace(/[^a-z0-9_.]/g, "")
    )
    setStep("username")
  }

  async function submitCode(e: React.FormEvent) {
    e.preventDefault()
    const token = code.replace(/\D/g, "")
    if (token.length < 6) return setError("Enter the code from the email.")
    setError(null)
    setBusy(true)
    const { error } = await createClient().auth.verifyOtp({ email, token, type: "email" })
    if (error) {
      setBusy(false)
      return setError(
        /expired|invalid/i.test(error.message)
          ? "That code didn't work. Check it, or send a new one."
          : friendlyError(error.message)
      )
    }
    // Signed in: <AccountSync> loads the account, then this page asks for a username or moves on
  }

  async function submitUsername(e: React.FormEvent) {
    e.preventDefault()
    const u = username.trim().toLowerCase()
    if (!USERNAME_RE.test(u)) {
      return setError("3–20 characters: lowercase letters, numbers, dots or underscores.")
    }
    if (supabaseConfigured) {
      setBusy(true)
      const { profileId, error } = await createProfile(u)
      setBusy(false)
      if (error || !profileId) return setError(error ? friendlyError(error) : "Couldn't create your profile.")
      signIn({
        username: u,
        profileId,
        email: shownEmail,
        provider: authIdentity?.provider ?? "email",
        isSeller: false,
      })
      if (authIdentity)
        identify(authIdentity.id, {
          username: u,
          provider: authIdentity.provider,
        })
      track("signed_up", { provider: authIdentity?.provider ?? "email" })
      toast.success(`Welcome, @${u}`)
      router.push(next)
      return
    }
    signIn({ username: u, email, provider, isSeller: false })
    toast.success(`Welcome, @${u}`)
    router.push(safeNext(params.get("next")))
  }

  function back() {
    setError(null)
    setStep(step === "username" && provider === "email" ? "email" : "method")
  }

  const topBar = (
    <div className="flex items-center justify-between gap-3 px-4 pt-4 md:px-6 md:pt-6">
      {/* The brand: logo next to the name (Google checks the logo against the home page) */}
      <Link href="/" className="flex items-center gap-2 rounded-lg" aria-label="Ai Recipy home">
        <LogoMark className="size-9 rounded-[0.7rem]" />
        <span className="text-lg font-bold tracking-tight">Ai Recipy</span>
      </Link>
      <Button asChild variant="outline" size="sm" className="rounded-full bg-card/60 backdrop-blur-md">
        <Link href={next === "/" || next.startsWith("/signin") ? "/" : next}>
          <ArrowLeftIcon aria-hidden />
          Keep browsing
        </Link>
      </Button>
    </div>
  )

  if (shownStep === "method") {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {topBar}
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-6 pb-6 md:justify-start md:gap-5 md:pb-5">
          {fan}
          <div className="flex w-full max-w-3xl shrink-0 flex-col items-center gap-7 px-5 md:gap-6 lg:max-w-5xl">
            {intro}
            <div className="flex w-full max-w-sm flex-col items-stretch gap-3">
              {/* Google is the fast path, so it's the prominent one; email is secondary */}
              <Button
                size="pill"
                className="h-13 w-full bg-foreground text-base text-background shadow-lg hover:bg-foreground/90"
                onClick={continueWithGoogle}
              >
                <GoogleGlyph />
                Continue with Google
              </Button>
              {showEmail && (
                <button
                  type="button"
                  onClick={() => {
                    setError(null)
                    setStep("email")
                  }}
                  className="mx-auto rounded-sm text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  {signup ? "Sign up" : "Continue"} with email instead
                </button>
              )}
              {error && <FieldError className="text-center">{error}</FieldError>}
              {inApp && <InAppHint inApp={inApp} />}
              {(line || !supabaseConfigured) && (
                <p className="text-center text-sm text-muted-foreground">
                  {!supabaseConfigured ? "Demo sign-in. Nothing leaves your browser." : line}
                </p>
              )}
              <p className="text-center type-meta text-muted-foreground sm:whitespace-nowrap">
                By continuing, you agree to our{" "}
                <Link href="/terms" className="underline underline-offset-2 hover:text-foreground">
                  Terms
                </Link>{" "}
                and{" "}
                <Link href="/privacy" className="underline underline-offset-2 hover:text-foreground">
                  Privacy Policy
                </Link>
                .
              </p>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col">
      {topBar}
      <div className="flex flex-1 items-center justify-center px-4 py-12">
        <Card className="w-full max-w-sm">
          <CardHeader className="gap-2">
            {shownStep !== "sent" && !needsUsername && (
              <Button
                variant="ghost"
                size="icon-sm"
                className="-ml-1 mb-2 rounded-full"
                onClick={back}
                aria-label="Back"
              >
                <ArrowLeftIcon />
              </Button>
            )}
            <CardTitle className="text-2xl font-bold tracking-tight">
              <h1>
                {shownStep === "username"
                  ? "Pick a username"
                  : shownStep === "sent"
                    ? "Check your inbox"
                    : signup
                      ? "Create your account"
                      : "Sign in to Ai Recipy"}
              </h1>
            </CardTitle>
            <CardDescription>
              {shownStep === "username"
                ? "This is how buyers and creators will see you."
                : shownStep === "sent"
                  ? `We sent a code to ${email}. Enter it below.`
                  : "Get recipes, save favourites and share your own."}
            </CardDescription>
          </CardHeader>

          {shownStep === "email" && (
            <form onSubmit={submitEmail} noValidate className="contents">
              <CardContent>
                <Field data-invalid={!!error}>
                  <FieldLabel htmlFor="email">Email</FieldLabel>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    aria-invalid={!!error}
                    className="h-11"
                  />
                  {error && <FieldError>{error}</FieldError>}
                </Field>
              </CardContent>
              <CardFooter>
                <Button type="submit" size="pill" className="w-full" disabled={busy}>
                  {busy ? "Just a moment…" : "Continue"}
                </Button>
              </CardFooter>
            </form>
          )}

          {shownStep === "sent" && (
            <form onSubmit={submitCode} noValidate className="contents">
              <CardContent>
                <Field data-invalid={!!error}>
                  <FieldLabel htmlFor="code">Code</FieldLabel>
                  <Input
                    id="code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    autoFocus
                    maxLength={10}
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                    aria-invalid={!!error}
                    className="h-12 text-center text-xl font-semibold tracking-[0.4em]"
                  />
                  {error ? (
                    <FieldError>{error}</FieldError>
                  ) : (
                    <FieldDescription>No email? Check spam, or wait a minute and try again.</FieldDescription>
                  )}
                </Field>
              </CardContent>
              <CardFooter className="flex-col items-stretch gap-3">
                <Button type="submit" size="pill" className="w-full" disabled={busy}>
                  {busy ? "Just a moment…" : "Continue"}
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null)
                    setStep("email")
                  }}
                  className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  Use a different email
                </button>
              </CardFooter>
            </form>
          )}

          {shownStep === "username" && (
            <form onSubmit={submitUsername} noValidate className="contents">
              <CardContent>
                <Field data-invalid={!!error}>
                  <FieldLabel htmlFor="username">Username</FieldLabel>
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground">
                      @
                    </span>
                    <Input
                      id="username"
                      autoComplete="username"
                      autoCapitalize="none"
                      autoFocus
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      aria-invalid={!!error}
                      className="h-11 pl-7"
                    />
                  </div>
                  {error ? (
                    <FieldError>{error}</FieldError>
                  ) : (
                    <FieldDescription>Signed in as {shownEmail}</FieldDescription>
                  )}
                </Field>
              </CardContent>
              <CardFooter>
                <Button type="submit" size="pill" className="w-full" disabled={busy}>
                  {busy ? "Just a moment…" : "Continue"}
                </Button>
              </CardFooter>
            </form>
          )}
        </Card>
      </div>
    </div>
  )
}

/**
 * Inside social apps (X, Instagram…) Google sign-in often fails, so under the Google button we
 * add one quiet line of help. Android gets a link that opens Chrome; iPhone gets the ⋯ menu step.
 */
function InAppHint({ inApp }: { inApp: InAppBrowser }) {
  if (inApp.os === "android") {
    return (
      <p className="text-center text-xs text-muted-foreground">
        Not working in the {inApp.app} app?{" "}
        <a
          href={openInChromeUrl(window.location.href)}
          onClick={() => track("open_in_browser_clicked", { app: inApp.app, os: inApp.os })}
          className="text-link underline underline-offset-2"
        >
          Open in Chrome
        </a>
      </p>
    )
  }
  return (
    <p className="text-center text-xs text-muted-foreground">
      Not working in the {inApp.app} app? Tap <span className="font-semibold">⋯</span> and choose{" "}
      <span className="font-semibold">Open in {inApp.os === "ios" ? "Safari" : "browser"}</span>.
    </p>
  )
}

/** Google's own four-colour "G" (their sign-in branding rules ask for it unaltered), from public/brand */
function GoogleGlyph() {
  // eslint-disable-next-line @next/next/no-img-element -- tiny static SVG
  return <img src="/brand/google-g.svg" alt="" aria-hidden className="size-5" />
}
