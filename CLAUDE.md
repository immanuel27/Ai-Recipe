@AGENTS.md

# Ai Recipy

A marketplace where creators sell step-by-step recipes for AI-made videos and images.

- A **listing** is the artifact itself: an autoplaying video or an image.
- Buyers purchase the **full recipe**: prompts, tool + version, settings/seeds, reference assets, the edit stack, and failed attempts with notes on why they failed.

## Stack

- Next.js 16 App Router, TypeScript, Tailwind CSS v4, shadcn/ui (Radix base, `radix-nova` style, lucide icons).
- Forms: react-hook-form + zod. Charts: shadcn `chart` (recharts). Toasts: sonner.
- Node 20.9+ is required. Commands: `npm run dev`, `npm run lint`, `npm run build`. (On the original dev machine Node lives in `~/.local/node/bin`, which isn't on the default PATH.)
- Mock media is placeholder only, and none of it is AI-generated.
  - Cartoon videos are 12-second clips of Blender Studio open movies (CC BY, from Wikimedia Commons), pre-cut to `public/clips/` so they load fast, plus Mixkit clips. Only use Mixkit items labelled "Free License"; "Restricted" ones are personal-use only.
  - Every third-party clip must carry a `credit` (shown under the listing media and on `/credits`). Posters are saved in `public/posters/`.
  - Older placeholders: test-videos.co.uk and MDN clips, picsum photos.
  - Uploaded videos are kept in memory for the session as blob URLs; only their captured poster is persisted.
  - Never pull clips from YouTube, X or TikTok.
- **Use theme tokens from `app/globals.css`; never hardcode colours.** Use `bg-primary`, `text-muted-foreground`, `bg-muted`, `text-highlight`, `bg-scrim/80`, `text-on-media`, etc. If a colour is missing, add a token to `:root` and `.dark`, then expose it in `@theme inline`. The only exception is places that can't read CSS variables (the web manifest and `ImageResponse` icons). Those use `lib/brand.ts`, which mirrors the tokens.

### Theme tokens (app/globals.css)

| Token | Use |
| --- | --- |
| `background` | Soft neutral grey page background |
| `card` | White card surface |
| `muted` / `muted-foreground` | Inset panels inside cards, secondary text |
| `primary` | Blue pill buttons, links, active nav |
| `highlight` (= `chart-1`) | Orange accent for charts and data |
| `success` | Positive status pills |
| `scrim` / `on-media` | Gradients and text over video or images |
| `--radius` = 0.875rem | `rounded-xl` ≈ 20px for cards, `rounded-lg` for inputs and inset panels |

## Backend: Supabase

- Project `diwvhzriwkpkocyguaet` (eu-north-1). Keys go in `.env.local` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`); see `.env.example`. Never commit the secret/service-role key.
- Schema and seed live in `supabase/migrations/*.sql` and `supabase/seed.sql`. Every schema change gets a new migration file; Row Level Security is on for every table. **Every new `public` table needs an explicit `grant select, insert, update, delete on table public.<name> to anon, authenticated, service_role;` in the migration that creates it** (Supabase stopped auto-granting on 2026-10-30; `20261021000001_explicit_api_grants.sql` covers the tables that existed before).
- Tables:
  - `profiles` (public; `auth_user_id` is null for the seeded demo creators)
  - `seller_settings` (owner only)
  - `listings` (public, with a `preview` teaser)
  - `recipes` (readable only for free listings, the creator, or buyers)
  - `purchases`, `likes` and `saves` (owner only; triggers keep the listing counters in sync)
  - Storage bucket `media`: public read, and users write only to `<auth uid>/…`
- Helper and trigger functions live in the private `private` schema, not the public API.
- Clients:
  - `lib/supabase/server.ts` for server components and routes
  - `lib/supabase/client.ts` for the browser
  - `proxy.ts` refreshes sessions (Next 16's renamed middleware)
  - Rows map to app types in `lib/supabase/mappers.ts`
- Reads: `lib/data.ts` (async, cached per request) reads Supabase, falling back to `lib/mock` when env vars are missing, so a fresh clone still runs.
- Locked recipes: unbought recipes arrive as a teaser (`listing.recipeLocked`), and `useOwnedRecipe()` fetches the full recipe once owned.
- Account: `<AccountSync>` loads the signed-in account into the store; store actions write purchases, likes, saves, profile, seller setup and payout threshold back through `lib/supabase/account.ts`.
- Publishing: `lib/supabase/publish.ts` uploads media to Storage, then inserts the listing and its recipe.
- Auth: Google only for now. Email magic link is hidden (`EMAIL_SIGNIN_ENABLED = false` in `lib/flags.ts`, since 2026-11-07: links opened in a different browser than the one that asked, e.g. from X's in-app browser, fail the PKCE check, and the built-in mailer barely delivers). To bring it back: switch to a 6-digit code (`signInWithOtp` + `verifyOtp({ type: "email" })`) and set up custom SMTP (Resend). `/auth/callback` exchanges the code, `/auth/confirm` handles token-hash links. After the first sign-in, people pick a username, which creates their profile.
- **Sign-in wall:** `proxy.ts` sends signed-out visitors to `/signin?next=…` for every page except `/signin`, `/auth/*`, `/privacy`, `/terms`, `/credits` and `/api/*`. Link-preview/search crawlers (by user agent) and static files (clips, posters, icons, OG images) pass through. The sign-in page leads with "Every masterpiece has a recipe."
- **Social apps' built-in browsers:** Google sign-in fails inside X, Instagram, LinkedIn, Facebook, TikTok etc. (2026-11-26: 29 visits from the X app, 0 sign-ups; on Android the sign-in lands in Chrome and fails with `error=link`). `detectInAppBrowser()` (`lib/in-app-browser.ts`) spots them. **Continue with Google stays the main button for everyone** (founder's call, 2026-11-26: no Copy link, no screen replacing the button); inside those apps `<InAppHint>` adds one small line under it: Android "Not working in the X app? Open in Chrome" (`intent://` link), iPhone "Tap ⋯ and choose Open in Safari". Tracked as `in_app_browser_seen` / `open_in_browser_clicked`.
- **Notifications:** `notifications` table (RLS: recipients read and mark their own) is written only by `private.notify_listing_activity()` triggers on likes, saves and purchases: real creators hear when someone else likes, saves or unlocks their post; un-liking/un-saving removes the unseen notification. The bell (`components/notifications/notification-bell.tsx`, unread count polled every minute) replaces the search shortcut in the Discover header and opens `/notifications`, which marks everything read.
- **Admin (`/admin`, "Live stats"):** private dashboard for the team. Admins are rows in `private.admins` (ghost, atomthecreator; add more with SQL). `<PresencePing>` (root layout) calls `touch_presence()` every 2 minutes while a signed-in tab is visible, filling `private.presence` (online now = last 5 min) and `private.daily_active`. `components/admin/admin-dashboard.tsx` calls `am_i_admin()` and `admin_overview()` (one jsonb: counts, 14-day sign-ups, top posts, latest activity, posts waiting for verification) every 30s; Verify calls `admin_set_verified()`. Every function checks `private.is_admin()` in the database (`supabase/migrations/20261014000001_admin_dashboard.sql`); non-admins see an empty state. Signed-out visits aren't counted (they hit the sign-in wall).
- **Video size (storage traffic):** the free plan's egress limit took the whole project down on 2026-10-19 (Supabase answers 402; `lib/supabase/errors.ts` shows a friendly maintenance message instead). Supabase is now Pro with the spend cap on. Uploaded videos are re-encoded in the browser before upload by `compressVideo()` (`lib/video-compress.ts`, Mediabunny: H.264 MP4, short side ≤ 720px, medium quality, only if ≥ 3 MB and ≥ 15% smaller; originals up to 200 MB accepted if the result fits the 50 MB limit). Run `detectAiTag()` on the original first. Admin → **Optimise videos** shrinks already-posted videos the same way (`admin_videos()`, `admin_replace_video()`, uploads `media-opt-*.mp4` next to the original; migration `20261019000001_admin_optimise_videos.sql`).
- **Founding Creators:** the first 50 people outside the team (`private.is_team_profile`: ghost, davinci88, grant0007, atomthecreator) to post get `profiles.founding_number` 1–50, assigned by the `listings_assign_founding_number` trigger on their first post (users can't set it: `guard_founding_number`). Shown by `<FoundingBadge>` on profiles, the recipe page creator line and the reel overlay (compact); `/sell` step 1 shows spots left (`<FoundingSpots>`), and publishing a first post toasts "You're Founding Creator #n". Migration `20261020000001_founding_creators.sql`. Junk posters can lose their spot: add them to `private.founding_revoked` and null their number (queries in `20261120000001_founding_revoked.sql`); they never get one again, and the next real creator gets the lowest free number.
- **Install prompt (home screen icon):** `app/manifest.ts` + icons make the site installable. `<InstallPrompt>` (`components/shell/install-prompt.tsx`, root layout) shows a "Keep Ai Recipy on your phone" card above the dock for signed-in phone users once they're coming back (last visit 30+ min ago) or just enjoyed something (`markEngaged()`, called after copying a prompt). Android/Chrome gets a one-tap "Add to home screen" (`beforeinstallprompt`); iPhone/iPad get the two Share-menu steps. Never in the installed app; "Not now" snoozes 14 days (localStorage `airecipy-install-dismissed`).
- **Welcome back / What's new:** `touch_presence()` returns `{ previousSeenAt, joinedAt }` (`useVisitInfo()` in `presence-ping.tsx`). `<WelcomeBackDialog>` (`components/shell/welcome-back-dialog.tsx`) greets signed-in people back after 2+ days away ("Welcome back, @user 👋 We missed you!") with the `UPDATES` list, shown once per `UPDATE_ID` (localStorage `airecipy-whats-new`); before visits were tracked it goes by account age. Main button: "Add your photo" (`/profile?edit=1` opens Edit profile) if they have none, else "Post a recipe". It replaces the first-visit `<WelcomeDialog>` for that visit. **To announce something new: edit `UPDATES` and bump `UPDATE_ID`.** Preview with `?whats-new` on any page.
- **Copying prompts (low friction):** the recipe card (desktop panel beside the reel, the See Recipe sheet, Explore preview) has a **Copy** pill on the Prompts step (`CopyPromptButton` in `recipe-card.tsx`, `RecipeStep`'s `action`). One tap copies every prompt with text via `copyPrompt()` (`lib/copy-prompt.ts`), fetching the full recipe if it's still a teaser (the clipboard write starts inside the tap for Safari), and unlocks the free recipe (`purchase()`) so the creator still gets the unlock. PDF-only prompts open the recipe page. The recipe page has per-prompt `<CopyButton>`s. Reels have no copy or save button: the column is like, comments, share and ⋯ (Save lives in the ⋯ menu).
- **Comments:** `comments` table (RLS: signed-in people read comments on live posts and write as themselves; authors, the post's creator and admins delete; max 5 a minute per person), counted in `listings.comments` by trigger, and `private.notify_comment()` notifies the creator (`notifications.type = 'comment'`, `comment_id` so deleting the comment removes it). `<CommentsPanel>` (`components/comments/`) is on the recipe page and in `<CommentsSheet>` from the reel's comment button (bottom sheet on phones, side panel from md). Migration `20261019000002_comments.sql`.
- **Profile pictures:** Edit profile has Add/Change/Remove photo. `uploadAvatar()` (`lib/supabase/avatar.ts`) centre-crops to a 400×400 JPEG and uploads to `media/<uid>/avatar/…` (new file name each time); the URL is saved in `profiles.avatar_url` and mirrored as `SessionUser.avatarUrl` (dock, profile header) and `Creator.avatarUrl` (feeds, notifications). Saving refreshes the cached catalog.
- **Images are unoptimized** (`images.unoptimized` in `next.config.ts`): Vercel's image optimiser is metered, and on 2026-11-07 the Hobby quota ran out (402 `OPTIMIZED_IMAGE_REQUEST_PAYMENT_REQUIRED`), so new posts' images broke. Uploads are already downscaled to ≤1080px JPEGs in the browser (`lib/media.ts`), so `next/image` just serves the file. Don't turn optimisation back on without a paid plan or a custom loader.
- **Analytics (PostHog):** `instrumentation-client.ts` starts `posthog-js` only when `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` and `NEXT_PUBLIC_POSTHOG_HOST` are set (otherwise everything is a no-op). Always go through `lib/analytics.ts` (`track()`, `trackError()`, `identify()`), never `posthog` directly. People are identified by Supabase user id + username, **never email**; visitors stay anonymous (`person_profiles: "identified_only"`); session recording is off. Unlocks, saves, likes and follows are tracked once, inside the store actions in `app-store.tsx`; other events: `signed_up`, `prompt_copied`, `listing_shared`, `listing_published`/`listing_updated`/`listing_deleted`, `comment_added`, `profile_updated`. The privacy page (section 2 and 6) describes this: update it if what's collected changes.
- Footer socials come from `SOCIAL_LINKS` in `lib/brand.ts` (X is https://x.com/AiRecipy); `null` entries show the icon without a link.
- Editing and deleting: owners see Edit post / Delete on their post (and in Profile → Listings). `/r/[slug]/edit` reuses `CreateListingForm` with `editing` (from Details on, no drafts; `valuesFromListing()` fills it) and saves through `updateListing()` (replaced media gets new file names). Delete is a soft delete (`deleteListing()` sets `listings.archived_at`): RLS hides it from everyone except the creator and its buyers, who keep their recipe, and it can't be bought any more.
- Still browser-only: follows, drafts, and the dashboard's sample sales/earnings.

## Design language

- Soft neutral grey page background (`bg-background`).
- White cards (`<Card>`) with a large radius (~20px, `rounded-xl`) and hairline borders (built into Card as a `ring-1 ring-foreground/10`).
- Inset muted panels inside cards for grouped info (`<InsetPanel>`, which is `rounded-lg bg-muted p-4`).
- Small uppercase tracked labels over large bold values (`.label-caps` utility plus `<Stat>`).
- Primary blue pill buttons (`<Button size="pill">`), full-width at the bottom of cards (`className="w-full"` inside `CardFooter`).
- Orange (`highlight` / `chart-1`) is the accent for charts and data.
- Generous padding: Card spacing defaults to `--spacing(6)`, or `size="sm"` for `--spacing(4)`.
- **One clear action per card.**
- Navigation is pill-shaped: the active item is filled primary, and inactive ones are white with a hairline ring (header nav, Explore type pills).
- Listing cards (`components/shared/listing-card.tsx`) are a white `rounded-2xl` card with `p-3`, a `rounded-xl` image at 12:13, a frosted play badge bottom-right on videos (with a muted hover preview), a bold title, two muted lines of description, and the creator avatar and name with a large primary-blue price.
- Posting (`/sell`) works like TikTok or Reels, in 3 steps: **What are you posting?** (Videos, Motion graphics, or Websites & apps; picking one moves on. **Photos aren't offered for new posts** since 2026-11-08, as almost nobody posted them; old photo posts still show and edit as `photo`, and Explore keeps `?type=image` working without promoting it), then **Details** (cover on the left, fields on the right), then **Recipe** (the contents) → Publish. Previous step shows after step 1, Save to draft on every step, and Publish on the last. Drafts are saved in the store (`draft`). Creators pick **one or more tools** (`Listing.tools`, main one first, mirrored in `Listing.tool`); there is no version field any more (`toolVersion` is legacy and never shown).
- Recipe step parts: **Prompts** (required; each prompt can attach a PDF for long, detailed prompts: `RecipePrompt.fileUrl`/`fileName`, text then optional), **AI model** (one field, saved as the `{ key: "Model" }` setting; older posts' seeds/settings are kept when editing and shown as "AI model and settings", see `settingsLabel()`), **Reference assets** (name, note and an optional full-size image in `RecipeAsset.url`), Edit stack, Failed takes. PDFs (20 MB) and reference images (15 MB) are kept as blob URLs for the visit and uploaded on publish to `media/<uid>/<slug>/` with an unguessable name (`20261015000001_recipe_files.sql` allows PDFs); their links live only in the locked recipe, never in the public `preview`.
- Media can be any shape (`components/shared/fit-media.tsx`).
  - **Feed videos** fill an upright screen, like TikTok. On a sideways (landscape) screen they use `fitFor` and show whole.
  - **Feed images** use `FitImage`: they fill when close to the screen's shape, otherwise they show whole over a blurred backdrop.
  - **Listing page videos** show in their true shape (the frame takes the video's aspect ratio). They take over the screen when a phone is rotated sideways and have a fullscreen button.
  - Image posts hold up to 8 images (`Listing.images`) in `MediaCarousel`.
  - The `short:` variant targets sideways phones; use it to keep immersive layouts full-screen.
- The site footer (logo and tagline, Explore / Follow us / Legal columns) shows on every page except the full-screen feed.
- Empty states use `<EmptyState>`: an icon in a muted square, a title, one line of text, and one pill button.
- Dark mode: `next-themes` (`components/providers/theme-provider.tsx`) toggles the `.dark` class. The site is **dark by default for everyone**; light and system are opt-in, only from Profile → Settings → Appearance (no theme toggle in headers or menus). Every colour must come from a token with a `.dark` value.
- Every icon-only button has an `aria-label`. Every image has `alt`. Every video has a `poster`, and `preload="none"` when off-screen.
- Respect `prefers-reduced-motion`: no autoplay and no smooth scrolling when it's set (`usePrefersReducedMotion`). Exception, by product decision: home reels always autoplay, **with sound by default** (browsers block sound until the first tap, so reels play muted with a "Tap for sound" chip until then; `m` toggles sound on desktop). Their expand button opens the preview (`RecipeModal`); tapping the video pauses.
- Feed order: posts are ranked by `rankScore()`: **real posts (creators with a login) always come first, newest on top**, then the seeded demo posts by trending score (`Listing.demo`, set in `fetchCatalog()` from `profiles.auth_user_id` being null; only the flag leaves the server), then laid out **video-first** by `videosFirst()` in `lib/data.ts`: up to 4 videos, then one photo or website, repeating. This applies to the home feed and Explore's default Trending view (All). Explore's masonry places tiles row by row into the shortest column (`useColumnCount`), so the first items sit across the top.
- Mobile-first: check at 375px with no horizontal scroll.
- Scrolling: on phones (< md) the **page itself scrolls** so the browser can tuck its toolbar away; the dock is a full-width bar fixed to the bottom (`--spacing-dock-bar`, includes the home-indicator inset), and the home feed snaps on `<html>` (`.snap-feed`) with each reel `100dvh` minus the bar. From md up, the frame is fixed and the canvas (`#canvas`) scrolls inside it. Don't assume either scroller: use viewport-based IntersectionObservers and `scrollIntoView`.

## Conventions

- Server components by default; add `"use client"` only where needed (state, effects, browser APIs, event handlers).
- Shared types in `lib/types.ts`.
- Data access goes through `lib/data.ts` (Supabase, with `lib/mock/` as the fallback and the seed source).
- Client state lives in `components/providers/app-store.tsx` (`useAppStore()`, an external store cached in `localStorage`; no provider needed). With Supabase configured, it mirrors the signed-in account (see Backend).
- Feature components in `components/<feature>/` (`feed`, `explore`, `listing`, `auth`, `sell`, `profile`, `dashboard` for the seller tools, `shell`). Cross-feature building blocks are in `components/shared/`. shadcn primitives are in `components/ui/`.
- **Profile** (`/profile`, formerly Dashboard; `/dashboard` redirects).
  - For everyone: Profile (header plus your posts), Library (purchased, saved and liked) and Settings.
  - Seller tools under a "Selling" label: Overview, Listings, Sales and Payouts.
  - Public creator profiles are at `/u/[username]` (`profileHref()` in `lib/profile.ts`), and creator names across the app link there.
- **Uploads must be made with AI.** Every uploaded cover image or video is checked with `detectAiTag()` in `lib/ai-provenance.ts`. Many tools (including some Higgsfield exports) don't embed a tag, so untagged files are accepted. **Proof is optional for every post** (since 2026-10-20, to cut posting friction): a share link, and for **motion graphics only** (since 2026-11-23) up to 3 screenshots (`proofShots`, `<ProofShotsField>`; older posts that already have screenshots still show them). Posts without proof go live but can't get `<VerifiedBadge>`; untagged uploads get a note suggesting it (`needsProofLink()` in `listing-schema.ts` now only drives that hint). Failed-attempt images aren't checked.
  - **Junk posts are blocked** at the form: `lib/junk-text.ts` (`looksLikeJunk()` on title and description, `isRealPrompt()` on prompts: 3+ words, or a link, and not keyboard mashing like "asddasasdasdsa"). Since 2026-11-20, after a junk post took Founding Creator #13.
  - The check reads the original file's provenance metadata: C2PA Content Credentials or an IPTC digital source type of trained algorithmic media, or generator metadata (Stable Diffusion or ComfyUI PNG data, or a known AI tool named in a software/creator-tool field).
  - Files without a tag show a note asking for the proof link. Posts store `Listing.aiTag` when found, but no "Made with AI" label is shown: the only badge on posts is `<VerifiedBadge>` (team-checked proof link).
  - Run the check on the original `File`, before any canvas re-encode, which strips metadata.
  - This is client-side only; production must also verify C2PA signatures on the server.
- **Motion graphics.** Tools with `kind: "motion"` (Claude Code, Codex, Cursor, Remotion, After Effects, Jitter) make a `motion` post: a video upload (`listings.type = 'video'`), told apart by its main tool (`toolKind()`, `postTypeOf()`). They're usually rendered from code on the creator's own computer, so they never carry an AI tag; screenshots are the natural proof. Explore has a Motion graphics type (`matchesType()` in `lib/data.ts`).
- **Website recipes and proof links.** Tools have a `kind` (`media`, `website` or `motion`, in `lib/mock/tools.ts`). Websites & apps posts have **no upload**: the creator pastes the live link and `captureWebsite()` (`lib/screenshot.ts`, Microlink from the browser, free tier ~25/day per visitor, no key) captures 1280×1200 (the hero and about half of the next section) as the cover. They skip the AI-tag check; the proof link is optional (a live link that is itself one, e.g. `*.lovable.app`, is saved as the proof). Explore has a Websites type.
  - The proof link is the tool's share link (e.g. `higgsfield.ai/s/…`, `chatgpt.com/share/…`, `claude.ai/share/…`), checked against `Tool.proofLinks` by `isProofLinkFor()`. It's optional for media posts.
  - It's stored privately in `listing_proofs` (`url`, `screenshots`; RLS: **the creator and admins only**, since 2026-11-08: buyers no longer see it, as creators don't want their chat links public). Screenshots go to the private `proofs` Storage bucket under `<uid>/<slug>/proof-<random>.jpg` (`saveProof()` in `publish.ts`); the creator's edit form and the admin dashboard show them with signed URLs (`proofShotUrls()` in `lib/supabase/proof.ts`). Migration `20261108000001_private_proof_screenshots.sql`.
  - The team verifies posts from `/admin` (Waiting for verification shows the link and screenshots) or by setting `listings.verified_at` in Supabase (queries in `supabase/migrations/20261009000001_website_recipes_and_proof.sql`), which shows `<VerifiedBadge>`. Creators can't set it, and changing the proof link clears it.
  - Website posts may have a public `liveUrl` ("Visit the live site").
- **Payments are off for now** (`PAYMENTS_ENABLED = false` in `lib/flags.ts`): every recipe is free. Prices are treated as 0 in `listingFromRow()` and the demo data, every listing's `price_cents` is 0 in the database (old prices kept in `pricing.previousPrice`, see `supabase/migrations/20261010000003_free_for_now.sql` for the restore query), and price, checkout, payout, earnings and sales UI is hidden behind the flag. There is no seller setup while payments are off: `/sell` goes straight to the form and silently marks the user a seller (`becomeSeller` with empty values) so Profile → Listings works. Flip the flag (and restore prices) to bring payments back.
- Prices are integers in cents. Format with `formatPrice` from `lib/format.ts`. The platform fee is 20% (`PLATFORM_FEE` in `lib/format.ts`).
- Next 16: `params` and `searchParams` are Promises. Read the guides in `node_modules/next/dist/docs/` before using unfamiliar APIs.
