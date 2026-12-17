import { NextResponse } from "next/server"

import {
  BachsError,
  type BachsEvent,
  type CheckoutDetails,
  getAccount,
  isPaidStatus,
  sellerStatus,
  verifyWebhook,
} from "@/lib/bachs"
import { ORDER_COLUMNS, type OrderRow, settlePaidOrder } from "@/lib/orders"
import { createServiceClient } from "@/lib/supabase/service"

/**
 * Bachs webhooks (Developer Portal → Webhooks, event source "all" so creator-account events come
 * too). Deliveries are at least once and can arrive out of order, so every handler is idempotent.
 * Answer 2xx fast; a 5xx makes Bachs retry (1, 5, 15, 60 min).
 *
 * Recipes are sold as DIRECT charges on the creator's Bachs seller account, so payment events
 * arrive as Connect events (top-level `account` = the creator's account).
 *
 * - checkout.completed (payment_status "paid") → record the purchase: the recipe unlocks
 *   (/api/checkout/confirm does the same from the buyer's return page, in case this is missed)
 * - checkout.expired → close the order
 * - capability.updated / account.updated → re-read the creator's verification (can they sell?)
 * - payout_destination.approved → the creator added a bank to be paid to
 */
export async function POST(request: Request) {
  const raw = await request.text()
  let event: BachsEvent
  try {
    event = verifyWebhook(raw, request.headers.get("x-bachs-signature-v2"))
  } catch (error) {
    const status = error instanceof BachsError ? error.status : 400
    return NextResponse.json({ error: "Invalid signature" }, { status })
  }

  try {
    switch (event.type) {
      case "checkout.completed":
        await checkoutCompleted(event)
        break
      case "checkout.expired":
        await closeOrder(event, "expired")
        break
      case "capability.updated":
      case "account.updated":
        await sellerChanged(event)
        break
      case "payout_destination.approved":
        await payoutReady(event)
        break
    }
  } catch (error) {
    console.error(`Bachs webhook ${event.type} ${event.id} failed`, error)
    return NextResponse.json({ error: "Handler failed" }, { status: 500 })
  }
  return NextResponse.json({ received: true })
}

async function checkoutCompleted(event: BachsEvent) {
  const data = event.data as CheckoutDetails
  if (!isPaidStatus(data.payment_status)) return
  const admin = createServiceClient()

  // `reference` is our order id; fall back to the checkout id
  const query = admin.from("orders").select(ORDER_COLUMNS)
  const { data: order } = data.reference
    ? await query.eq("id", data.reference).maybeSingle<OrderRow>()
    : await query.eq("bachs_checkout_id", data.checkout_id ?? "").maybeSingle<OrderRow>()
  if (!order) throw new Error(`No order for checkout ${data.checkout_id}`)
  if (data.currency !== order.currency) {
    console.warn(`Order ${order.id} paid in ${data.amount} ${data.currency} (priced ${order.amount_cents} ${order.currency})`)
  }
  await settlePaidOrder(admin, order, data, event.account)
}

async function closeOrder(event: BachsEvent, status: "expired" | "failed") {
  const data = event.data as CheckoutDetails
  if (!data.checkout_id) return
  await createServiceClient().from("orders").update({ status }).eq("bachs_checkout_id", data.checkout_id).eq("status", "open")
}

async function payoutReady(event: BachsEvent) {
  const data = event.data as { is_usable?: boolean; status?: string }
  const accountId = event.account
  if (!accountId || data.status !== "approved" || data.is_usable === false) return
  await createServiceClient()
    .from("payout_accounts")
    .update({ payouts_ready: true, updated_at: new Date().toISOString() })
    .eq("bachs_account_id", accountId)
}

async function sellerChanged(event: BachsEvent) {
  const accountId = event.account ?? (event.data as { account?: string }).account
  if (!accountId) return
  const admin = createServiceClient()
  const { data: row } = await admin
    .from("payout_accounts")
    .select("profile_id")
    .eq("bachs_account_id", accountId)
    .maybeSingle()
  if (!row) return
  // Events arrive out of order and carry old capability names: read the account itself
  const { status, chargesReady } = sellerStatus(await getAccount(accountId))
  await admin
    .from("payout_accounts")
    .update({ status, charges_ready: chargesReady, updated_at: new Date().toISOString() })
    .eq("bachs_account_id", accountId)
}
