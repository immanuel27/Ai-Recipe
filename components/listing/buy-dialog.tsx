"use client"

import * as React from "react"
import { Loader2Icon } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Separator } from "@/components/ui/separator"
import { InsetPanel } from "@/components/shared/inset-panel"
import { MediaImage } from "@/components/shared/media-image"
import { formatPrice } from "@/lib/format"
import { startCheckout } from "@/lib/checkout"
import { supabaseConfigured } from "@/lib/supabase/env"
import type { Listing } from "@/lib/types"

/**
 * Confirms the price, then pays on Bachs checkout (the recipe unlocks when Bachs confirms the
 * payment). Demo mode (no Supabase) fakes it and unlocks locally.
 */
export function BuyDialog({
  listing,
  open,
  onOpenChange,
  onConfirm,
}: {
  listing: Listing
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: () => void
}) {
  const [processing, setProcessing] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function confirm() {
    setError(null)
    setProcessing(true)
    if (supabaseConfigured) {
      // Off to Bachs; we only come back here if it couldn't start
      const problem = await startCheckout(listing.slug)
      setProcessing(false)
      if (problem) setError(problem)
      return
    }
    await new Promise((r) => setTimeout(r, 700))
    setProcessing(false)
    onConfirm()
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !processing && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">Buy this recipe</DialogTitle>
          <DialogDescription>You&apos;ll get instant access to the full recipe.</DialogDescription>
        </DialogHeader>

        <InsetPanel className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <div className="relative size-12 shrink-0 overflow-hidden rounded-md bg-background">
              <MediaImage src={listing.posterUrl} alt="" fill sizes="48px" className="object-cover" />
            </div>
            <span className="line-clamp-2 font-medium">{listing.title}</span>
          </div>
          <Separator />
          <dl className="flex flex-col gap-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Recipe</dt>
              <dd className="tabular-nums">{formatPrice(listing.price)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Service fee</dt>
              <dd className="tabular-nums">{formatPrice(0, { free: false })}</dd>
            </div>
          </dl>
          <Separator />
          <div className="flex items-end justify-between">
            <span className="label-caps">Total</span>
            <span className="text-3xl font-bold tracking-tight tabular-nums">
              {formatPrice(listing.price)}
            </span>
          </div>
        </InsetPanel>

        <DialogFooter className="flex-col gap-3 sm:flex-col">
          <Button size="pill" className="w-full" onClick={confirm} disabled={processing}>
            {processing && <Loader2Icon className="animate-spin" aria-hidden />}
            {processing ? "Opening checkout…" : `Pay ${formatPrice(listing.price)}`}
          </Button>
          {error && <p className="text-center text-sm text-destructive">{error}</p>}
          <p className="text-center text-xs text-muted-foreground">
            {supabaseConfigured
              ? "Secure checkout by Bachs: card, bank transfer or mobile money."
              : "Demo checkout. No payment is taken."}
          </p>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
