import { NextResponse, type NextRequest } from "next/server"

import { updateSession } from "@/lib/supabase/proxy"

/**
 * Pages that need an account. Everything else (the feed, Explore, recipe pages,
 * creator profiles) is open to everyone; unlocking, liking, saving, commenting
 * and following ask for sign-up in the page itself (useRequireAccount).
 */
const MEMBER_PATHS = ["/sell", "/profile", "/dashboard", "/notifications", "/admin"]

function needsAccount(pathname: string) {
  return (
    MEMBER_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ||
    /^\/r\/[^/]+\/edit\/?$/.test(pathname)
  )
}

/**
 * Keeps the Supabase session fresh, and sends signed-out visitors who open a
 * members-only page to /signin, then back to where they were going.
 */
export async function proxy(request: NextRequest) {
  const { response, signedIn } = await updateSession(request)
  const { pathname, search } = request.nextUrl
  if (signedIn !== false || !needsAccount(pathname)) return response
  const url = new URL("/signin", request.url)
  url.searchParams.set("mode", "signup")
  if (pathname === "/sell" || pathname.startsWith("/sell/")) url.searchParams.set("reason", "post")
  url.searchParams.set("next", `${pathname}${search}`)
  const redirect = NextResponse.redirect(url)
  // Keep any refreshed session cookies
  response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie))
  return redirect
}

export const config = {
  // Everything except static files: assets, images, videos and the generated icons/previews
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|opengraph-image|twitter-image|manifest.webmanifest|robots.txt|sitemap.xml|posters/|logos/|fonts/|clips/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|woff2|mp4|webm)$).*)",
  ],
}
