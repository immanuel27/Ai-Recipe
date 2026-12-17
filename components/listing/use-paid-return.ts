"use client"

import * as React from "react"
import { toast } from "sonner"

import { useAppStore } from "@/components/providers/app-store"
import { confirmPayment } from "@/lib/checkout"
import { PAYMENTS_ENABLED } from "@/lib/flags"
import { loadAccount } from "@/lib/supabase/account"

const POLL_MS = 3000
const GIVE_UP_MS = 90_000

/**
 * Makes sure someone who paid gets their recipe, even if Bachs's webhook is missed or late:
 *
 * - Back from Bachs checkout (`?paid=<order id>`): ask our server to check the payment with Bachs
 *   every few seconds (it records the purchase itself when paid), then unlock.
 * - Opening a paid recipe they don't own yet: quietly check whether they paid earlier and never
 *   came back (closed the tab, lost signal); if so, unlock it.
 */
export function usePaidReturn(
  { slug, price, unlocked }: { slug: string; price: number; unlocked: boolean },
  onUnlocked: () => void
) {
  const { hydrated, user, applyAccount } = useAppStore()
  const started = React.useRef(false)
  // Tracked apart from the checking effect, so a dev re-run of that effect can't cut it short
  const mounted = React.useRef(true)
  React.useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  React.useEffect(() => {
    if (!PAYMENTS_ENABLED || !hydrated || started.current) return
    const url = new URL(window.location.href)
    const orderId = url.searchParams.get("paid")

    async function unlock(toastId?: string | number) {
      const account = await loadAccount().catch(() => null)
      if (!mounted.current) return
      if (account) applyAccount(account)
      toast.success("Payment received: recipe unlocked", { id: toastId })
      onUnlocked()
    }

    if (orderId) {
      started.current = true
      // Bachs adds ?checkout_id= too; neither belongs in a link someone might share
      url.searchParams.delete("paid")
      url.searchParams.delete("checkout_id")
      window.history.replaceState(window.history.state, "", url)

      const toastId = toast.loading("Confirming your payment…")
      const startedAt = Date.now()
      const check = async () => {
        const status = await confirmPayment({ orderId })
        if (!mounted.current) return
        if (status === "paid") return void unlock(toastId)
        if (status === "expired") {
          toast.error("This checkout expired before it was paid", {
            id: toastId,
            description: "You weren't charged. Tap Buy to try again.",
          })
          return
        }
        if (Date.now() - startedAt > GIVE_UP_MS) {
          toast("Your payment is still processing", {
            id: toastId,
            description: "The recipe unlocks as soon as Bachs confirms it. Check back in a few minutes.",
          })
          return
        }
        window.setTimeout(check, POLL_MS)
      }
      void check()
      return
    }

    // A paid recipe they don't own: did they pay earlier without coming back?
    if (!user || unlocked || price <= 0) return
    started.current = true
    void confirmPayment({ slug }).then((status) => {
      if (status === "paid" && mounted.current) void unlock()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per visit, after the account loads
  }, [hydrated, user])
}
