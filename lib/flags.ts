/**
 * Paid recipes through Bachs (bachs.io). Off: every recipe is free, prices are treated as $0
 * everywhere (lib/supabase/mappers.ts, lib/data.ts), and price, checkout, payout and earnings UI
 * is hidden. Switched by NEXT_PUBLIC_PAYMENTS_ENABLED=true (baked in at build time), so it can be
 * on locally against the Bachs sandbox while the live site stays free. Server routes also need
 * BACHS_API_KEY, BACHS_WEBHOOK_SECRET and SUPABASE_SECRET_KEY.
 */
export const PAYMENTS_ENABLED = process.env.NEXT_PUBLIC_PAYMENTS_ENABLED === "true"

/**
 * Email sign-in (a code typed on the page), shown as a quiet line under Google. Supabase's built-in mailer is
 * heavily rate-limited, so set up custom SMTP (e.g. Resend) in Supabase for it to
 * work reliably at scale. Set to false to show Google only.
 *
 * Off since 2026-11-07: magic links failed for most people (10 of 12), because a
 * PKCE link only works in the browser that asked for it (X's in-app browser →
 * Safari breaks it) and the built-in mailer barely delivers. Bring it back with a
 * 6-digit code typed on the same page plus Resend SMTP.
 *
 * Back on 2026-12-10 with the code (signInWithOtp + verifyOtp type "email"). The Supabase
 * "Magic Link" and "Confirm signup" email templates must show {{ .Token }}. Until Resend SMTP is
 * set up, the built-in mailer only sends a few emails an hour.
 */
export const EMAIL_SIGNIN_ENABLED = true
