"use client"

import * as React from "react"
import { CheckCircle2Icon, Loader2Icon, ShieldCheckIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InsetPanel } from "@/components/shared/inset-panel"
import { openVerification, type SellerState } from "@/lib/supabase/payouts"

/**
 * Verify with Bachs to sell (direct charges: the creator is the seller, so Bachs checks their ID:
 * name, BVN, NIN and a selfie). Bachs's pages open in a new tab so nothing here is lost; this
 * panel re-checks when the creator comes back. Nigeria only for now.
 *
 * `actions` renders under the panel for the "not ready yet" states (e.g. "Publish free for now").
 */
export function VerifyToSell({
  state,
  refresh,
  actions,
}: {
  state: SellerState | "loading"
  refresh: () => void
  actions?: React.ReactNode
}) {
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const [firstName, setFirstName] = React.useState("")
  const [lastName, setLastName] = React.useState("")

  async function verify(details?: { firstName: string; lastName: string; country: string }) {
    setError(null)
    setBusy(true)
    const problem = await openVerification(details)
    setBusy(false)
    if (problem) setError(problem)
    else refresh()
  }

  if (state === "loading") {
    return (
      <InsetPanel className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin" aria-hidden />
        Checking your verification…
      </InsetPanel>
    )
  }

  if (state.status === "ready") {
    return (
      <InsetPanel className="flex items-start gap-3">
        <CheckCircle2Icon className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
        <div className="flex flex-col gap-0.5">
          <span className="font-semibold">You&apos;re verified</span>
          <span className="text-sm text-muted-foreground">Bachs checked your ID. You can sell recipes.</span>
        </div>
      </InsetPanel>
    )
  }

  const errorLine = error && <FieldError>{error}</FieldError>

  if (state.status === "none") {
    const start = () => {
      if (!firstName.trim() || !lastName.trim()) return setError("Enter your first and last name.")
      void verify({ firstName, lastName, country: "NG" })
    }
    // Not a <form>: it sits inside the posting form. Enter in a name field starts it too.
    const onEnter = (e: React.KeyboardEvent) => {
      if (e.key !== "Enter") return
      e.preventDefault()
      start()
    }
    return (
      <div className="flex flex-col gap-5">
        <Intro />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="kyc-first">First name</FieldLabel>
            <Input
              id="kyc-first"
              autoComplete="given-name"
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              onKeyDown={onEnter}
              className="h-11"
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="kyc-last">Last name</FieldLabel>
            <Input
              id="kyc-last"
              autoComplete="family-name"
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              onKeyDown={onEnter}
              className="h-11"
            />
          </Field>
        </div>
        <p className="text-sm text-muted-foreground">
          Use the name on your BVN. Selling is open to creators in Nigeria for now; more countries soon.
        </p>
        {errorLine}
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button type="button" size="pill" disabled={busy} onClick={start}>
            {busy ? "Opening Bachs…" : "Verify with Bachs"}
          </Button>
          {actions}
        </div>
      </div>
    )
  }

  const copy = {
    pending: {
      title: "Bachs is checking your details",
      text: "This can take a little while. You can sell as soon as you're verified; we'll pick it up here automatically.",
      button: "Open verification again",
    },
    restricted: {
      title: "Bachs needs a bit more from you",
      text: "Finish your verification on Bachs (for example your BVN, NIN or selfie) to start selling.",
      button: "Continue verification",
    },
    rejected: {
      title: "Bachs couldn't verify you",
      text: "You can still post this recipe for free. Contact us if you think this is a mistake.",
      button: null,
    },
  }[state.status]

  return (
    <div className="flex flex-col gap-5">
      <InsetPanel className="flex items-start gap-3">
        {state.status === "pending" ? (
          <Loader2Icon className="mt-0.5 size-5 shrink-0 animate-spin text-muted-foreground" aria-hidden />
        ) : (
          <ShieldCheckIcon className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
        )}
        <div className="flex flex-col gap-0.5">
          <span className="font-semibold">{copy.title}</span>
          <span className="text-sm text-muted-foreground">{copy.text}</span>
        </div>
      </InsetPanel>
      {errorLine}
      <div className="flex flex-col gap-3 sm:flex-row">
        {copy.button && (
          <Button type="button" size="pill" variant={state.status === "pending" ? "outline" : "default"} disabled={busy} onClick={() => void verify()}>
            {busy ? "Opening Bachs…" : copy.button}
          </Button>
        )}
        {actions}
      </div>
    </div>
  )
}

function Intro() {
  return (
    <div className="flex items-start gap-3">
      <ShieldCheckIcon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden />
      <div className="flex flex-col gap-1">
        <span className="font-semibold">Verify your ID to sell</span>
        <span className="text-sm text-muted-foreground">
          Buyers pay you directly through Bachs, our payments partner, so they need to check who you are: your
          name, BVN, NIN and a quick selfie. It opens in a new tab and takes a few minutes. Ai Recipy never sees
          your BVN or ID.
        </span>
      </div>
    </div>
  )
}
