import Image from "next/image"
import { GlobeIcon, PlayIcon } from "lucide-react"

import { FanClip } from "@/components/auth/fan-clip"

/**
 * Hand-picked real posts (public/signup/<name>.jpg: a 480x746 still cut from the video, or the hero
 * of a website post; <name>.mp4: a 3-second silent 360x560 loop of the same moment), mixed so
 * neighbours differ: the team's own (ghost) plus community creators (Hauwa, Christabel, otunloba's
 * KURA site). Swap the files to change a card.
 */
const COVERS: { name: string; site?: boolean }[] = [
  { name: "niaja-superhero" },
  { name: "hauwa-fashion-campaign" },
  { name: "girl-in-brazil" },
  { name: "kura-skincare-site", site: true },
  { name: "christabel-oraimo-ad" },
  { name: "avatar-fight" },
]

/** Cards on the wheel, `STEP` degrees apart: they cover the whole 240° turn of `orbit` */
const CARDS = 10
const STEP = 24
/** Seconds for one card to travel the whole turn */
const TURN = 90

/**
 * The sign-up page's posts on a slowly turning wheel: each card pivots around a point far below
 * the row (`origin-[50%_220%]`), so it rises, straightens in the middle and leans away as it
 * travels right to left, fading in and out at the ends (`animate-orbit`). Cards are spread out
 * along the turn with negative delays, so the loop never jumps. Sizes scale together, so the
 * spacing holds on phones and desktops. With reduced motion it's a still fan.
 * Decorative: the headline carries the meaning.
 */
export function SignUpFan() {
  return (
    <div
      aria-hidden
      className="relative h-[20rem] w-full sm:h-[22rem] md:h-auto md:min-h-[11rem] md:flex-1 md:[container-type:size] md:mask-b-from-75%"
    >
      {Array.from({ length: CARDS }, (_, k) => {
        const angle = 120 - k * STEP // where it sits at the start (and when still)
        const cover = COVERS[k % COVERS.length]!
        return (
          <div
            key={k}
            className="absolute top-4 left-1/2 aspect-[9/14] w-36 -ml-18 origin-[50%_220%] animate-orbit overflow-hidden rounded-2xl bg-muted shadow-2xl ring-1 ring-foreground/10 motion-reduce:animate-none sm:w-40 sm:-ml-20 md:-ml-[min(8rem,25cqh)] md:w-[min(16rem,50cqh)] md:origin-[50%_280%]"
            style={{
              transform: `rotate(${angle}deg)`,
              opacity: Math.abs(angle) <= 48 ? 1 : 0,
              animationDuration: `${TURN}s`,
              animationDelay: `${-(k / CARDS) * TURN}s`,
            }}
          >
            <Image src={`/signup/${cover.name}.jpg`} alt="" fill sizes="224px" className="object-cover" />
            {!cover.site && <FanClip src={`/signup/${cover.name}.mp4`} poster={`/signup/${cover.name}.jpg`} />}
            {/* A light page (a website) needs a darker lens for the white label to read */}
            <span
              className={`liquid-glass absolute top-1/2 left-1/2 flex -translate-1/2 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-on-media ${cover.site ? "bg-scrim/45!" : ""}`}
            >
              {cover.site ? <GlobeIcon className="size-3" /> : <PlayIcon className="size-3 fill-current" />}
              {cover.site ? "Live site" : "Play"}
            </span>
          </div>
        )
      })}
    </div>
  )
}
