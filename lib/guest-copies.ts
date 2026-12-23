"use client"

import { toast } from "sonner"

import { signUpHref } from "@/components/auth/use-require-account"
import { track } from "@/lib/analytics"

/**
 * Signed-out visitors can copy a few prompts before we ask them to sign up
 * (founder's call, 2026-12-23: let them taste it first). Recipe and From X
 * copies count together, per browser (localStorage).
 */
export const FREE_GUEST_COPIES = 2

const KEY = "airecipy-guest-copies"

function used() {
  try {
    return Number(localStorage.getItem(KEY)) || 0
  } catch {
    return 0
  }
}

/** True while this visitor still has a free copy */
export function hasGuestCopy() {
  return used() < FREE_GUEST_COPIES
}

/** Count one copy; returns how many free copies are left */
export function spendGuestCopy() {
  const next = used() + 1
  try {
    localStorage.setItem(KEY, String(next))
  } catch {}
  return Math.max(0, FREE_GUEST_COPIES - next)
}

/** "Prompt copied", with a nudge to sign up that gets firmer on the last free copy */
export function guestCopiedToast(left: number) {
  toast.success("Prompt copied", {
    description:
      left > 0
        ? `${left} free ${left === 1 ? "copy" : "copies"} left. Sign up free to copy as many as you like.`
        : "That was your last free copy. Sign up free to keep copying.",
    action: {
      label: "Sign up",
      onClick: () => {
        track("signup_prompted", { reason: "recipe", from: "copy_toast" })
        window.location.assign(signUpHref("recipe", `${window.location.pathname}${window.location.search}`))
      },
    },
  })
}
