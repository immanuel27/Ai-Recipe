/**
 * Spot social apps' built-in browsers (X, Instagram, LinkedIn…). Google refuses or breaks
 * sign-in inside them: on 2026-11-26, 29 visits from the X app gave 0 sign-ups, and on
 * Android Google hands the sign-in back to Chrome, where it can't finish ("link expired").
 * The sign-in page uses this to send people to their real browser first.
 */

export type InAppBrowser = {
  /** The app's name as people know it, e.g. "X" */
  app: string
  os: "android" | "ios" | "other"
}

const APPS: [RegExp, string][] = [
  [/Twitter/i, "X"],
  [/Instagram/, "Instagram"],
  [/Barcelona/, "Threads"],
  [/FBAN|FBAV|FB_IAB|FBIOS/, "Facebook"],
  [/LinkedInApp/, "LinkedIn"],
  [/musical_ly|BytedanceWebview|TikTok/i, "TikTok"],
  [/Snapchat/, "Snapchat"],
  [/Line\//, "LINE"],
]

export function detectInAppBrowser(ua: string): InAppBrowser | null {
  const os = /Android/i.test(ua) ? "android" : /iPhone|iPad|iPod/i.test(ua) ? "ios" : "other"
  for (const [re, app] of APPS) if (re.test(ua)) return { app, os }
  // Any other Android app's web view ("; wv)") has the same problem
  if (os === "android" && /; wv\)/.test(ua)) return { app: "this app", os }
  return null
}

/** Android: a link that opens this page in Chrome (or the default browser if Chrome is missing). */
export function openInChromeUrl(href: string) {
  const url = new URL(href)
  return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(href)};end`
}
