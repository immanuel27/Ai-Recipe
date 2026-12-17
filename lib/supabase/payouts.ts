/**
 * The signed-in creator's Bachs seller account, from the browser. Selling uses direct charges:
 * a creator verifies their ID with Bachs (BVN, NIN, selfie) before a paid recipe goes on sale.
 */

export type SellerStatus = "none" | "pending" | "restricted" | "rejected" | "ready"
export type SellerState = { status: SellerStatus; chargesReady: boolean; payoutsReady: boolean }

async function post<T>(path: string, body?: unknown): Promise<T & { error?: string }> {
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
    })
    const data = (await res.json().catch(() => ({}))) as T & { error?: string }
    if (!res.ok && !data.error) data.error = "Something went wrong. Try again."
    return data
  } catch {
    return { error: "Couldn't connect. Check your connection and try again." } as T & { error?: string }
  }
}

/** Fresh from Bachs (the server re-checks the account) */
export async function loadSellerState(): Promise<SellerState> {
  const data = await post<SellerState>("/api/seller/status")
  if (data.error) throw new Error(data.error)
  return { status: data.status, chargesReady: data.chargesReady, payoutsReady: data.payoutsReady }
}

/**
 * Open a Bachs page in a NEW tab, so a half-written post stays put. The tab opens inside the tap
 * (browsers block pop-ups opened after a network wait), then goes to Bachs once we have the link.
 */
async function openBachs(path: string, body?: unknown): Promise<string | null> {
  const tab = window.open("about:blank", "_blank")
  const { url, error } = await post<{ url?: string }>(path, body)
  if (url) {
    if (tab) tab.location.href = url
    else window.location.assign(url) // pop-ups blocked: go in this tab instead
    return null
  }
  tab?.close()
  return error ?? "Couldn't open Bachs. Try again."
}

/** Start (or continue) the ID check with Bachs; details are needed the first time only */
export function openVerification(details?: { firstName: string; lastName: string; country: string }) {
  return openBachs("/api/seller/verify", details)
}

/** Add or change the bank a verified creator gets paid to */
export function openBankSetup() {
  return openBachs("/api/seller/bank")
}
