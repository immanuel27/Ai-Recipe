"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { useAppStore } from "@/components/providers/app-store"
import { supabaseConfigured } from "@/lib/supabase/env"
import { track } from "@/lib/analytics"

/** Why we're asking: picks the line under the sign-in headline */
export type SignUpReason = "recipe" | "post" | "join"

/** The sign-in page for a reason, coming back to `next` afterwards */
export function signUpHref(reason: SignUpReason, next: string) {
  return `/signin?mode=signup&reason=${reason}&next=${encodeURIComponent(next)}`
}

/**
 * Browsing is open to everyone; unlocking a recipe, posting, liking, saving,
 * commenting and following need an account. Call the returned function at the
 * start of those actions: it's true when signed in, otherwise it sends them to
 * sign up (then back to `next`, default the current page) and returns false.
 */
export function useRequireAccount() {
  const { user } = useAppStore()
  const router = useRouter()
  return React.useCallback(
    (reason: SignUpReason, next?: string) => {
      // Demo mode (no Supabase) has no real accounts to ask for
      if (user || !supabaseConfigured) return true
      track("signup_prompted", { reason })
      router.push(signUpHref(reason, next ?? `${window.location.pathname}${window.location.search}`))
      return false
    },
    [user, router]
  )
}

/** Where to land after signing up to get a recipe: its page, unlocking it on arrival */
export function unlockHref(slug: string) {
  return `/r/${slug}?unlock=1`
}
