"use client"

import * as React from "react"

import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion"
import { cn } from "@/lib/utils"

/**
 * A short silent loop over a sign-up card's still. Nothing downloads until the page has loaded and
 * the browser is idle (the still shows until then), and it fades in only once it's actually playing.
 * Skipped with reduced motion or Data Saver. Clips are 3-second, 360×560 H.264 cuts (~60-200 KB).
 */
export function FanClip({ src, poster }: { src: string; poster: string }) {
  const ref = React.useRef<HTMLVideoElement>(null)
  const reduceMotion = usePrefersReducedMotion()
  const [playing, setPlaying] = React.useState(false)

  React.useEffect(() => {
    const video = ref.current
    if (!video || reduceMotion) return
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData
    if (saveData) return

    let idle: number | undefined
    let timer: number | undefined
    const run = () => {
      video.src = src
      video.play().catch(() => {})
    }
    const start = () => {
      if (typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(run, { timeout: 2000 })
      else timer = window.setTimeout(run, 300)
    }
    if (document.readyState === "complete") start()
    else window.addEventListener("load", start, { once: true })
    return () => {
      window.removeEventListener("load", start)
      if (idle !== undefined) window.cancelIdleCallback(idle)
      window.clearTimeout(timer)
      video.pause()
      video.removeAttribute("src")
      video.load()
    }
  }, [src, reduceMotion])

  return (
    <video
      ref={ref}
      muted
      loop
      playsInline
      preload="none"
      poster={poster}
      disablePictureInPicture
      onPlaying={() => setPlaying(true)}
      className={cn(
        "absolute inset-0 size-full object-cover transition-opacity duration-700",
        playing ? "opacity-100" : "opacity-0"
      )}
    />
  )
}
