"use client"

import { createClient } from "@/lib/supabase/client"
import { friendlyError } from "@/lib/supabase/errors"
import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2Icon } from "lucide-react"
import { FormProvider, useForm, useWatch } from "react-hook-form"
import { toast } from "sonner"
import { track } from "@/lib/analytics"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  STEP_FIELDS,
  listingDefaults,
  listingSchema,
  postTypeOf,
  valuesFromListing,
  settingsFromValues,
  withDefaults,
  type ListingFormValues,
  type ProofValues,
} from "@/components/sell/listing-schema"
import { DetailsStep } from "@/components/sell/steps/details-step"
import { TypeStep } from "@/components/sell/steps/type-step"
import { RecipeStep } from "@/components/sell/steps/recipe-step"
import { useAppStore, userCreatorId } from "@/components/providers/app-store"
import { slugify } from "@/lib/format"
import { supabaseConfigured } from "@/lib/supabase/env"
import { publishListing, updateListing } from "@/lib/supabase/publish"
import type { Listing } from "@/lib/types"
import { cn } from "@/lib/utils"
import { PAYMENTS_ENABLED } from "@/lib/flags"
import { useSellerStatus } from "@/hooks/use-seller-status"
import { VerifyToSell } from "@/components/sell/verify-to-sell"
import { formatPrice } from "@/lib/format"

const STEPS = [
  { id: "type", title: "What are you posting?", description: "Pick one. You can change it later." },
  { id: "details", title: "Details", description: "Add your cover and post details." },
  {
    id: "recipe",
    title: "Recipe",
    description: PAYMENTS_ENABLED ? "What buyers unlock. Only the prompts are required." : "What people unlock. Only the prompts are required.",
  },
] as const

/** Only for a paid recipe by a creator Bachs hasn't verified yet: comes right before selling */
const VERIFY_STEP = {
  id: "verify",
  title: "Verify to sell",
  description: "A quick ID check with Bachs, then your recipe goes on sale.",
} as const

/**
 * Three-step posting flow, like posting on TikTok or Reels:
 * 1. Type (videos, photos, websites & apps)  2. Details (cover or site link, info, price)
 * 3. Recipe contents → Publish
 * (4. Verify to sell: a paid recipe by a creator Bachs hasn't verified yet. They verify in a new
 *    tab, or publish it free for now.)
 * Editing a post reuses it from Details on (the type stays), without drafts.
 */
