import "server-only"

import { createHmac, timingSafeEqual } from "node:crypto"

/**
 * Bachs (bachs.io) payments, server only. Plain fetch against the REST API (the Node SDK doesn't
 * cover Connect yet). The key decides the environment: sk_sandbox_… → sandbox, sk_live_… → live.
 * Money is a decimal string ("12.00"), never cents; we store cents and convert at the edge.
 *
 * Env: BACHS_API_KEY, BACHS_WEBHOOK_SECRET (the endpoint's signing secret).
 */

const KEY = process.env.BACHS_API_KEY
export const bachsConfigured = !!KEY
export const bachsLive = !!KEY?.startsWith("sk_live_")
const BASE = bachsLive ? "https://api.bachs.io/v1" : "https://sandbox-api.bachs.io/v1"

/** Our cut of every sale (mirrors PLATFORM_FEE in lib/format.ts) */
export const PLATFORM_FEE_RATE = 0.2

export class BachsError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string
  ) {
    super(message)
  }
}

async function call<T>(
  method: "GET" | "POST",
  path: string,
  {
    body,
    idempotencyKey,
    accountId,
  }: { body?: unknown; idempotencyKey?: string; /** Act as this connected (creator) account */ accountId?: string } = {}
): Promise<T> {
  if (!KEY) throw new BachsError("Payments aren't set up yet.", 503)
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      ...(accountId ? { "X-Account-Id": accountId } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  })
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  if (!res.ok) {
    // Bachs answers { detail, error_code }; detail can be a string or a list of field errors
    const err = (typeof data.error === "object" && data.error ? data.error : data) as {
      message?: string
      code?: string
      detail?: unknown
      error_code?: string
    }
    const detail = Array.isArray(err.detail)
      ? err.detail.map((d) => (d as { msg?: string })?.msg ?? String(d)).join("; ")
      : typeof err.detail === "string"
        ? err.detail
        : undefined
    console.error(`Bachs ${method} ${path} → ${res.status}`, JSON.stringify(data).slice(0, 1000))
    throw new BachsError(
      err.message ?? detail ?? `Bachs request failed (${res.status})`,
      res.status,
      err.code ?? err.error_code
    )
  }
  return data as T
}

/** 1999 → "19.99" */
export function toAmount(cents: number) {
  return (cents / 100).toFixed(2)
}

// ─── Checkout ──────────────────────────────────────────────────────────────────

export type CheckoutSession = { checkout_id: string; checkout_url: string; status: string; expires_at: string }

/**
 * A one-off USD checkout for one recipe as a DIRECT charge: the creator's Bachs account is the
 * seller (X-Account-Id), Bachs's processing fee comes out of their sale, and our platform fee is
 * credited to Ai Recipy when the charge settles.
 */
export function createRecipeCheckout(input: {
  orderId: string
  title: string
  amountCents: number
  platformFeeCents: number
  sellerAccountId: string
  email?: string
  successUrl: string
  cancelUrl: string
  metadata: Record<string, string>
}) {
  return call<CheckoutSession>("POST", "/checkout-sessions", {
    accountId: input.sellerAccountId,
    idempotencyKey: `checkout-${input.orderId}`,
    body: {
      pricing: { currency: "USD", price_type: "fixed", amount: toAmount(input.amountCents) },
      platform_fee: toAmount(input.platformFeeCents),
      reference: input.orderId,
      metadata: { ...input.metadata, title: input.title.slice(0, 200) },
      ...(input.email ? { customer: { email: input.email } } : {}),
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      expires_in_minutes: 60,
    },
  })
}

/** A checkout as Bachs reports it (GET), for confirming a payment without the webhook */
export type CheckoutDetails = {
  checkout_id?: string
  status?: string
  payment_status?: string
  reference?: string
  amount?: string
  currency?: string
  charge?: { id?: string; payment_id?: string; status?: string } | null
}

/** Read a checkout made on a creator's account (direct charge) */
export function getCheckout(checkoutId: string, sellerAccountId: string) {
  return call<CheckoutDetails>("GET", `/checkout-sessions/${encodeURIComponent(checkoutId)}`, {
    accountId: sellerAccountId,
  })
}

/** Webhooks say "paid", GET says "succeeded": both mean the money arrived */
export function isPaidStatus(paymentStatus: string | undefined) {
  return paymentStatus === "paid" || paymentStatus === "succeeded"
}

// ─── Connect: creator seller accounts ──────────────────────────────────────────

type Capability = { status?: string; requested?: boolean }
export type BachsAccount = {
  id: string
  livemode?: boolean
  is_active?: boolean
  capabilities?: Record<string, Capability | undefined>
  requirements?: { currently_due?: string[]; past_due?: string[] } | null
}

