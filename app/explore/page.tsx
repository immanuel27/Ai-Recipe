import type { Metadata } from "next"
import Link from "next/link"

import { Logo } from "@/components/shell/logo"
import { ExploreChips } from "@/components/explore/explore-chips"
import { ExploreSidebar } from "@/components/explore/explore-sidebar"
import { ExploreFeed, type FeedItem, type XFeedItem } from "@/components/explore/explore-feed"
import { ExploreSearch } from "@/components/explore/explore-search"
import { filterListings, getCatalog, getFeedListings } from "@/lib/data"
import { isBrowsing, parseExploreParams } from "@/lib/explore-params"
import { getXPosts, type XPost } from "@/lib/from-x"
import { posterSize } from "@/lib/poster-size"
import { listingTools } from "@/lib/mock/tools"

export const metadata: Metadata = { title: "Explore" }

export default async function ExplorePage(props: PageProps<"/explore">) {
  const sp = await props.searchParams
  const filters = parseExploreParams(sp)
  const browsing = isBrowsing(filters)
  const [feed, { creators }, xPosts] = await Promise.all([getFeedListings(), getCatalog(), getXPosts()])
  const results = filterListings([...feed], filters, creators)

  // From X posts join the plain browse views (no search, tool, style or paid-price filter):
  // videos on All/Videos, motion graphics on All/Motion graphics. Always labelled as from X.
  const showX =
    !filters.q && filters.tool === "all" && !filters.tag && (filters.price === "any" || filters.price === "free")
  const xMatches = showX
    ? xPosts.filter((p) => filters.type === "all" || filters.type === p.kind)
    : []
  const mixed = mixInXPosts(
    results.map((l) => ({ listing: l, creator: creators.find((c) => c.id === l.creatorId), size: posterSize(l.posterUrl) })),
    xMatches
  )
  // Trending is a mix: no creator gets a run of tiles (Newest and Price keep their strict order)
  const items = filters.sort === "trending" ? spreadCreators(mixed) : mixed

  const toolCounts: Record<string, number> = {}
  for (const l of feed) for (const t of listingTools(l)) toolCounts[t] = (toolCounts[t] ?? 0) + 1

  return (
    <>
      <div className="grid w-full gap-6 px-3 pt-4 pb-16 md:px-6 md:pt-8 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-x-12 lg:px-10">
        <aside aria-label="Browse recipes" className="hidden lg:sticky lg:top-8 lg:block lg:self-start">
          <ExploreSidebar filters={filters} toolCounts={toolCounts} />
        </aside>

        <div className="flex min-w-0 flex-col gap-8">
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-4">
              {/* One row with the sidebar's logo: the title (phones get the logo here) */}
              <div className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-4">
                <div className="lg:hidden">
                  <Logo />
                </div>
                <h1 className="col-span-2 type-headline lg:col-span-1 lg:col-start-1 lg:row-start-1">
                  Steal the Recipy, make it your own.
                </h1>
              </div>
              <ExploreSearch filters={filters} />
            </div>
            <ExploreChips filters={filters} count={items.length} filtered={!browsing} />
          </div>

          {items.length > 0 ? (
            <ExploreFeed
              items={items}
              initialSlug={typeof sp.r === "string" ? sp.r : undefined}
            />
          ) : (
            <div className="glass flex flex-col items-center gap-4 rounded-3xl px-6 py-16 text-center">
              {filters.type === "website" ? (
                <>
                  <p className="type-section">No website recipes yet</p>
                  <p className="max-w-md type-read text-muted-foreground">
                    Built a site with ChatGPT, Claude, Lovable, Figma Make or Framer? Be the first to sell how.
                  </p>
                  <Link href="/sell" className="glass-button rounded-full px-5 py-2 font-semibold">
                    Post a website recipe
                  </Link>
                </>
              ) : filters.type === "motion" ? (
                <>
                  <p className="type-section">No motion graphics yet</p>
                  <p className="max-w-md type-read text-muted-foreground">
                    Made an animation with Claude Code, Cursor, Remotion or After Effects? Be the first to share how.
                  </p>
                  <Link href="/sell" className="glass-button rounded-full px-5 py-2 font-semibold">
                    Post motion graphics
                  </Link>
                </>
              ) : (
                <>
                  <p className="type-section">Nothing matches yet</p>
                  <p className="max-w-md type-read text-muted-foreground">
                    Try a broader style, another tool, or clear the filters to see every recipe.
                  </p>
                  <Link href="/explore" className="glass-button rounded-full px-5 py-2 font-semibold">
                    See all recipes
                  </Link>
                </>
              )}
            </div>
          )}
        </div>

      </div>
    </>
  )
}

/** From X posts spread evenly through the recipes, so neither side bunches up */
function mixInXPosts(recipes: FeedItem[], xPosts: XPost[]): (FeedItem | XFeedItem)[] {
  const xs: XFeedItem[] = xPosts.map((p) => ({
    xPost: p,
    size: p.width && p.height ? { width: p.width, height: p.height } : null,
  }))
  if (recipes.length === 0) return xs
  const out: (FeedItem | XFeedItem)[] = []
  let placed = 0
  recipes.forEach((r, i) => {
    out.push(r)
    const due = Math.round(((i + 1) * xs.length) / recipes.length)
    while (placed < due) out.push(xs[placed++]!)
  })
  return out
}

/**
 * Spread each creator's tiles evenly down the page (smooth weighted round-robin): a creator
 * with a quarter of the posts gets about every fourth tile, from top to bottom, instead of a
 * run at the top or the end. Each creator's own posts keep their order; ties go to whoever
 * came first in the original order.
 */
function spreadCreators<T extends FeedItem | XFeedItem>(items: T[]): T[] {
  const key = (item: T) => ("xPost" in item ? `x:${item.xPost.authorHandle.toLowerCase()}` : item.listing.creatorId)
  const queues = new Map<string, T[]>()
  for (const item of items) {
    const k = key(item)
    queues.set(k, [...(queues.get(k) ?? []), item])
  }
  const weight = new Map([...queues].map(([k, q]) => [k, q.length]))
  const credit = new Map([...queues.keys()].map((k) => [k, 0]))
  const out: T[] = []
  while (out.length < items.length) {
    let best: string | undefined
    let total = 0
    for (const [k, q] of queues) {
      if (!q.length) continue
      total += weight.get(k)!
      credit.set(k, credit.get(k)! + weight.get(k)!)
      // Map order is first appearance, so ">" keeps the earlier creator on a tie
      if (best === undefined || credit.get(k)! > credit.get(best)!) best = k
    }
    out.push(queues.get(best!)!.shift()!)
    credit.set(best!, credit.get(best!)! - total)
  }
  return out
}
