import { NextResponse, type NextRequest } from "next/server"

import { getCatalog } from "@/lib/data"
import { canEmbed } from "@/lib/embed-check"

/**
 * GET /api/embed-check?slug=<listing> → { embeddable }
 * Only checks a listing's own live site (never an arbitrary URL), cached a day.
 */
export async function GET(request: NextRequest) {
  const slug = request.nextUrl.searchParams.get("slug") ?? ""
  const { listings } = await getCatalog()
  const liveUrl = listings.find((l) => l.slug === slug)?.liveUrl
  const embeddable = liveUrl ? await canEmbed(liveUrl) : false
  return NextResponse.json(
    { embeddable },
    { headers: { "cache-control": "public, max-age=600, s-maxage=3600, stale-while-revalidate=86400" } }
  )
}
