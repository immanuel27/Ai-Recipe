import { track } from "@/lib/analytics"

/**
 * Start paying for a recipe: our server creates a Bachs checkout (price and split come from the
 * database) and we go there. Returns a message if it couldn't start; on success the page leaves.
 * Bachs sends the buyer back to /r/<slug>?paid=<order id>, where usePaidReturn() waits for the unlock.
 */
export async function startCheckout(slug: string): Promise<string | null> {
  try {
    const res = await fetch("/api/checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slug }),
    })
    const data = (await res.json().catch(() => ({}))) as { checkoutUrl?: string; error?: string }
    if (!res.ok || !data.checkoutUrl) return data.error ?? "Checkout is unavailable right now."
    track("checkout_started", { slug })
    window.location.assign(data.checkoutUrl)
    return null
  } catch {
    return "Couldn't reach checkout. Check your connection and try again."
  }
}

export type PaymentCheck = "paid" | "open" | "expired" | "none"

/**
 * Ask our server to check a payment with Bachs directly (the backup to Bachs's webhook): by the
 * order id we came back with, or by recipe for an unfinished order. "paid" means it's unlocked.
 */
export async function confirmPayment(target: { orderId: string } | { slug: string }): Promise<PaymentCheck> {
  try {
    const res = await fetch("/api/checkout/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(target),
    })
    const data = (await res.json().catch(() => ({}))) as { status?: PaymentCheck }
    return res.ok && data.status ? data.status : "open"
  } catch {
    return "open"
  }
}
