/**
 * Pages that need an account. Everything else (the feed, Explore, recipe pages,
 * creator profiles) is open to everyone; unlocking, liking, saving, commenting
 * and following ask for sign-up in the page itself (useRequireAccount).
 */
const MEMBER_PATHS = ["/sell", "/profile", "/dashboard", "/notifications", "/admin"]

export function needsAccount(pathname: string) {
  const path = pathname.split(/[?#]/)[0]!
  return (
    MEMBER_PATHS.some((p) => path === p || path.startsWith(`${p}/`)) || /^\/r\/[^/]+\/edit\/?$/.test(path)
  )
}
