"use client"

import * as React from "react"
import { CheckCircle2Icon } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { FieldError } from "@/components/ui/field"
import { VerifyToSell } from "@/components/sell/verify-to-sell"
import { useSellerStatus } from "@/hooks/use-seller-status"
import { PLATFORM_FEE } from "@/lib/format"
import { openBankSetup } from "@/lib/supabase/payouts"

/**
 * Profile → Payouts with real payments (Bachs direct charges): verify your ID with Bachs to sell,
 * then add the bank your earnings go to. Bachs's pages open in a new tab; landing back here from
 * one (?verify= / ?bank=) says so, and the status re-checks itself.
 */
export function BachsPayoutsCard() {
  const { state, refresh } = useSellerStatus({ pollMs: 5000 })
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  // This page is also where Bachs's tab comes back to
  React.useEffect(() => {
    const url = new URL(window.location.href)
    const verify = url.searchParams.get("verify")
    const bank = url.searchParams.get("bank")
    if (!verify && !bank) return
    url.searchParams.delete("verify")
    url.searchParams.delete("bank")
    window.history.replaceState(window.history.state, "", url)
    if (verify === "retry" || bank === "retry") toast("That Bachs link ran out. Start again below.")
    else toast.success("Thanks! If you were posting a recipe, you can close this tab and go back to it.")
  }, [])

  async function addBank() {
    setError(null)
    setBusy(true)
    const problem = await openBankSetup()
    setBusy(false)
    if (problem) setError(problem)
  }

  const ready = state !== "loading" && state.status === "ready"
  const keep = 100 - PLATFORM_FEE * 100

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-xl font-bold">Sell your recipes</CardTitle>
          <CardDescription>
            Buyers pay you through Bachs, our payments partner. You keep {keep}% of each sale, minus Bachs&apos;s
            payment fee.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <VerifyToSell state={state} refresh={refresh} />
        </CardContent>
      </Card>

      {ready && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl font-bold">
              {state.payoutsReady && <CheckCircle2Icon className="size-5 text-success" aria-hidden />}
              {state.payoutsReady ? "Your bank is set up" : "Add your bank"}
            </CardTitle>
            <CardDescription>
              {state.payoutsReady
                ? "Your earnings are paid out to this account through Bachs."
                : "Add the Nigerian bank account where your earnings should go. Bachs asks for it on its own secure page; Ai Recipy never sees it."}
            </CardDescription>
          </CardHeader>
          <CardFooter className="flex-col items-stretch gap-2">
            <Button
              size="pill"
              variant={state.payoutsReady ? "outline" : "default"}
              className="w-full"
              disabled={busy}
              onClick={addBank}
            >
              {busy ? "Opening Bachs…" : state.payoutsReady ? "Change bank account" : "Add your bank"}
            </Button>
            {error && <FieldError className="text-center">{error}</FieldError>}
          </CardFooter>
        </Card>
      )}
    </div>
  )
}
