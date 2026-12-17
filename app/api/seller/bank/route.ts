import { NextResponse } from "next/server"

import { createAccountLink } from "@/lib/bachs"
import { fail, failFrom, sellerContext } from "@/lib/seller"

/** POST → { url }: a one-time Bachs page where a verified creator adds (or changes) their payout bank. */
export async function POST(request: Request) {
  const ctx = await sellerContext()
  if ("error" in ctx) return ctx.error
  if (!ctx.row) return fail("Verify with Bachs first.", 400)
  try {
    const origin = new URL(request.url).origin
    const link = await createAccountLink(
      ctx.row.bachs_account_id,
      "payout_destination",
      `${origin}/profile/payouts?bank=done`,
      `${origin}/profile/payouts?bank=retry`
    )
    return NextResponse.json({ url: link.url })
  } catch (error) {
    return failFrom(error, "Couldn't open Bachs right now.")
  }
}
