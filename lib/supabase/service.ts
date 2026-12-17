import "server-only"

import { createClient } from "@supabase/supabase-js"

import { SUPABASE_URL } from "@/lib/supabase/env"

/**
 * Supabase with the secret key: bypasses Row Level Security. Server only, and only for what users
 * must not do themselves (recording paid purchases and orders from Bachs webhooks, payout accounts).
 * Env: SUPABASE_SECRET_KEY (sb_secret_…, Vercel only; never NEXT_PUBLIC_, never committed).
 */
export function createServiceClient() {
  // The Supabase ↔ Vercel integration names it SUPABASE_SERVICE_ROLE_KEY
  const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!SUPABASE_URL || !key) throw new Error("SUPABASE_SECRET_KEY is not set")
  return createClient(SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } })
}
