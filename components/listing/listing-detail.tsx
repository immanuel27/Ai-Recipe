"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import { BuyDialog } from "@/components/listing/buy-dialog"
import { FailuresGallery } from "@/components/listing/failures-gallery"
import { DeletePostDialog } from "@/components/listing/delete-post-dialog"
import { ListingMedia } from "@/components/listing/listing-media"
import { MediaCreditLine } from "@/components/listing/media-credit"
import { PurchaseCard } from "@/components/listing/purchase-card"
import { RecipeBreadcrumb } from "@/components/listing/recipe-breadcrumb"
import { WhatsInside } from "@/components/listing/whats-inside"
import { usePaidReturn } from "@/components/listing/use-paid-return"
import { unlockHref, useRequireAccount } from "@/components/auth/use-require-account"
import { CommentsPanel } from "@/components/comments/comments-panel"
import { MasonryTile } from "@/components/explore/masonry-tile"
import { InsetPanel } from "@/components/shared/inset-panel"
import { useOwnedRecipe } from "@/components/shared/use-owned-recipe"
import { useAppStore, userCreatorId } from "@/components/providers/app-store"
import { profileHref } from "@/lib/profile"
import type { Creator, Listing } from "@/lib/types"

export function ListingDetail({
  listing: baseListing,
  creator,
  more,
}: {
  listing: Listing
  creator: Creator
  more: Listing[]
}) {
  const { purchased, purchase, user, hydrated } = useAppStore()
  const requireAccount = useRequireAccount()
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [deleteOpen, setDeleteOpen] = React.useState(false)
  const router = useRouter()
  const isOwner = !!user && baseListing.creatorId === userCreatorId(user.username)
  const unlocked = isOwner || purchased.includes(baseListing.slug)
  // Swap in the full recipe from Supabase once it's theirs
  const listing = useOwnedRecipe(baseListing, unlocked)

  function revealRecipe() {
    requestAnimationFrame(() =>
      document.getElementById("recipe")?.scrollIntoView({ block: "start" })
    )
  }

  function onBuy() {
    // Signed out: sign up first, then come back here and it unlocks
    if (!requireAccount("recipe", unlockHref(listing.slug))) return
    if (listing.price === 0) {
      purchase(listing.slug)
      toast.success("Recipe unlocked")
      revealRecipe()
    } else {
      setDialogOpen(true)
    }
  }

  // Back from paying on Bachs (or paid earlier and never came back): unlock once confirmed
  usePaidReturn({ slug: baseListing.slug, price: baseListing.price, unlocked }, revealRecipe)

  // Back from signing up to get this recipe (?unlock=1): unlock it now
  const unlockOnArrival = React.useRef(true)
  React.useEffect(() => {
    if (!hydrated || !unlockOnArrival.current) return
    unlockOnArrival.current = false
    const url = new URL(window.location.href)
    if (!url.searchParams.has("unlock")) return
    url.searchParams.delete("unlock")
    window.history.replaceState(window.history.state, "", url)
    // Free recipes unlock straight away; paid ones wait for the Buy button
    if (user && !unlocked && listing.price === 0) {
      purchase(listing.slug)
      toast.success("Recipe unlocked")
      revealRecipe()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival
  }, [hydrated])

  function onConfirm() {
    purchase(listing.slug)
    setDialogOpen(false)
    toast.success("Purchase complete: recipe unlocked")
    revealRecipe()
  }

  return (
    <>
      <div className="mb-6 md:mb-8">
        <RecipeBreadcrumb listing={listing} />
      </div>
      {listing.archived && (
        <InsetPanel className="mb-6 text-sm text-muted-foreground">
          {isOwner
            ? "You deleted this post. Only you and the people who bought it can still see it."
            : "The creator removed this post. You can still see it because you bought it."}
        </InsetPanel>
      )}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-8">
        <div className="flex flex-col gap-2 lg:col-start-1">
          <ListingMedia listing={listing} />
          {listing.credit && <MediaCreditLine credit={listing.credit} />}
        </div>
        <div className="lg:sticky lg:top-6 lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:self-start">
          <PurchaseCard
            listing={listing}
            creator={creator}
            unlocked={unlocked}
            isOwner={isOwner}
            onDelete={() => setDeleteOpen(true)}
            onBuy={onBuy}
          />
        </div>
        <div className="lg:col-start-1">
          <WhatsInside listing={listing} unlocked={unlocked} onBuy={onBuy} />
        </div>
        <div className="lg:col-start-1">
          <FailuresGallery failures={listing.recipe.failures} unlocked={unlocked} />
        </div>
        <section aria-labelledby="comments-heading" className="glass flex flex-col gap-5 rounded-3xl p-6 md:p-8 lg:col-start-1">
          <h2 id="comments-heading" className="type-section">
            Comments
          </h2>
          <CommentsPanel listing={listing} />
        </section>
      </div>

      {/* Only when there is more to see */}
      {more.length > 0 && (
        <section className="mt-12 flex flex-col gap-6" aria-labelledby="more-heading">
          <div className="flex items-center justify-between gap-4">
            <h2 id="more-heading" className="type-section">
              More from {creator.displayName}
            </h2>
            <Link
              href={profileHref(creator.username)}
              className="glass-button shrink-0 rounded-full px-4 py-2 type-body font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              See all
            </Link>
          </div>
          <ul className="columns-2 gap-1.5 md:columns-3 md:gap-2.5 xl:columns-4">
            {more.slice(0, 8).map((l) => (
              <MasonryTile key={l.id} listing={l} creator={creator} size={null} />
            ))}
          </ul>
        </section>
      )}

      {isOwner && (
        <DeletePostDialog
          listing={listing}
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          onDeleted={() => {
            router.push("/profile")
            router.refresh()
          }}
        />
      )}

      <BuyDialog
        listing={listing}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onConfirm={onConfirm}
      />
    </>
  )
}
