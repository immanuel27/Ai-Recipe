"use client"

import * as React from "react"

import { useAppStore } from "@/components/providers/app-store"
import { PAYMENTS_ENABLED } from "@/lib/flags"
import { loadSellerState, type SellerState } from "@/lib/supabase/payouts"
import { supabaseConfigured } from "@/lib/supabase/env"

const NONE: SellerState = { status: "none", chargesReady: false, payoutsReady: false }

/**
 * The signed-in creator's Bachs seller state ("loading" until known). `refresh()` re-checks with
 * Bachs; pass `pollMs` to keep checking while Bachs is reviewing (e.g. while they verify in
 * another tab). Also re-checks whenever the tab comes back into view.
 */
export function useSellerStatus({ pollMs }: { pollMs?: number } = {}) {
  const { user } = useAppStore()
  const [state, setState] = React.useState<SellerState | "loading">("loading")
  const [version, setVersion] = React.useState(0)
  const enabled = PAYMENTS_ENABLED && supabaseConfigured && !!user

  React.useEffect(() => {
    if (!enabled) return
    let cancelled = false
    loadSellerState()
      .then((s) => !cancelled && setState(s))
      .catch(() => !cancelled && setState((prev) => (prev === "loading" ? NONE : prev)))
    return () => {
      cancelled = true
    }
  }, [enabled, version])

  const refresh = React.useCallback(() => setVersion((v) => v + 1), [])

  // Back from the Bachs tab: check again
  React.useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && refresh()
    document.addEventListener("visibilitychange", onVisible)
    return () => document.removeEventListener("visibilitychange", onVisible)
  }, [refresh])

  // Only while Bachs is still deciding: nothing to wait for before they start, or once it's settled
  const waiting = state !== "loading" && (state.status === "pending" || state.status === "restricted")
  React.useEffect(() => {
    if (!pollMs || !enabled || !waiting) return
    const timer = window.setInterval(refresh, pollMs)
    return () => window.clearInterval(timer)
  }, [pollMs, enabled, waiting, refresh])

  return { state: enabled ? state : NONE, refresh }
}
