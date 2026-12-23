"use client"

import * as React from "react"
import Link from "next/link"
import { toast } from "sonner"

import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet"
import { GoIcon, HideIcon, PlayIcon, ShareIcon, SoundIcon, XBrandIcon } from "@/components/icons"
import { CopyButton } from "@/components/shared/copy-button"
import { CreatorAvatar } from "@/components/shared/creator-avatar"
import { track } from "@/lib/analytics"
import type { XPost } from "@/lib/from-x"
import { cn } from "@/lib/utils"

export interface XReelEntry {
  xPost: XPost
}

type XReelProps = {
  entry: XReelEntry
  index: number
  active: boolean
  near: boolean
  full: boolean
  soundOn: boolean
  soundBlocked: boolean
  onSoundBlocked: () => void
  onHide: () => void
}

/** "From X" with the X logo: every X post in the feed says where it came from */
function FromXChip({ onMedia, className }: { onMedia?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 type-meta font-semibold",
        onMedia ? "glass-chip text-on-media" : "bg-muted text-foreground",
        className
      )}
    >
      <XBrandIcon aria-hidden className="size-3.5" />
      From X
    </span>
  )
}

const avatarOf = (p: XPost) => ({ displayName: p.authorName, avatarUrl: p.authorAvatarUrl ?? undefined })

async function sharePost(post: XPost) {
  const url = `${window.location.origin}/from-x/${post.slug}`
  track("listing_shared", { slug: `x:${post.slug}` })
  try {
    if (navigator.share) {
      await navigator.share({ title: post.title, url })
      return
    }
    await navigator.clipboard.writeText(url)
    toast.success("Link copied")
  } catch {
    // Share sheet dismissed
  }
}

