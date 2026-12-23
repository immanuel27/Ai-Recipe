import { connection } from "next/server"

import { Reels, type FeedEntry } from "@/components/discover/reels"
import { VideoIcon } from "@/components/icons"
import { EmptyState } from "@/components/shared/empty-state"
import { getCatalog, getFeedListings } from "@/lib/data"
import { getXPosts } from "@/lib/from-x"

/**
 * Discover. Since 2026-12-17 (founder's call) the feed is shuffled on every visit: real
 * creators' posts and From X posts mixed together, with the pinned From X posts first for
 * now (until more creators post), then any seeded demo posts in their usual order.
 */
/** From X post slugs shown first, in this order (founder's pick: VibloAI's grabs attention, 2026-12-23) */
const PINNED_X_SLUGS = ["vibloai-079359", "john-my07-352433"]
/** From X posts placed further down at a fixed spot (0 = first): Tom's calmer walk is 4th */
const PLACED_X_SLUGS: Record<string, number> = { "tomw852-271963": 3 }
/** With nothing pinned (or pinned posts removed), still open on a From X post */
const X_POST_FIRST = true

export default async function DiscoverPage() {
  // A new order for every visit
  await connection()
  const [feed, { creators }, xPosts] = await Promise.all([getFeedListings(), getCatalog(), getXPosts()])

  const real: FeedEntry[] = []
  const demo: FeedEntry[] = []
  for (const listing of feed) {
    const creator = creators.find((c) => c.id === listing.creatorId)
    if (creator) (listing.demo ? demo : real).push({ listing, creator })
  }
  const fromX: FeedEntry[] = xPosts.map((xPost) => ({ xPost }))

  const slugOf = (e: FeedEntry) => ("xPost" in e ? e.xPost.slug : "")
  const pinned = PINNED_X_SLUGS.flatMap((slug) => fromX.filter((e) => slugOf(e) === slug))
  const placed = fromX.filter((e) => slugOf(e) in PLACED_X_SLUGS)
  let mixed = shuffle([...real, ...fromX.filter((e) => !pinned.includes(e) && !placed.includes(e))])
  if (pinned.length > 0) mixed = [...pinned, ...mixed]
  else if (X_POST_FIRST) {
    const first = mixed.findIndex((e) => "xPost" in e)
    if (first > 0) mixed = [mixed[first]!, ...mixed.slice(0, first), ...mixed.slice(first + 1)]
  }
  for (const entry of placed) mixed.splice(PLACED_X_SLUGS[slugOf(entry)]!, 0, entry)
  const items = [...mixed, ...demo]

  if (items.length === 0) {
    return (
      <div className="flex flex-1 items-center justify-center px-4 py-16">
        <EmptyState
          icon={VideoIcon}
          title="Nothing to discover yet"
          description="Be the first to share the recipe behind your shot."
          action={{ label: "Create a listing", href: "/sell" }}
        />
      </div>
    )
  }

  return <Reels items={items} />
}

/** Fisher–Yates */
function shuffle<T>(list: T[]) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[list[i], list[j]] = [list[j]!, list[i]!]
  }
  return list
}
