import { NextResponse } from "next/server"

import { bachsLive, createAccountLink, createSellerAccount } from "@/lib/bachs"
import { fail, failFrom, sellerContext } from "@/lib/seller"

const NAME_RE = /^[\p{L}][\p{L}\p{M}' .-]{0,59}$/u
/** Bachs verifies Nigerian sellers today (BVN + NIN); more countries later */
const COUNTRIES = new Set(["NG"])

/**
 * POST { firstName, lastName, country } → { url }: create the creator's Bachs seller account
 * (first time) and a one-time Bachs page for the ID check (BVN, NIN, selfie). Bachs tells us the
 * result by webhook (capability.updated / account.updated) and /api/seller/status re-checks.
 */
export async function POST(request: Request) {
  const ctx = await sellerContext()
  if ("error" in ctx) return ctx.error
  const { admin, profile, user } = ctx
  let row = ctx.row
  if (row?.status === "ready") return fail("You're already verified.", 409)

  try {
    if (!row) {
      const body = (await request.json().catch(() => ({}))) as { firstName?: string; lastName?: string; country?: string }
      const firstName = body.firstName?.trim() ?? ""
      const lastName = body.lastName?.trim() ?? ""
      const country = body.country?.trim().toUpperCase() ?? ""
      if (!NAME_RE.test(firstName) || !NAME_RE.test(lastName)) return fail("Enter your first and last name.", 400)
      if (!COUNTRIES.has(country)) return fail("Selling is open to creators in Nigeria for now.", 400)

      const account = await createSellerAccount({
        profileId: profile.id,
        email: user.email,
        displayName: profile.display_name || profile.username,
        firstName,
        lastName,
        country,
      })
      const fresh = {
        profile_id: profile.id,
        bachs_account_id: account.id,
        status: "pending" as const,
        charges_ready: false,
        payouts_ready: false,
        livemode: bachsLive,
        account_kind: "seller" as const,
      }
      // Replaces an old sandbox/live or payouts-only row: they can't take payments here
      const { error } = await admin.from("payout_accounts").upsert({ ...fresh, updated_at: new Date().toISOString() })
      if (error) throw error
      row = fresh
    }

    const origin = new URL(request.url).origin
    const link = await createAccountLink(
      row.bachs_account_id,
      row.status === "restricted" ? "update" : "onboarding",
      `${origin}/profile/payouts?verify=done`,
      `${origin}/profile/payouts?verify=retry`
    )
    return NextResponse.json({ url: link.url })
  } catch (error) {
    return failFrom(error, "Verification is unavailable right now.")
  }
}