export function CreateListingForm({ editing }: { editing?: { listing: Listing; proof: ProofValues } } = {}) {
  const router = useRouter()
  const { user, addListing, updateListing: updateStored, draft: savedDraft, saveDraft, clearDraft, setFoundingNumber } = useAppStore()
  const draft = editing ? null : savedDraft
  const [step, setStep] = React.useState(() => draft?.step ?? 0)
  const [publishing, setPublishing] = React.useState(false)
  const topRef = React.useRef<HTMLDivElement>(null)
  const methods = useForm<ListingFormValues>({
    resolver: zodResolver(listingSchema),
    defaultValues: editing
      ? valuesFromListing(editing.listing, editing.proof)
      : draft
        ? withDefaults(draft.values)
        : listingDefaults,
    mode: "onTouched",
  })

  // Selling needs a verified Bachs seller account; the check comes after the recipe
  const price = useWatch({ control: methods.control, name: "price" })
  const cents = Number.isFinite(price) ? Math.round(price * 100) : 0
  const wantsToSell = PAYMENTS_ENABLED && supabaseConfigured && cents > 0
  const [verifyShown, setVerifyShown] = React.useState(false)
  const { state: seller, refresh: refreshSeller } = useSellerStatus({ pollMs: verifyShown ? 5000 : undefined })
  const sellerReady = seller !== "loading" && seller.status === "ready"
  // Once shown, the step stays (now saying "You're verified") so the step count doesn't jump
  const showVerify = wantsToSell && (!sellerReady || verifyShown)
  const baseSteps = editing ? STEPS.slice(1) : STEPS
  const baseFields = editing ? STEP_FIELDS.slice(1) : STEP_FIELDS
  const steps = showVerify ? [...baseSteps, VERIFY_STEP] : baseSteps
  const stepFields = showVerify ? [...baseFields, []] : baseFields

  // Announce a restored draft once; drop uploaded videos that didn't survive a reload
  const restoredRef = React.useRef(false)
  React.useEffect(() => {
    if (!draft || restoredRef.current) return
    restoredRef.current = true
    toast("Draft restored", {
      action: {
        label: "Discard",
        onClick: () => {
          clearDraft()
          methods.reset(listingDefaults)
          setStep(0)
        },
      },
    })
    const url = draft.values.media.url
    if (url.startsWith("blob:")) {
      fetch(url).catch(() => {
        methods.setValue("media", listingDefaults.media)
        toast("Re-upload your cover video: uploads aren't kept between visits yet.")
      })
    }
    // Prompt PDFs and reference images are kept for the visit only, like videos
    const files = [
      ...draft.values.prompts.map((p, i) => ({ url: p.fileUrl ?? "", clear: () => {
        methods.setValue(`prompts.${i}.fileUrl`, "")
        methods.setValue(`prompts.${i}.fileName`, "")
      } })),
      ...draft.values.assets.map((a, i) => ({ url: a.url ?? "", clear: () => methods.setValue(`assets.${i}.url`, "") })),
    ].filter((f) => f.url.startsWith("blob:"))
    Promise.all(files.map((f) => fetch(f.url).then(() => true, () => (f.clear(), false)))).then((kept) => {
      if (kept.includes(false)) toast("Re-attach your PDFs and reference images: files aren't kept between visits yet.")
    })
  }, [draft, clearDraft, methods])

  function goTo(i: number) {
    if (steps[i]?.id === "verify") setVerifyShown(true)
    setStep(i)
    topRef.current?.scrollIntoView({ block: "start" })
  }

  async function next() {
    const ok = await methods.trigger([...stepFields[at]!] as (keyof ListingFormValues)[], {
      shouldFocus: true,
    })
    if (ok) goTo(at + 1)
  }

  function onSaveDraft() {
    saveDraft(methods.getValues(), at)
    toast.success("Draft saved")
  }

  // e.g. a restored draft whose cover video didn't survive a reload
  function onInvalid(errors: Partial<Record<keyof ListingFormValues, unknown>>) {
    const earlier = stepFields.findIndex((fields, i) => i < at && fields.some((f) => f in errors))
    if (earlier !== -1) {
      goTo(earlier)
      toast.error(`Check the ${steps[earlier]!.title} step before ${editing ? "saving" : "publishing"}.`)
    }
  }

  async function publish(values: ListingFormValues) {
    if (!user) return
    setPublishing(true)
    const original = editing?.listing
    // Editing keeps the post's address, id, stats and date
    const slug = original?.slug ?? `${slugify(values.title)}-${Math.random().toString(36).slice(2, 6)}`
    const listing: Listing = {
      ...original,
      id: original?.id ?? crypto.randomUUID(),
      slug,
      title: values.title,
      description: values.description,
      creatorId: userCreatorId(user.username),
      type: values.media.type,
      mediaUrl: values.media.url,
      posterUrl: values.media.posterUrl,
      images: values.media.type === "image" ? values.media.images : undefined,
      aiTag: values.media.aiTag,
      tool: values.tools[0]!,
      tools: values.tools,
      toolVersion: "",
      tags: values.tags,
      // Payments are off for now: every recipe is free
      price: PAYMENTS_ENABLED ? Math.round(values.price * 100) : 0,
      pricing:
        PAYMENTS_ENABLED && values.pricingMode === "bundle"
          ? { mode: "bundle", bundleSlugs: values.bundleSlugs }
          : { mode: "single" },
      createdAt: original?.createdAt ?? new Date().toISOString(),
      stats: original?.stats ?? { views: 0, sales: 0, saves: 0, likes: 0 },
      trendingScore: original?.trendingScore ?? 0,
      isAdult: values.adult || undefined,
      liveUrl: values.postType === "website" && values.liveUrl ? values.liveUrl : undefined,
      recipe: {
        prompts: values.prompts.map((p) => ({
          label: p.label,
          text: p.text,
          ...(p.fileUrl ? { fileUrl: p.fileUrl, fileName: p.fileName || "Prompt.pdf" } : {}),
        })),
        settings: settingsFromValues(values),
        assets: values.assets.map((a) => ({ name: a.name, note: a.note || undefined, url: a.url || undefined })),
        editStack: values.editSteps,
        failures: values.failures.map((f) => ({ imageUrl: f.imageUrl || undefined, note: f.note })),
      },
    }
    // A site link that is itself a share link (e.g. a lovable.app site) doubles as proof
    const proof: ProofValues = {
      url: values.proofUrl || (values.postType === "website" ? values.liveUrl : ""),
      shots: values.proofShots,
    }
    let published = listing
    if (supabaseConfigured && user.profileId) {
      // Upload media to Storage and save the listing + locked recipe
      try {
        published = original
          ? await updateListing(original, listing, proof)
          : await publishListing(listing, user.profileId, proof)
      } catch (error) {
        setPublishing(false)
        toast.error(error instanceof Error ? friendlyError(error.message) : `Couldn't ${original ? "save" : "publish"}. Try again.`)
        return
      }
    }
    const eventProperties = {
      post_type: postTypeOf(published),
      tool: published.tool,
      tool_count: published.tools?.length ?? 1,
      has_proof: Boolean(proof.url || proof.shots.length),
      pricing_mode: published.pricing.mode,
    }
    if (original) {
      updateStored(published)
      track("listing_updated", eventProperties)
      toast.success("Changes saved")
      router.push(`/r/${slug}`)
      router.refresh()
      return
    }
    addListing(published)
    clearDraft()
    track("listing_published", eventProperties)
    toast.success("Your recipe is live")
    router.push(`/r/${slug}`)
    // A first post may have earned a Founding Creator spot (the database assigns it)
    if (supabaseConfigured && user.profileId && !user.foundingNumber) {
      const { data } = await createClient().from("profiles").select("founding_number").eq("id", user.profileId).maybeSingle()
      const n = (data as { founding_number: number | null } | null)?.founding_number
      if (n) {
        setFoundingNumber(n)
        toast.success(`You're Founding Creator #${n} 🎉`, {
          description: "One of the first 50 creators on Ai Recipy. The badge is on your profile and posts.",
          duration: 8000,
        })
      }
    }
  }

  // e.g. the price went back to $0 on the verify step: that step is gone
  const at = Math.min(step, steps.length - 1)
  const current = steps[at]!
  const isFirst = at === 0
  const isLast = at === steps.length - 1
  const onVerify = current.id === "verify"
  const blockedOnVerify = onVerify && !sellerReady

  // Not verified yet: put it up for free now (the price can be added once verified)
  const publishFree = () => methods.handleSubmit((values) => publish({ ...values, price: 0 }), onInvalid)()

  // Buttons follow the step's position: Previous only after the first, Publish only on the last
  const footer = (
    <div className="grid grid-cols-2 gap-3 sm:flex sm:items-center">
      {/* Nobody has to list a recipe to finish signing up */}
      {isFirst && (
        <Button asChild type="button" variant="ghost" size="pill" className="col-span-2 text-muted-foreground sm:col-span-1">
          {editing ? <Link href={`/r/${editing.listing.slug}`}>Cancel</Link> : <Link href="/">Skip for now</Link>}
        </Button>
      )}
      {!isFirst && (
        <Button
          type="button"
          variant="outline"
          size="pill"
          className="text-primary"
          onClick={() => goTo(at - 1)}
          disabled={publishing}
        >
          Previous step
        </Button>
      )}
      <div className={cn("contents sm:ml-auto sm:flex sm:gap-3", isFirst && "col-span-2")}>
        {/* Drafts are for new posts; edits save straight to the post */}
        {!editing && (
          <Button
            type="button"
            variant="secondary"
            size="pill"
            className={cn("text-primary", isFirst && "col-start-1")}
            onClick={onSaveDraft}
            disabled={publishing}
          >
            Save to draft
          </Button>
        )}
        <Button
          type="submit"
          size="pill"
          className={cn((!isFirst || editing) && "order-first col-span-2 sm:order-none")}
          disabled={publishing || blockedOnVerify}
        >
          {publishing && <Loader2Icon className="animate-spin" aria-hidden />}
          {isLast
            ? publishing
              ? editing ? "Saving…" : "Publishing…"
              : onVerify
                ? `${editing ? "Save" : "Publish"} for ${formatPrice(cents, { free: false })}`
                : editing ? "Save changes" : "Publish"
            : "Continue"}
        </Button>
      </div>
    </div>
  )

  return (
    <FormProvider {...methods}>
      <div ref={topRef} className="scroll-mt-6">
        <Card
          className={cn(
            "mx-auto w-full gap-8",
            current.id === "details" ? "max-w-5xl" : "max-w-3xl"
          )}
        >
          <CardHeader className="items-center gap-1 border-b text-center">
            <span className="label-caps">
              {editing ? "Editing · " : ""}Step {at + 1} of {steps.length}
            </span>
            <CardTitle className="text-3xl font-bold tracking-tight">
              <h1>{current.title}</h1>
            </CardTitle>
            <p className="text-sm text-muted-foreground">{current.description}</p>
          </CardHeader>

          <form
            noValidate
            className="contents"
            onSubmit={(e) => {
              e.preventDefault()
              if (isLast) methods.handleSubmit(publish, onInvalid)()
              else next()
            }}
          >
            <CardContent className="md:px-10 md:pb-4">
              {current.id === "type" ? (
                <div className="flex flex-col gap-8">
                  <TypeStep onPick={() => void next()} />
                  <div className="border-t pt-6">{footer}</div>
                </div>
              ) : current.id === "details" ? (
                <DetailsStep footer={footer} />
              ) : onVerify ? (
                <div className="flex flex-col gap-8">
                  <VerifyToSell
                    state={seller}
                    refresh={refreshSeller}
                    actions={
                      <Button type="button" variant="ghost" size="pill" className="text-primary" disabled={publishing} onClick={publishFree}>
                        {editing ? "Save as free for now" : "Publish free for now"}
                      </Button>
                    }
                  />
                  <div className="border-t pt-6">{footer}</div>
                </div>
              ) : (
                <div className="flex flex-col gap-8">
                  <RecipeStep />
                  <div className="border-t pt-6">{footer}</div>
                </div>
              )}
            </CardContent>
          </form>
        </Card>
      </div>
    </FormProvider>
  )
}
