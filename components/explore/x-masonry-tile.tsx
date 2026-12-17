"use client"

import * as React from "react"
import Link from "next/link"

import { GoIcon, XBrandIcon } from "@/components/icons"
import { CreatorAvatar } from "@/components/shared/creator-avatar"
import { MediaImage } from "@/components/shared/media-image"
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion"
import type { XPost } from "@/lib/from-x"

/**
 * A From X post in the Explore masonry: same shape and motion as a recipe tile, but always
 * labelled with the X logo and the creator's @handle, and it opens the From X page.
 */
export function XMasonryTile({
  post,
  size,
  priority,
}: {
  post: XPost
  size: { width: number; height: number } | null
  priority?: boolean
}) {
  const ref = React.useRef<HTMLLIElement>(null)
  const videoRef = React.useRef<HTMLVideoElement>(null)
  const [inView, setInView] = React.useState(false)
  const reducedMotion = usePrefersReducedMotion()

  React.useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setInView(!!e?.isIntersecting), { threshold: 0.3 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  React.useEffect(() => {
    const v = videoRef.current
    if (!v) return
    if (inView && !reducedMotion) {
      v.muted = true
      v.play().catch(() => {})
    } else v.pause()
  }, [inView, reducedMotion])

  const width = size?.width ?? 900
  const height = size?.height ?? 1200

  return (
    <li ref={ref} className="mb-1.5 break-inside-avoid md:mb-2.5">
      <div className="group relative overflow-hidden rounded-2xl bg-muted focus-within:ring-2 focus-within:ring-ring">
        <MediaImage
          src={post.posterUrl}
          alt=""
          width={width}
          height={height}
          sizes="(min-width: 1536px) 25vw, (min-width: 1024px) 33vw, 50vw"
          priority={priority}
          className="h-auto w-full transition-transform duration-500 ease-enter group-hover:scale-[1.03]"
        />
        <video
          ref={videoRef}
          src={post.videoUrl}
          poster={post.posterUrl}
          muted
          loop
          playsInline
          preload={inView ? "auto" : "none"}
          aria-hidden
          className="absolute inset-0 size-full object-cover transition-transform duration-500 ease-enter group-hover:scale-[1.03]"
        />

        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-linear-to-t from-scrim/80 via-scrim/10 to-scrim/30 opacity-0 transition-opacity duration-240 group-focus-within:opacity-100 group-hover:opacity-100"
        />
        {/* Always visible: this came from X, and whose it is */}
        <span className="glass-chip pointer-events-none absolute top-3 left-3 flex max-w-[calc(100%-1.5rem)] items-center gap-1.5 rounded-full py-1 pr-2.5 pl-1 type-meta font-semibold text-on-media">
          <CreatorAvatar
            creator={{ displayName: post.authorName, avatarUrl: post.authorAvatarUrl ?? undefined }}
            className="size-5"
          />
          <XBrandIcon className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">@{post.authorHandle}</span>
        </span>

        <Link href={`/from-x/${post.slug}`} aria-label={`${post.title}, from @${post.authorHandle} on X`} className="absolute inset-0 outline-none" />

        <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end gap-3 p-3 text-on-media">
          <span className="min-w-0 flex-1 translate-y-1 truncate pb-2 type-body font-semibold opacity-0 transition duration-240 ease-enter group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100">
            {post.title}
          </span>
          <span aria-hidden className="glass-chip relative flex size-9 shrink-0 items-center justify-center rounded-full">
            <GoIcon className="size-4" />
          </span>
        </span>
      </div>
    </li>
  )
}
