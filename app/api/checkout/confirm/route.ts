import { NextResponse } from "next/server"

import { bachsConfigured, bachsLive, getCheckout, isPaidStatus } from "@/lib/bachs"
import { PAYMENTS_ENABLED } from "@/lib/flags"
import { ORDER_COLUMNS, type OrderRow, settlePaidOrder } from "@/lib/orders"
import { createServiceClient } from "@/lib/supabase/service"
import { createClient } from "@/lib/supabase/server"

/** Only orders this recent are re-checked from the recipe page (checkouts expire after 60 min) */
const RECHECK_HOURS = 24

/**
 * POST { orderId } (back from Bachs) or { slug } (opening a recipe they started paying for)
 * → { status: "paid" | "open" | "expired" | "none" }.
 *
 * The backup to the webhook: asks Bachs directly whether the buyer's checkout was paid and, if
 * so, records the purchase the same way the webhook does. So a missed or late webhook never
 * leaves someone who paid without their recipe.
 */
export async function POST(request: Request) {
  if (!PAYMENTS_ENABLED || !bachsConfigured) return json("none")

  const body = (await request.json().catch(() => ({}))) as { orderId?: string; slug?: string }
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 })

  const admin = createServiceClient()
  let order: OrderRow | null = null
  if (body.orderId && /^[0-9a-f-]{36}$/i.test(body.orderId)) {
    const { data } = await admin
      .from("orders")
      .select(ORDER_COLUMNS)
      .eq("id", body.orderId)
      .eq("user_id", user.id)
      .maybeSingle<OrderRow>()
    order = data
  } else if (body.slug) {
    const { data: listing } = await admin.from("listings").select("id").eq("slug", body.slug).maybeSingle()
    if (!listing) return json("none")
    // Their newest unfinished order for this recipe, if any
    const { data } = await admin
      .from("orders")
      .select(ORDER_COLUMNS)
      .eq("user_id", user.id)
      .eq("listing_id", listing.id)
      .eq("status", "open")
      .eq("livemode", bachsLive)
      .gte("created_at", new Date(Date.now() - RECHECK_HOURS * 3600_000).toISOString())
      .not("bachs_checkout_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle<OrderRow>()
    order = data
  }
  if (!order) return json("none")
  if (order.status === "paid") return json("paid")
  if (order.status !== "open" || !order.bachs_checkout_id || !order.bachs_account_id) return json(order.status === "open" ? "open" : "expired")

  try {
    const checkout = await getCheckout(order.bachs_checkout_id, order.bachs_account_id)
    // The checkout must be the one we made for this order
    if (checkout.reference && checkout.reference !== order.id) {
      console.error(`Checkout ${order.bachs_checkout_id} reference ${checkout.reference} ≠ order ${order.id}`)
      return json("open")
    }
    if (checkout.status === "completed" && isPaidStatus(checkout.payment_status)) {
      await settlePaidOrder(admin, order, { ...checkout, checkout_id: order.bachs_checkout_id })
      return json("paid")
    }
    if (checkout.status === "expired") {
      await admin.from("orders").update({ status: "expired" }).eq("id", order.id).eq("status", "open")
      return json("expired")
    }
    return json("open")
  } catch (error) {
    // Bachs unreachable: the webhook may still arrive; the page keeps checking
    console.error(`Confirming order ${order.id} failed`, error)
    return json("open")
  }
}

function json(status: "paid" | "open" | "expired" | "none") {
  return NextResponse.json({ status })
}
