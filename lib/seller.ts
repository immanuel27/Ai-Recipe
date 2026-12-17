import "server-only"

import { NextResponse } from "next/server"

import { BachsError, bachsConfigured, bachsLive, getAccount, sellerStatus } from "@/lib/bachs"
import { PAYMENTS_ENABLED } from "@/lib/flags"
import { createClient } from "@/lib/supabase/server"
import { createServiceClient } from "@/lib/supabase/service"

/** A creator's Bachs seller account row (public.payout_accounts) */
export type SellerRow = {
  profile_id: string
  bachs_account_id: string
  status: "none" | "pending" | "restricted" | "rejected" | "ready"
  charges_ready: boolean
  payouts_ready: boolean
  livemode: boolean
  account_kind: "seller" | "payouts_only"
}

/** What the browser gets back about the signed-in creator */
export function sellerJson(row: SellerRow | null) {
  return {
    status: row ? row.status : "none",
    chargesReady: !!row?.charges_ready,
    payoutsReady: !!row?.payouts_ready,
  }
}

export function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status })
}

export function failFrom(error: unknown, fallback: string) {
  console.error(fallback, error)
  return fail(error instanceof BachsError && error.status < 500 ? error.message : fallback, 502)
}

/**
 * The signed-in creator, their profile and their current seller account (only one usable in this
 * environment: a sandbox account is ignored on live and the reverse, and old payouts-only accounts
 * can't take payments). Returns a Response when the request can't go on.
 */
export async function sellerContext() {
  if (!PAYMENTS_ENABLED || !bachsConfigured) return { error: fail("Selling isn't switched on yet.", 503) }
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user?.email) return { error: fail("Sign in first.", 401) }

  const admin = createServiceClient()
  const { data: profile } = await admin
    .from("profiles")
    .select("id, username, display_name")
    .eq("auth_user_id", user.id)
    .maybeSingle()
  if (!profile) return { error: fail("Finish creating your profile first.", 400) }

  const { data } = await admin.from("payout_accounts").select("*").eq("profile_id", profile.id).maybeSingle()
  const row = data as SellerRow | null
  const usable = row && row.livemode === bachsLive && row.account_kind === "seller" ? row : null
  return { user: { id: user.id, email: user.email }, profile, admin, row: usable, staleRow: !!row && !usable }
}

/** Ask Bachs where the account is and save it (webhooks do the same; this covers a missed one). */
export async function refreshSeller(admin: ReturnType<typeof createServiceClient>, row: SellerRow) {
  const account = await getAccount(row.bachs_account_id)
  const { status, chargesReady } = sellerStatus(account)
  const next = { ...row, status, charges_ready: chargesReady }
  if (status !== row.status || chargesReady !== row.charges_ready) {
    await admin
      .from("payout_accounts")
      .update({ status, charges_ready: chargesReady, updated_at: new Date().toISOString() })
      .eq("profile_id", row.profile_id)
  }
  return next
}
