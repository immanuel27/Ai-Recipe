import "server-only"

import { unstable_cache } from "next/cache"

/** Our own origins: a site whose frame-ancestors names one of these lets us embed it */
const OUR_HOSTS = ["airecipy.com", "www.airecipy.com"]

/**
 * Can a website post's live site be shown inside Ai Recipy (an iframe)?
 * Sites opt out with `X-Frame-Options` or CSP `frame-ancestors`; a blocked
 * frame just shows the browser's error page, so we ask the site first and
 * keep the cover screenshot when it says no (or doesn't answer).
 */
export const canEmbed = unstable_cache(checkEmbeddable, ["embed-check-v1"], { revalidate: 60 * 60 * 24 })

async function checkEmbeddable(url: string): Promise<boolean> {
  if (!isPublicHttpsUrl(url)) return false
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(6000),
      headers: { "user-agent": "Mozilla/5.0 (compatible; AiRecipyPreview/1.0)" },
      cache: "no-store",
    })
    // We only need the headers
    res.body?.cancel().catch(() => {})
    if (!res.ok || !isPublicHttpsUrl(res.url || url)) return false
    return allowsFraming(res.headers)
  } catch {
    return false
  }
}

export function allowsFraming(headers: Headers): boolean {
  const xfo = headers.get("x-frame-options")?.trim().toLowerCase()
  if (xfo && (xfo === "deny" || xfo === "sameorigin")) return false

  const csp = headers.get("content-security-policy")
  if (csp) {
    for (const directive of csp.split(";")) {
      const [name, ...sources] = directive.trim().toLowerCase().split(/\s+/)
      if (name !== "frame-ancestors") continue
      const ok = sources.some(
        (s) =>
          s === "*" ||
          s === "https:" ||
          OUR_HOSTS.some((h) => s === h || s === `https://${h}` || s === "*.airecipy.com" || s === "https://*.airecipy.com")
      )
      if (!ok) return false
    }
  }
  return true
}

/** https only, and never an IP address or a local name (no peeking at private networks) */
function isPublicHttpsUrl(raw: string) {
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    return false
  }
  if (u.protocol !== "https:" || u.username || u.password) return false
  const host = u.hostname.toLowerCase()
  if (!host.includes(".") || host.endsWith(".local") || host.endsWith(".internal") || host === "localhost") return false
  if (/^[\d.]+$/.test(host) || host.startsWith("[")) return false
  return true
}
