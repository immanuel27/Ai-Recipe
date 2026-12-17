"use client"

import * as React from "react"
import Link from "next/link"

import { Card } from "@/components/ui/card"
import { MediaImage } from "@/components/shared/media-image"
import { PlayIcon, XBrandIcon } from "@/components/icons"
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion"
import type { XPost } from "@/lib/from-x"
import { cn } from "@/lib/utils"

/** A From X post in the grid: poster, muted preview on hover, title and the creator's @handle. */
export function XPostCard({ post, priority }: { post: XPost; priority?: boolean }) {
  const reducedMotion = usePrefersReducedMotion()
  const [previewing, setPreviewing] = React.useState(false)
  const canPreview = !reducedMotion

  return (
    <Card
      onPointerEnter={(e) => canPreview && e.pointerType === "mouse" && setPreviewing(true)}
      onPointerLeave={() => setPreviewing(false)}
      onFocus={() => canPreview && setPreviewing(true)}
      onBlur={() => setPreviewing(false)}
      className="group relative gap-0 rounded-2xl p-3 transition-shadow focus-within:ring-2 focus-within:ring-ring hover:shadow-lg"
    >
      <div className="relative aspect-12/13 overflow-hidden rounded-xl bg-muted">
        <MediaImage
          src={post.posterUrl}
          alt={post.title}
          fill
          sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw"
          priority={priority}
          className="object-cover transition-transform duration-500 motion-safe:group-hover:scale-[1.03]"
        />
        {previewing && (
          <video
            src={post.videoUrl}
            poster={post.posterUrl}
            muted
            loop
            playsInline
            autoPlay
            preload="auto"
            aria-hidden
            className="absolute inset-0 size-full object-cover"
          />
        )}
        <span
          className={cn(
            "absolute right-3 bottom-3 flex size-10 items-center justify-center rounded-full bg-on-media/20 text-on-media ring-1 ring-on-media/40 backdrop-blur-md transition-opacity",
            previewing && "opacity-0"
          )}
        >
          <PlayIcon className="size-4" weight="fill" aria-hidden />
          <span className="sr-only">Video</span>
        </span>
      </div>

      <div className="flex flex-col gap-2 px-1 pt-4 pb-1">
        <h3 className="line-clamp-1 text-lg font-semibold tracking-tight">
          {/* Stretched link makes the whole card clickable with one tab stop */}
          <Link href={`/from-x/${post.slug}`} className="outline-none after:absolute after:inset-0 after:rounded-2xl">
            {post.title}
          </Link>
        </h3>
        <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
          <span className="flex min-w-0 items-center gap-1.5">
            <XBrandIcon className="size-4 shrink-0" aria-hidden />
            <span className="truncate">@{post.authorHandle}</span>
          </span>
          {post.tools[0] && <span className="shrink-0 truncate">{post.tools[0]}</span>}
        </div>
      </div>
    </Card>
  )
}
