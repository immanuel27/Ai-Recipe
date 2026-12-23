"use client"

import * as React from "react"
import Link from "next/link"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import {
  CheckIcon,
  CopyIcon,
  EditStackIcon,
  ImageMissingIcon,
  LockIcon,
  PromptsIcon,
  RecipeSettingsIcon,
} from "@/components/icons"
import { BuyDialog } from "@/components/listing/buy-dialog"
import { unlockHref, useRequireAccount } from "@/components/auth/use-require-account"
import { useOwnedRecipe } from "@/components/shared/use-owned-recipe"
import { useAppStore, userCreatorId } from "@/components/providers/app-store"
import { MediaImage } from "@/components/shared/media-image"
import { RecipeStep as Step, TeaserSnippet, settingsLabel } from "@/components/shared/recipe-steps"
import { ToolBadge } from "@/components/shared/tool-badge"
import { formatCompact, formatPrice } from "@/lib/format"
import type { Listing } from "@/lib/types"
import { cn } from "@/lib/utils"
import { VerifiedBadge } from "@/components/shared/verified-badge"
import { listingTools } from "@/lib/mock/tools"
import { PAYMENTS_ENABLED } from "@/lib/flags"
import { copyPrompt } from "@/lib/copy-prompt"
import { markEngaged } from "@/components/shell/install-prompt"
import { useRouter } from "next/navigation"
import { track } from "@/lib/analytics"
import { guestCopiedToast, hasGuestCopy, spendGuestCopy } from "@/lib/guest-copies"
import { supabaseConfigured } from "@/lib/supabase/env"

/** Fanned like prints; they spread a little more on hover. */
const TAKE_REST = ["-rotate-6", "rotate-1", "rotate-7"]
const TAKE_SPREAD = [
  "group-hover/takes:-translate-x-1 group-hover/takes:-rotate-12",
  "group-hover/takes:-translate-y-1",
  "group-hover/takes:translate-x-1 group-hover/takes:rotate-12",
]

/** What you're buying with a shot: its recipe, what's locked, and the unlock. */
export function RecipeCard({ listing: baseListing, className }: { listing: Listing; className?: string }) {
  const { user, purchased, purchase } = useAppStore()
  const requireAccount = useRequireAccount()
  const [buying, setBuying] = React.useState(false)
  const owned =
    purchased.includes(baseListing.slug) || (!!user && baseListing.creatorId === userCreatorId(user.username))
  // Swap in the full recipe from Supabase once it's theirs
  const listing = useOwnedRecipe(baseListing, owned)
  const { prompts, settings, editStack, failures } = listing.recipe

  function unlock() {
    // Signed out: sign up, then land on the recipe page with it unlocked
    if (!requireAccount("recipe", unlockHref(listing.slug))) return
    if (listing.price === 0) {
      purchase(listing.slug)
      toast.success("Recipe unlocked")
    } else {
      setBuying(true)
    }
  }

  return (
    <section aria-label={`Recipe for ${listing.title}`} className={cn("glass flex flex-col gap-6 rounded-3xl p-6", className)}>
      <header className="flex shrink-0 flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <p className="type-meta text-muted-foreground">The recipe</p>
          <ToolBadge tools={listingTools(listing)} />
        </div>
        <h2 className="type-section text-balance">{listing.title}</h2>
        {listing.verified && <VerifiedBadge tool={listing.tool} />}
      </header>

      <ol className="-mx-2 flex min-h-0 flex-col gap-5 overflow-y-auto px-2">
        <Step
          n={1}
          icon={PromptsIcon}
          label="Prompts"
          count={prompts.length}
          action={<CopyPromptButton listing={listing} owned={owned} onBuy={() => setBuying(true)} />}
        >
          {owned ? (
            // Short preview; Copy (in the step's title) copies them in full
            <ul className="flex flex-col gap-3">
              {prompts.map((p) => (
                <li key={p.label} className="flex flex-col gap-1">
                  <span className="truncate type-meta font-semibold">{p.label}</span>
                  <p className="line-clamp-2 type-meta text-muted-foreground">{p.text || (p.fileUrl ? "Full prompt in a PDF" : "")}</p>
                </li>
              ))}
            </ul>
          ) : (
            <TeaserSnippet text={prompts[0]?.text ?? ""} />
          )}
        </Step>
        <Step n={2} icon={RecipeSettingsIcon} label={settingsLabel(settings)} count={settings.length}>
          <ul className="flex flex-wrap gap-2">
            {settings.slice(0, 4).map((s) => (
              <li key={s.key} className="rounded-md bg-dock px-2 py-1 type-meta">
                <span className="text-muted-foreground">{s.key}</span>{" "}
                <span className="font-semibold">{owned ? s.value : "••••"}</span>
              </li>
            ))}
          </ul>
        </Step>
        <Step n={3} icon={EditStackIcon} label="Edit steps" count={editStack.length}>
          <p className="type-meta text-muted-foreground">{[...new Set(editStack.map((e) => e.tool))].join(", ")}</p>
        </Step>
        <Step n={4} icon={ImageMissingIcon} label="Failed takes" count={failures.length} last>
          <div className="group/takes flex items-center gap-4">
            <ul className="flex shrink-0 items-center pl-1">
              {failures.slice(0, 3).map((f, i, shown) => (
                <li
                  key={i}
                  style={{ zIndex: shown.length - i }}
                  className={cn(
                    "relative size-12 overflow-hidden rounded-xl bg-dock shadow-md ring-2 ring-canvas transition-transform duration-240 ease-standard not-first:-ml-4",
                    TAKE_REST[i],
                    TAKE_SPREAD[i]
                  )}
                >
                  {f.imageUrl && (
                    <MediaImage
                      src={f.imageUrl}
                      alt={owned ? f.note : ""}
                      fill
                      sizes="48px"
                      className={cn("object-cover", !owned && "scale-125 blur-sm saturate-50")}
                    />
                  )}
                  {!owned && <span aria-hidden className="absolute inset-0 bg-scrim/25" />}
                  {i === shown.length - 1 && failures.length > shown.length && (
                    <span className="absolute inset-0 flex items-center justify-center bg-scrim/55 type-meta font-semibold text-on-media">
                      +{failures.length - shown.length}
                    </span>
                  )}
                </li>
              ))}
            </ul>
            {owned ? (
              <p className="line-clamp-2 type-meta text-muted-foreground">{failures[0]?.note}</p>
            ) : (
              <p className="flex items-center gap-2 type-meta text-muted-foreground">
                <LockIcon aria-hidden weight="fill" className="size-3.5 shrink-0" />
                What went wrong unlocks with the recipe
              </p>
            )}
          </div>
        </Step>
      </ol>

      <footer className="flex shrink-0 flex-col gap-4 border-t border-glass-border pt-5">
        <div className="flex items-baseline justify-between gap-4">
          {PAYMENTS_ENABLED && <span className="type-title tabular-nums">{formatPrice(listing.price)}</span>}
          <span className="type-meta text-muted-foreground">
            Unlocked by {formatCompact(listing.stats.sales)}
          </span>
        </div>
        {owned ? (
          <Button asChild size="pill" className="w-full">
            <Link href={`/r/${listing.slug}`}>View full recipe</Link>
          </Button>
        ) : (
          <Button size="pill" className="w-full" onClick={unlock}>
            {listing.price === 0 ? "Get free recipe" : "Unlock recipe"}
          </Button>
        )}
      </footer>

      <BuyDialog
        listing={listing}
        open={buying}
        onOpenChange={setBuying}
        onConfirm={() => {
          purchase(listing.slug)
          setBuying(false)
          toast.success("Recipe unlocked")
        }}
      />
    </section>
  )
}

