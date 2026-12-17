import { NextResponse } from "next/server"

import { failFrom, refreshSeller, sellerContext, sellerJson } from "@/lib/seller"

/** POST → { status, chargesReady, payoutsReady }: the signed-in creator's Bachs verification, fresh. */
export async function POST() {
  const ctx = await sellerContext()
  if ("error" in ctx) return ctx.error
  if (!ctx.row) return NextResponse.json(sellerJson(null))
  try {
    return NextResponse.json(sellerJson(await refreshSeller(ctx.admin, ctx.row)))
  } catch (error) {
    return failFrom(error, "Couldn't check your verification right now.")
  }
}