/** The prompt beside the reel (desktop) or in a sheet (phones), with Copy and the link to X. */
function XPromptCard({ post, className }: { post: XPost; className?: string }) {
  return (
    <section aria-label={`Prompt for ${post.title}`} className={cn("glass flex flex-col gap-5 rounded-3xl p-6", className)}>
      <header className="flex shrink-0 flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <FromXChip />
          {post.tools[0] && <span className="truncate type-meta text-muted-foreground">{post.tools.join(" · ")}</span>}
        </div>
        <h2 className="type-section text-balance">{post.title}</h2>
        <a
          href={`https://x.com/${post.authorHandle}`}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2 self-start rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <CreatorAvatar creator={avatarOf(post)} className="size-8" />
          <span className="flex flex-col leading-tight">
            <span className="type-meta font-semibold">{post.authorName}</span>
            <span className="type-meta text-muted-foreground">@{post.authorHandle}</span>
          </span>
        </a>
      </header>

      <div className="flex min-h-0 flex-col gap-2 rounded-2xl bg-dock p-4">
        <div className="flex items-center justify-between gap-3">
          <p className="type-meta font-semibold">Prompt</p>
          <CopyButton
            guestLimited
            text={post.prompt}
            analytics={{
              event: "x_prompt_copied",
              properties: { slug: post.slug, handle: post.authorHandle, where: "home_feed" },
            }}
          />
        </div>
        <p className="line-clamp-6 type-meta whitespace-pre-wrap text-muted-foreground">{post.prompt}</p>
      </div>

      {/* Keep people on Ai Recipy: the full prompt page is the main action, X is a quiet link */}
      <div className="flex flex-col items-center gap-3">
        <Link
          href={`/from-x/${post.slug}`}
          className="flex h-11 w-full items-center justify-center rounded-full bg-primary px-5 font-semibold text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          See full prompt
        </Link>
        <a
          href={post.tweetUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 rounded-sm type-meta font-semibold text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          View post on X
          <GoIcon aria-hidden className="size-3.5" />
        </a>
      </div>
      <p className="type-meta text-muted-foreground">
        Shared publicly by @{post.authorHandle} on X. The video and prompt belong to them.
      </p>
    </section>
  )
}

/** A From X post as a reel: same frame and playback as recipe reels, labelled "From X". */
export function XReel(props: XReelProps) {
  const { entry, index, active, full } = props
  return (
    <article
      data-reel
      data-index={index}
      data-active={active || undefined}
      aria-label={`${entry.xPost.title}, from @${entry.xPost.authorHandle} on X`}
      className="flex h-[calc(100dvh-var(--spacing-dock-bar))] snap-start snap-always items-center justify-center gap-8 md:h-full md:px-10 md:pt-4 md:pb-6 xl:gap-12"
    >
      {full && <XReelBody {...props} />}
    </article>
  )
}

function XReelBody({ entry: { xPost: post }, active, near, soundOn, soundBlocked, onSoundBlocked, onHide }: XReelProps) {
  const videoRef = React.useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = React.useState(false)
  const [userPaused, setUserPaused] = React.useState(false)
  const [promptOpen, setPromptOpen] = React.useState(false)
  // Most X videos are wide: show them whole over a blur of themselves instead of cropping
  const wide = !!post.width && !!post.height && post.width / post.height > 0.8

  // Same playback rules as recipe reels: only the reel on screen plays, with sound when allowed
  React.useEffect(() => {
    const v = videoRef.current
    if (!v) return
    if (active && !userPaused && !promptOpen) {
      v.muted = !soundOn || soundBlocked
      v.play().catch(() => {
        if (v.muted) return
        v.muted = true
        onSoundBlocked()
        v.play().catch(() => {})
      })
    } else v.pause()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, userPaused, promptOpen])

  React.useEffect(() => {
    const v = videoRef.current
    if (v && active && !soundBlocked) v.muted = !soundOn
  }, [soundOn, soundBlocked, active])

  React.useEffect(() => {
    if (!active || userPaused || promptOpen) return
    function resume() {
      const v = videoRef.current
      if (document.visibilityState === "visible" && v?.paused) v.play().catch(() => {})
    }
    document.addEventListener("visibilitychange", resume)
    return () => document.removeEventListener("visibilitychange", resume)
  }, [active, userPaused, promptOpen])

  const [wasActive, setWasActive] = React.useState(active)
  if (wasActive !== active) {
    setWasActive(active)
    if (!active) setUserPaused(false)
  }

  function togglePlay() {
    const v = videoRef.current
    if (!v || soundBlocked) return
    if (v.paused) {
      setUserPaused(false)
      v.play().catch(() => {})
    } else {
      setUserPaused(true)
      v.pause()
    }
  }

  const round = "flex size-12 items-center justify-center rounded-full outline-none transition-colors duration-160 focus-visible:ring-2 focus-visible:ring-ring"

  return (
    <>
      <XPromptCard post={post} className="hidden max-h-full w-80 shrink-0 lg:flex xl:w-88" />

      <div className="relative h-full w-full overflow-hidden bg-scrim md:aspect-9/16 md:w-auto md:max-w-full md:rounded-3xl md:shadow-2xl md:shadow-scrim/50">
        {wide && (
          // eslint-disable-next-line @next/next/no-img-element -- decorative blur behind the video
          <img src={post.posterUrl} alt="" aria-hidden className="absolute inset-0 size-full scale-110 object-cover opacity-60 blur-2xl" />
        )}
        <video
          ref={videoRef}
          className={cn("absolute inset-0 size-full", wide ? "object-contain" : "object-cover")}
          src={post.videoUrl}
          poster={post.posterUrl}
          muted
          loop
          playsInline
          preload={active ? "auto" : near ? "metadata" : "none"}
          aria-label={post.title}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        />
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? `Pause ${post.title}` : `Play ${post.title}`}
          className="absolute inset-0 cursor-pointer touch-manipulation outline-none focus-visible:ring-3 focus-visible:ring-on-media/60 focus-visible:ring-inset"
        />
        {active && soundBlocked && (
          <span className="pointer-events-none absolute top-36 left-4 flex items-center gap-1.5 rounded-full bg-scrim/50 px-3 py-1.5 text-xs font-semibold text-on-media backdrop-blur-md md:top-4">
            <SoundIcon aria-hidden weight="fill" className="size-4" />
            Tap for sound
          </span>
        )}
        {!playing && userPaused && (
          <span aria-hidden className="glass-button-media pointer-events-none absolute top-1/2 left-1/2 flex size-18 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-on-media">
            <PlayIcon weight="fill" className="size-8" />
          </span>
        )}
        {/* Desktop: the label sits on the video too */}
        <FromXChip onMedia className="pointer-events-none absolute top-4 left-4 hidden lg:inline-flex" />

        {/* Phones: who made it, the X label, and the way into the prompt */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-3 bg-linear-to-t from-scrim/85 via-scrim/40 to-transparent p-4 pt-24 pr-20 text-on-media lg:hidden">
          <a
            href={`https://x.com/${post.authorHandle}`}
            target="_blank"
            rel="noreferrer"
            className="pointer-events-auto flex items-center gap-2 self-start font-semibold"
          >
            <CreatorAvatar creator={avatarOf(post)} className="size-8" />
            <span className="truncate">{post.authorName}</span>
          </a>
          <FromXChip onMedia className="self-start" />
          <p className="line-clamp-2 type-heading">{post.title}</p>
          <button
            type="button"
            onClick={() => setPromptOpen(true)}
            className="pointer-events-auto flex h-10 items-center gap-2 self-start rounded-full bg-on-media px-4 font-semibold text-scrim outline-none focus-visible:ring-2 focus-visible:ring-on-media"
          >
            See Prompt
          </button>
        </div>

        {/* Phones: actions over the video */}
        <div className="absolute right-3 bottom-6 flex flex-col items-center gap-3 lg:hidden">
          <a href={`https://x.com/${post.authorHandle}`} target="_blank" rel="noreferrer" aria-label={`@${post.authorHandle} on X`} className="mb-1 block rounded-full">
            <CreatorAvatar creator={avatarOf(post)} className="size-12 ring-2 ring-on-media/40" />
          </a>
          <button type="button" onClick={() => sharePost(post)} aria-label="Share" className={cn(round, "glass-button-media text-on-media")}>
            <ShareIcon aria-hidden className="size-6" />
          </button>
          <a href={post.tweetUrl} target="_blank" rel="noreferrer" aria-label="View post on X" className={cn(round, "glass-button-media text-on-media")}>
            <XBrandIcon aria-hidden className="size-6" />
          </a>
          <button type="button" onClick={onHide} aria-label="Not interested" className={cn(round, "glass-button-media text-on-media")}>
            <HideIcon aria-hidden className="size-6" />
          </button>
        </div>
      </div>

      {/* Desktop: actions beside the reel */}
      <div className="hidden flex-col items-center gap-4 self-end pb-2 lg:flex">
        <a href={`https://x.com/${post.authorHandle}`} target="_blank" rel="noreferrer" aria-label={`@${post.authorHandle} on X`} className="mb-2 block rounded-full">
          <CreatorAvatar creator={avatarOf(post)} className="size-12" />
        </a>
        <button type="button" onClick={() => sharePost(post)} aria-label="Share" className={cn(round, "glass-button text-foreground")}>
          <ShareIcon aria-hidden className="size-6" />
        </button>
        <a href={post.tweetUrl} target="_blank" rel="noreferrer" aria-label="View post on X" className={cn(round, "glass-button text-foreground")}>
          <XBrandIcon aria-hidden className="size-6" />
        </a>
        <button type="button" onClick={onHide} aria-label="Not interested" className={cn(round, "glass-button text-foreground")}>
          <HideIcon aria-hidden className="size-6" />
        </button>
      </div>

      <Sheet open={promptOpen} onOpenChange={setPromptOpen}>
        <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto rounded-t-3xl p-2 lg:hidden">
          <SheetTitle className="sr-only">Prompt for {post.title}</SheetTitle>
          <SheetDescription className="sr-only">The prompt @{post.authorHandle} shared on X</SheetDescription>
          <XPromptCard post={post} className="border-0 bg-transparent backdrop-blur-none" />
        </SheetContent>
      </Sheet>
    </>
  )
}
