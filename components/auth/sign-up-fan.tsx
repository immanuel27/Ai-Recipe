import Image from "next/image"
import { PlayIcon } from "lucide-react"

/**
 * Hand-picked frames from the team's own posts (public/signup/, 480x746 stills cut from the
 * videos). Swap a file to change a card; ask creators before adding their work.
 */
const COVERS = [
  "/signup/niaja-superhero.jpg",
  "/signup/girl-in-brazil.jpg",
  "/signup/avatar-fight.jpg",
  "/signup/headset-ad.jpg",
  "/signup/lekki-street-drop.jpg",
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
    <div aria-hidden className="relative h-[20rem] w-full sm:h-[22rem] md:h-auto md:min-h-[11rem] md:flex-1 md:[container-type:size] md:mask-b-from-75%">
      {Array.from({ length: CARDS }, (_, k) => {
        const angle = 120 - k * STEP // where it sits at the start (and when still)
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
            <Image src={COVERS[k % COVERS.length]!} alt="" fill sizes="224px" className="object-cover" />
            <span className="liquid-glass absolute top-1/2 left-1/2 flex -translate-1/2 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-on-media">
              <PlayIcon className="size-3 fill-current" />
              Play
            </span>
          </div>
        )
      })}
    </div>
  )
}