/**
 * One tap copies every prompt in full, even from the locked preview: it fetches
 * the full recipe and unlocks it (free) so the creator still gets the unlock.
 */
function CopyPromptButton({ listing, owned, onBuy }: { listing: Listing; owned: boolean; onBuy: () => void }) {
  const { purchase, user } = useAppStore()
  const requireAccount = useRequireAccount()
  const router = useRouter()
  const [state, setState] = React.useState<"idle" | "copying" | "copied">("idle")
  // Signed out with a free copy left: copy now, ask for an account later
  const guest = !user && supabaseConfigured

  React.useEffect(() => {
    if (state !== "copied") return
    const t = window.setTimeout(() => setState("idle"), 2000)
    return () => window.clearTimeout(t)
  }, [state])

  async function copy() {
    if (state === "copying") return
    const freeCopy = guest && listing.price === 0 && hasGuestCopy()
    if (!owned && !freeCopy && !requireAccount("recipe", unlockHref(listing.slug))) return
    if (!owned && listing.price > 0) return onBuy()
    setState("copying")
    const result = await copyPrompt(listing)
    if (result === "copied") {
      setState("copied")
      track("prompt_copied", { slug: listing.slug, where: "recipe_card", guest: freeCopy })
      if (freeCopy) {
        guestCopiedToast(spendGuestCopy())
        return
      }
      toast.success("Prompt copied")
      if (!owned) purchase(listing.slug)
      markEngaged()
      return
    }
    setState("idle")
    if (result === "pdf") toast("This prompt is in a PDF. Opening the recipe…")
    router.push(`/r/${listing.slug}`)
  }

  return (
    <button
      type="button"
      onClick={() => void copy()}
      aria-label="Copy prompt"
      className="glass-button flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 type-meta font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {state === "copied" ? <CheckIcon aria-hidden className="size-4" /> : <CopyIcon aria-hidden className={cn("size-4", state === "copying" && "animate-pulse")} />}
      {state === "copied" ? "Copied" : "Copy"}
    </button>
  )
}
