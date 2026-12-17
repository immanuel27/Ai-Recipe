import { cache } from "react"

import { supabaseConfigured } from "@/lib/supabase/env"
import { createPublicClient } from "@/lib/supabase/public"

/**
 * "From X" (experiment): AI videos whose creators shared the prompt publicly on X, added by the
 * team with credit and a link to the post. Separate from listings (shown in Explore and the home
 * feed with an X label, never sold). Table `x_posts` (migrations 20261217000001/2).
 */
export type XPost = {
  slug: string
  tweetUrl: string
  authorHandle: string
  authorName: string
  /** Their X profile picture, copied to our Storage */
  authorAvatarUrl: string | null
  title: string
  prompt: string
  promptSource: "post" | "replies" | "separate_post"
  tools: string[]
  kind: "video" | "motion"
  videoUrl: string
  posterUrl: string
  width: number | null
  height: number | null
  postedAt: string | null
}

type Row = {
  slug: string
  tweet_url: string
  author_handle: string
  author_name: string
  author_avatar_url: string | null
  title: string
  prompt: string
  prompt_source: XPost["promptSource"]
  tools: string[]
  kind: XPost["kind"]
  video_url: string
  poster_url: string
  width: number | null
  height: number | null
  posted_at: string | null
}

const COLUMNS =
  "slug, tweet_url, author_handle, author_name, author_avatar_url, title, prompt, prompt_source, tools, kind, video_url, poster_url, width, height, posted_at"

function fromRow(r: Row): XPost {
  return {
    slug: r.slug,
    tweetUrl: r.tweet_url,
    authorHandle: r.author_handle,
    authorName: r.author_name,
    authorAvatarUrl: r.author_avatar_url,
    title: r.title,
    prompt: r.prompt,
    promptSource: r.prompt_source,
    tools: r.tools ?? [],
    kind: r.kind,
    videoUrl: r.video_url,
    posterUrl: r.poster_url,
    width: r.width,
    height: r.height,
    postedAt: r.posted_at,
  }
}

/** Newest first; removed posts never come back (RLS hides them) */
export const getXPosts = cache(async (): Promise<XPost[]> => {
  if (!supabaseConfigured) return []
  const { data, error } = await createPublicClient()
    .from("x_posts")
    .select(COLUMNS)
    .is("hidden_at", null)
    .order("created_at", { ascending: false })
    .limit(200)
  if (error) {
    console.error("From X posts failed to load", error)
    return []
  }
  return (data as Row[]).map(fromRow)
})

export const getXPost = cache(async (slug: string): Promise<XPost | null> => {
  if (!supabaseConfigured) return null
  const { data } = await createPublicClient()
    .from("x_posts")
    .select(COLUMNS)
    .eq("slug", slug)
    .is("hidden_at", null)
    .maybeSingle()
  return data ? fromRow(data as Row) : null
})

/** "On X, the prompt is in the replies" etc., for the credit line */
export function promptSourceLabel(source: XPost["promptSource"]) {
  return source === "replies" ? "in the replies" : source === "separate_post" ? "in a separate post" : "in the post"
}
