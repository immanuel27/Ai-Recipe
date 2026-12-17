import { z } from "zod"

import { PAYMENTS_ENABLED } from "@/lib/flags"
import { isRealPrompt, looksLikeJunk } from "@/lib/junk-text"
import { TOOLS, isProofLinkForAny, listingTools, parseHttpsUrl, toolKind, toolsForPostType } from "@/lib/mock/tools"
import type { Listing, PostType, ToolId } from "@/lib/types"

export const MAX_IMAGES = 8
export const MAX_PROOF_SHOTS = 3

const TOOL_IDS = TOOLS.map((t) => t.id) as [ToolId, ...ToolId[]]

/** A new upload whose file carried no AI tag: the proof link is required instead */
export function needsProofLink(v: { postType: string; media: { url: string; aiTag?: unknown } }) {
  return v.postType !== "website" && !!v.media.url && !v.media.aiTag && !/^https?:/.test(v.media.url)
}

export const listingSchema = z
  .object({
    /** Step 1: videos, motion graphics, or websites & apps (older posts can be photos) */
    postType: z.enum(["video", "photo", "website", "motion"], "Choose what you're posting."),
    media: z.object({
      /** The video, the cover photo, or (websites) the captured screenshot of the live site */
      url: z.string(),
      posterUrl: z.string(),
      type: z.enum(["video", "image"]),
      /** Image posts: all images in order (first is the cover). Empty for video. */
      images: z.array(z.string()).max(MAX_IMAGES, `Up to ${MAX_IMAGES} images.`),
      /** The AI tag found in the uploaded file(s); required to publish */
      aiTag: z
        .object({ method: z.enum(["c2pa", "iptc", "generator"]), detail: z.string() })
        .optional(),
    }),
    title: z
      .string()
      .trim()
      .min(4, "At least 4 characters.")
      .max(80, "80 characters max.")
      .refine((t) => !looksLikeJunk(t), "Give your post a real title."),
    description: z
      .string()
      .trim()
      .max(280, "280 characters max.")
      .refine((t) => !looksLikeJunk(t), "Describe what you made in a few real words."),
    /** Every tool used, main one first */
    tools: z.array(z.enum(TOOL_IDS)).min(1, "Choose at least one tool.").max(5, "Up to 5 tools."),
    /** Private: the tool's share link for the generation, chat or project. Only the team checks it. */
    proofUrl: z.string().trim().max(500, "That link is too long."),
    /**
     * Private: screenshots of the generation (e.g. the chat or terminal), instead of or as
     * well as the link. `src` shows it (a data: URL when new, a signed URL when saved);
     * `path` is its place in the private proofs bucket once saved.
     */
    proofShots: z
      .array(z.object({ src: z.string(), path: z.string() }))
      .max(MAX_PROOF_SHOTS, `Up to ${MAX_PROOF_SHOTS} screenshots.`),
    /** Websites & apps: the live site (public). Its screenshot is the cover. */
    liveUrl: z.string().trim().max(500, "That link is too long."),
    tags: z
      .array(z.string().trim().min(1).max(24, "Tags are 24 characters max."))
      .max(10, "Up to 10 tags."),
    adult: z.boolean(),
    prompts: z
      .array(
        z
          .object({
            label: z.string().trim().min(1, "Name this prompt."),
            text: z.string().trim(),
            /** A PDF of the prompt (long, detailed ones): the text is then optional */
            fileUrl: z.string(),
            fileName: z.string(),
          })
          .refine((p) => !!p.fileUrl || p.text.length >= 10, {
            path: ["text"],
            message: "Paste the full prompt, or attach a PDF.",
          })
          .refine((p) => !!p.fileUrl || p.text.length < 10 || isRealPrompt(p.text), {
            path: ["text"],
            message: "Paste the real prompt you used: the words you gave the AI.",
          })
      )
      .min(1, "Add at least one prompt."),
    /** The AI model used, e.g. "Seedance 2" (saved as the "Model" setting) */
    model: z.string().trim().max(60, "60 characters max."),
    /** Older posts' other settings (seeds etc.), kept as they were when editing */
    settings: z.array(
      z.object({
        key: z.string().trim().min(1, "Required."),
        value: z.string().trim().min(1, "Required."),
      })
    ),
    assets: z.array(
      z.object({
        name: z.string().trim().min(1, "Name this asset."),
        note: z.string(),
        /** The reference image itself */
        url: z.string(),
      })
    ),
    editSteps: z.array(
      z.object({
        tool: z.string().trim().min(1, "Required."),
        note: z.string().trim().min(1, "Required."),
      })
    ),
    failures: z.array(
      z.object({
        imageUrl: z.string(),
        note: z.string().trim().min(1, "Say why it failed."),
      })
    ),
    pricingMode: z.enum(["single", "bundle"]),
    price: z
      .number("Enter a price.")
      .min(0, "Can't be negative.")
      .max(500, "$500 max.")
      .refine((n) => Number.isInteger(Math.round(n * 1e6) / 1e4), "Use whole cents.")
      .refine((n) => n === 0 || n >= 1, "Free, or at least $1."),
    bundleSlugs: z.array(z.string()),
  })
  .refine((v) => v.postType === "website" || !!v.media.url, {
    path: ["media", "url"],
    message: "Add your video.",
  })
  .refine((v) => v.postType !== "website" || !!v.liveUrl, {
    path: ["liveUrl"],
    message: "Paste the link to your site.",
  })
  .refine((v) => v.postType !== "website" || !v.liveUrl || !!v.media.url, {
    path: ["liveUrl"],
    message: "Get a preview of your site first.",
  })
  // Proof (a link or screenshots) is optional: posts without it go live, they just
  // can't get the Verified badge (only proof the team has checked earns it)
  .refine((v) => {
    const allowed = new Set(toolsForPostType(v.postType).map((t) => t.id))
    return v.tools.every((t) => allowed.has(t))
  }, {
    path: ["tools"],
    message: "Choose tools for this kind of post.",
  })
  .refine((v) => !v.proofUrl || !!parseHttpsUrl(v.proofUrl), {
    path: ["proofUrl"],
    message: "Paste the full link, starting with https://",
  })
  .refine((v) => !v.proofUrl || !v.tools.length || !parseHttpsUrl(v.proofUrl) || isProofLinkForAny(v.tools, v.proofUrl), {
    path: ["proofUrl"],
    message: "This doesn't look like a share link from the tools you chose.",
  })
  .refine((v) => !v.liveUrl || !!parseHttpsUrl(v.liveUrl), {
    path: ["liveUrl"],
    message: "Paste the full link, starting with https://",
  })
  // (Pricing is hidden while payments are off, so it can't block publishing then)
  .refine((v) => !PAYMENTS_ENABLED || v.pricingMode === "single" || v.bundleSlugs.length > 0, {
    path: ["bundleSlugs"],
    message: "Pick at least one other recipe for the bundle.",
  })