/** The ways a creator can be paid; any one active means they can sell (old names accepted too) */
const PAYMENT_CAPABILITIES = [
  "ngn_bank_transfer_payments",
  "ngn_card_payments",
  "usd_card_payments",
  "mobile_money_payments",
  "bank_transfer",
  "card_collection",
  "ngn_card_collection",
]

export type SellerStatus = "pending" | "restricted" | "rejected" | "ready"

/**
 * Where a creator is with Bachs: ready to sell, owes details, being checked, or turned down.
 * "Ready" needs BOTH a payment capability on AND nothing owed: the sandbox switches payments on
 * at creation, before any ID check, and we only sell for creators who finished verifying.
 */
export function sellerStatus(account: BachsAccount): { status: SellerStatus; chargesReady: boolean } {
  const caps = PAYMENT_CAPABILITIES.map((name) => account.capabilities?.[name]).filter(
    (c): c is Capability => !!c && c.requested !== false
  )
  if (caps.length && caps.every((c) => c.status === "rejected" || c.status === "unsupported")) {
    return { status: "rejected", chargesReady: false }
  }
  const owed = [...(account.requirements?.currently_due ?? []), ...(account.requirements?.past_due ?? [])]
    // Sandbox only: Bachs's test face scan can't always be finished (network error, 2026-12-15),
    // and Bachs doesn't gate anything on it in sandbox. Live still needs it done.
    .filter((field) => bachsLive || !field.endsWith(".identity_check"))
  if (owed.length > 0) return { status: "restricted", chargesReady: false }
  if (caps.some((c) => c.status === "active")) return { status: "ready", chargesReady: true }
  return { status: "pending", chargesReady: false }
}

/**
 * A seller account for a creator (direct charges): Bachs runs the ID check (BVN, NIN, selfie)
 * on its own pages and carries the risk; Bachs's processing fee comes out of each sale.
 * Responsibilities and dashboard are fixed for the account's life.
 */
export function createSellerAccount(input: {
  profileId: string
  email: string
  displayName: string
  firstName: string
  lastName: string
  country: string
}) {
  return call<BachsAccount>("POST", "/accounts", {
    // Same person, same details → same account if a request is retried
    idempotencyKey: `seller-${input.profileId}-${input.firstName}-${input.lastName}`.toLowerCase().slice(0, 120),
    body: {
      contact_email: input.email,
      display_name: input.displayName,
      first_name: input.firstName,
      last_name: input.lastName,
      country: input.country,
      entity_type: "individual",
      capabilities: {
        ngn_bank_transfer_payments: { requested: true },
        ngn_card_payments: { requested: true },
        usd_card_payments: { requested: true },
      },
      responsibilities: { losses: { collector: "bachs" }, fees: { collector: "bachs" } },
      dashboard: "none",
    },
  })
}

export function getAccount(accountId: string) {
  return call<BachsAccount>("GET", `/accounts/${accountId}`)
}

/**
 * A one-time Bachs page (expires in minutes): "onboarding" for the ID check, "update" to fix
 * details later, "payout_destination" to add the bank the creator gets paid to.
 */
export function createAccountLink(
  accountId: string,
  type: "onboarding" | "update" | "payout_destination",
  returnUrl: string,
  refreshUrl: string
) {
  return call<{ url: string; expires_at: string }>("POST", `/accounts/${accountId}/account-links`, {
    body: { type, return_url: returnUrl, refresh_url: refreshUrl },
  })
}

// ─── Webhooks ──────────────────────────────────────────────────────────────────

export type BachsEvent = {
  id: string
  type: string
  created_at: string
  /** Present on events about a connected (creator) account */
  account?: string
  data: Record<string, unknown>
}

/**
 * Verify `X-Bachs-Signature-V2: t=<unix>,v1=<hex>[,v1=…]`: HMAC-SHA256 of "<t>.<raw body>" with
 * the endpoint's signing secret, and no older than 5 minutes.
 */
export function verifyWebhook(rawBody: string, header: string | null): BachsEvent {
  const secret = process.env.BACHS_WEBHOOK_SECRET
  if (!secret) throw new BachsError("Webhook secret missing", 500)
  if (!header) throw new BachsError("Missing signature", 400)

  const parts = header.split(",").map((p) => p.trim().split("="))
  const t = parts.find(([k]) => k === "t")?.[1]
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v ?? "")
  if (!t || !sigs.length) throw new BachsError("Bad signature", 400)
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) throw new BachsError("Stale signature", 400)

  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest()
  const ok = sigs.some((s) => {
    const got = Buffer.from(s, "hex")
    return got.length === expected.length && timingSafeEqual(got, expected)
  })
  if (!ok) throw new BachsError("Bad signature", 400)
  return JSON.parse(rawBody) as BachsEvent
}
