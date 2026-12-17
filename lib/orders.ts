import "server-only"

import { type CheckoutDetails } from "@/lib/bachs"
import { type createServiceClient } from "@/lib/supabase/service"

type Admin = ReturnType<typeof createServiceClient>

export const ORDER_COLUMNS = "id, user_id, listing_id, amount_cents, currency, status, bachs_account_id, bachs_checkout_id"

export type OrderRow = {
  id: string
  user_id: string
  listing_id: string
  amount_cents: number
  currency: string
  status: "open" | "paid" | "expired" | "failed"
  bachs_account_id: string | null
  bachs_checkout_id: string | null
}

/**
 * A paid checkout → the buyer owns the recipe. Shared by the webhook and the return-page check
 * (/api/checkout/confirm), so it's idempotent: running it twice changes nothing.
 * `paidOnAccount` is the creator account Bachs says took the money.
 */
export async function settlePaidOrder(admin: Admin, order: OrderRow, checkout: CheckoutDetails, paidOnAccount?: string) {
  // The payment went to the creator account this order was opened for
  if (paidOnAccount && order.bachs_account_id && paidOnAccount !== order.bachs_account_id) {
    throw new Error(`Account mismatch on order ${order.id}: ${paidOnAccount}`)
  }
  // Paid what we asked for. With adaptive pricing a buyer may pay the same price in naira or
  // mobile money, so the amount is only comparable in the order's own currency; the price was
  // set by our server when the checkout was created.
  const paidCents = Math.round(Number(checkout.amount) * 100)
  if (checkout.currency === order.currency && paidCents < order.amount_cents) {
    throw new Error(`Amount mismatch on order ${order.id}: ${checkout.amount} ${checkout.currency}`)
  }

  const { error: purchaseError } = await admin
    .from("purchases")
    .upsert({ user_id: order.user_id, listing_id: order.listing_id }, { onConflict: "user_id,listing_id", ignoreDuplicates: true })
  if (purchaseError) throw purchaseError

  if (order.status !== "paid") {
    const { error } = await admin
      .from("orders")
      .update({
        status: "paid",
        paid_at: new Date().toISOString(),
        bachs_checkout_id: checkout.checkout_id ?? order.bachs_checkout_id,
        bachs_charge_id: checkout.charge?.id ?? checkout.charge?.payment_id ?? null,
      })
      .eq("id", order.id)
    if (error) throw error
  }
}
