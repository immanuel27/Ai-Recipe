import { NextResponse } from "next/server"

import { BachsError, PLATFORM_FEE_RATE, bachsConfigured, bachsLive, createRecipeCheckout } from "@/lib/bachs"
import { PAYMENTS_ENABLED } from "@/lib/flags"
import { createServiceClient } from "@/lib/supabase/service"
import { createClient } from "@/lib/supabase/server"

/**
 * POST { slug } → { checkoutUrl }: start a Bachs checkout for a paid recipe. The price, the
 * creator's payout account and the split all come from the database, never the browser. The
 * recipe unlocks when Bachs's webhook says it's paid (app/api/webhooks/bachs).
 */
export async function POST(request: Request) {
  if (!PAYMENTS_ENABLED || !bachsConfigured) return fail("Payments aren't switched on yet.", 503)

  const { slug } = (await request.json().catch(() => ({}))) as { slug?: string }
  if (!slug) return fail("Missing recipe.", 400)

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return fail("Sign in to buy this recipe.", 401)

  const admin = createServiceClient()
  const { data: listing } = await admin
    .from("listings")
    .select("id, slug, title, price_cents, archived_at, creator_id, profiles!listings_creator_id_fkey(auth_user_id)")
    .eq("slug", slug)
    .maybeSingle()
  if (!listing || listing.archived_at) return fail("This recipe isn't available.", 404)
  if (listing.price_cents <= 0) return fail("This recipe is free.", 400)

  const creator = listing.profiles as unknown as { auth_user_id: string | null } | null
  if (creator?.auth_user_id === user.id) return fail("This is your own recipe.", 400)

  const { data: owned } = await admin
    .from("purchases")
    .select("listing_id")
    .eq("user_id", user.id)
    .eq("listing_id", listing.id)
    .maybeSingle()
  if (owned) return fail("You already own this recipe.", 409)

  const { data: payout } = await admin
    .from("payout_accounts")
    .select("bachs_account_id, charges_ready, account_kind, livemode")
    .eq("profile_id", listing.creator_id)
    .maybeSingle()
  if (!payout?.charges_ready || payout.account_kind !== "seller" || payout.livemode !== bachsLive) {
    return fail("This creator can't take payments yet.", 409)
  }

  const amountCents = listing.price_cents
  const platformFeeCents = Math.round(amountCents * PLATFORM_FEE_RATE)

  const { data: order, error: orderError } = await admin
    .from("orders")
    .insert({
      user_id: user.id,
      listing_id: listing.id,
      amount_cents: amountCents,
      platform_fee_cents: platformFeeCents,
      currency: "USD",
      livemode: bachsLive,
      bachs_account_id: payout.bachs_account_id,
    })
    .select("id")
    .single()
  if (orderError || !order) return fail("Couldn't start checkout. Try again.", 500)

  // Bachs refuses localhost return links, so a local sandbox test comes back to the live site;
  // the webhook (via `bachs listen`) still records the purchase.
  const requestOrigin = new URL(request.url).origin
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(requestOrigin)
  const origin = isLocal && !bachsLive ? "https://airecipy.com" : requestOrigin
  const back = `${origin}/r/${listing.slug}`
  try {
    const session = await createRecipeCheckout({
      orderId: order.id,
      title: listing.title,
      amountCents,
      platformFeeCents,
      sellerAccountId: payout.bachs_account_id,
      email: user.email,
      successUrl: `${back}?paid=${order.id}`,
      cancelUrl: back,
      metadata: { order_id: order.id, listing_id: listing.id, user_id: user.id },
    })
    await admin.from("orders").update({ bachs_checkout_id: session.checkout_id }).eq("id", order.id)
    return NextResponse.json({ checkoutUrl: session.checkout_url, orderId: order.id })
  } catch (error) {
    await admin.from("orders").update({ status: "failed" }).eq("id", order.id)
    console.error("Bachs checkout failed", error)
    return fail(error instanceof BachsError && error.status < 500 ? error.message : "Checkout is unavailable right now.", 502)
  }
}

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status })
}