export type ListingFormValues = z.infer<typeof listingSchema>

export const listingDefaults: ListingFormValues = {
  postType: "" as PostType,
  proofUrl: "",
  proofShots: [],
  liveUrl: "",
  media: { url: "", posterUrl: "", type: "image", images: [] },
  title: "",
  description: "",
  tools: [],
  tags: [],
  adult: false,
  prompts: [{ label: "Main prompt", text: "", fileUrl: "", fileName: "" }],
  model: "",
  settings: [],
  assets: [],
  editSteps: [],
  failures: [],
  pricingMode: "single",
  // Free by default: a price needs payouts set up first (Profile → Payouts)
  price: 0,
  bundleSlugs: [],
}

const isModel = (key: string) => /^(ai )?model$/i.test(key.trim())

/** The AI model first (as the "Model" setting), then any older settings */
export function settingsFromValues(v: Pick<ListingFormValues, "model" | "settings">) {
  const rest = v.settings.filter((s) => !isModel(s.key))
  return v.model ? [{ key: "Model", value: v.model }, ...rest] : rest
}

/** Older drafts had `kind`, a single `tool` and a version */
type LegacyDraft = Partial<ListingFormValues> & { kind?: "media" | "website"; tool?: ToolId }

/** Fill gaps in older drafts so they still match the current schema. */
export function withDefaults(values: LegacyDraft): ListingFormValues {
  const { kind, tool, ...rest } = values
  const postType: PostType | undefined =
    rest.postType ?? (kind === "website" ? "website" : kind ? (rest.media?.type === "video" ? "video" : "photo") : undefined)
  return {
    ...listingDefaults,
    ...rest,
    postType: postType ?? listingDefaults.postType,
    tools: rest.tools ?? (tool ? [tool] : []),
    media: { ...listingDefaults.media, ...rest.media },
    // Older drafts' prompts and assets had no files
    prompts: (rest.prompts ?? listingDefaults.prompts).map((p) => ({ ...p, fileUrl: p.fileUrl ?? "", fileName: p.fileName ?? "" })),
    assets: (rest.assets ?? []).map((a) => ({ ...a, url: a.url ?? "" })),
    model: rest.model ?? "",
    proofShots: rest.proofShots ?? [],
  }
}

/** A post's kind of post, from its main tool and media */
export function postTypeOf(l: Pick<Listing, "tool" | "type">): PostType {
  const kind = toolKind(l.tool)
  return kind === "website" || kind === "motion" ? kind : l.type === "video" ? "video" : "photo"
}

/** The private proof as the form holds it */
export interface ProofValues {
  url: string
  shots: ListingFormValues["proofShots"]
}

/** An existing post as form values, for editing it */
export function valuesFromListing(l: Listing, proof: ProofValues = { url: "", shots: [] }): ListingFormValues {
  const r = l.recipe
  return {
    ...listingDefaults,
    postType: postTypeOf(l),
    media: {
      url: l.mediaUrl,
      posterUrl: l.posterUrl,
      type: l.type,
      images: l.type === "image" ? (l.images ?? [l.mediaUrl]) : [],
      aiTag: l.aiTag,
    },
    title: l.title,
    description: l.description,
    tools: listingTools(l),
    proofUrl: proof.url,
    proofShots: proof.shots,
    liveUrl: l.liveUrl ?? "",
    tags: l.tags,
    adult: !!l.isAdult,
    prompts: r.prompts.length
      ? r.prompts.map((p) => ({ label: p.label, text: p.text, fileUrl: p.fileUrl ?? "", fileName: p.fileName ?? "" }))
      : listingDefaults.prompts,
    model: r.settings.find((s) => isModel(s.key))?.value ?? "",
    settings: r.settings.filter((s) => !isModel(s.key)),
    assets: r.assets.map((a) => ({ name: a.name, note: a.note ?? "", url: a.url ?? "" })),
    editSteps: r.editStack,
    failures: r.failures.map((f) => ({ imageUrl: f.imageUrl ?? "", note: f.note })),
    pricingMode: l.pricing.mode,
    price: l.price / 100,
    bundleSlugs: l.pricing.bundleSlugs ?? [],
  }
}

export const STEP_FIELDS = [
  ["postType"],
  [
    "media",
    "proofUrl",
    "proofShots",
    "liveUrl",
    "title",
    "description",
    "tools",
    "tags",
    "adult",
    "pricingMode",
    "price",
    "bundleSlugs",
  ],
  ["prompts", "model", "settings", "assets", "editSteps", "failures"],
] as const satisfies readonly (readonly (keyof ListingFormValues)[])[]
