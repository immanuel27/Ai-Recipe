"use client"

import * as React from "react"

import {
  CloseIcon,
  ExitFullscreenIcon,
  FullscreenIcon,
  OpenIcon,
  SpinnerIcon,
  WebsiteIcon,
} from "@/components/icons"
import { MediaCarousel } from "@/components/shared/media-carousel"
import { track } from "@/lib/analytics"
import type { Listing } from "@/lib/types"
import { cn } from "@/lib/utils"

const barButton =
  "inline-flex size-8 shrink-0 items-center justify-center rounded-full text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"

/**
 * Website posts: the cover screenshot, plus "Live preview" when the site lets
 * itself be shown in a frame (asked once via /api/embed-check). Tapping it
 * loads the real site in a sandboxed frame people can scroll and click
 * through without leaving Ai Recipy. Sites that block framing keep the cover.
 * The frame only loads on tap, so the page stays light.
 */
export function WebsitePreview({ listing, className }: { listing: Listing; className?: string }) {
  const liveUrl = listing.liveUrl!
  const [embeddable, setEmbeddable] = React.useState(false)
  const [live, setLive] = React.useState(false)
  const [loaded, setLoaded] = React.useState(false)
  const [fullscreen, setFullscreen] = React.useState(false)
  const host = React.useMemo(() => {
    try {
      return new URL(liveUrl).hostname.replace(/^www\./, "")
    } catch {
      return liveUrl
    }
  }, [liveUrl])

  React.useEffect(() => {
    let cancelled = false
    fetch(`/api/embed-check?slug=${encodeURIComponent(listing.slug)}`)
      .then((r) => (r.ok ? r.json() : { embeddable: false }))
      .then((d: { embeddable?: boolean }) => !cancelled && setEmbeddable(!!d.embeddable))
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [listing.slug])

  // Full screen: lock the page behind it, Esc closes
  React.useEffect(() => {
    if (!fullscreen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFullscreen(false)
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener("keydown", onKey)
    }
  }, [fullscreen])

  function openPreview() {
    setLive(true)
    track("live_preview_opened", { listing_slug: listing.slug })
  }

  function closePreview() {
    setLive(false)
    setLoaded(false)
    setFullscreen(false)
  }

  if (!live) {
    return (
      <div
        className={cn(
          "relative aspect-4/5 w-full overflow-hidden rounded-xl bg-scrim ring-1 ring-foreground/10 sm:aspect-square lg:aspect-auto lg:h-[min(78dvh,820px)]",
          className
        )}
      >
        <MediaCarousel
          images={listing.images ?? [listing.mediaUrl]}
          alt={listing.title}
          sizes="(min-width: 1024px) 60vw, 100vw"
          priority
        />
        {embeddable && (
          <button
            type="button"
            onClick={openPreview}
            className="liquid-glass absolute bottom-4 left-1/2 inline-flex h-11 -translate-x-1/2 items-center gap-2 rounded-full bg-scrim/45! px-5 text-sm font-semibold text-on-media outline-none focus-visible:ring-2 focus-visible:ring-on-media/60"
          >
            <WebsiteIcon className="size-5" aria-hidden />
            Live preview
          </button>
        )}
      </div>
    )
  }

  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden bg-card ring-1 ring-foreground/10",
        fullscreen
          ? "fixed inset-0 z-60 h-dvh w-dvw"
          : "h-[72dvh] w-full rounded-xl lg:h-[min(78dvh,820px)]",
        !fullscreen && className
      )}
    >
      {/* A small browser bar: which site, open it for real, full screen, back to the cover */}
      <div className="flex h-12 shrink-0 items-center gap-1 border-b border-foreground/10 px-2">
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-sm text-muted-foreground">
          <WebsiteIcon className="size-4 shrink-0" aria-hidden />
          <span className="truncate">{host}</span>
        </div>
        <a
          href={liveUrl}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className={barButton}
          aria-label="Open the site in a new tab"
        >
          <OpenIcon className="size-5" aria-hidden />
        </a>
        <button
          type="button"
          className={barButton}
          onClick={() => setFullscreen((f) => !f)}
          aria-label={fullscreen ? "Exit full screen" : "Full screen"}
        >
          {fullscreen ? (
            <ExitFullscreenIcon className="size-5" aria-hidden />
          ) : (
            <FullscreenIcon className="size-5" aria-hidden />
          )}
        </button>
        <button type="button" className={barButton} onClick={closePreview} aria-label="Close live preview">
          <CloseIcon className="size-5" aria-hidden />
        </button>
      </div>
      <div className="relative min-h-0 flex-1 bg-background">
        <iframe
          src={liveUrl}
          title={`Live preview of ${listing.title}`}
          className="absolute inset-0 size-full border-0 bg-white"
          // The site runs in its own origin and can't touch or navigate Ai Recipy
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
          allow="fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={() => setLoaded(true)}
        />
        {!loaded && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background">
            <SpinnerIcon className="size-6 animate-spin text-muted-foreground" aria-label="Loading the site" />
          </div>
        )}
      </div>
    </div>
  )
}
