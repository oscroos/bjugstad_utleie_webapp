// The browser side of acting as another user ("opptre som bruker"): the calls
// to /api/impersonation, and the signal that tells the browser's other tabs
// that it is now signed in as someone else.

const START_FAILED = "Kunne ikke begynne å opptre som brukeren. Prøv igjen.";
const NO_CONTACT = "Fikk ikke kontakt med portalen. Prøv igjen.";

/** Starts acting as the user. On success the caller should load a page again: the session cookie is now that user's. */
export async function startActingAs(userId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const response = await fetch("/api/impersonation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId }),
    });
    if (response.ok) {
      announceIdentityChange();
      return { ok: true };
    }
    const payload = (await response.json().catch(() => ({}))) as { error?: unknown };
    return { ok: false, error: typeof payload.error === "string" ? payload.error : START_FAILED };
  } catch {
    return { ok: false, error: NO_CONTACT };
  }
}

/** Stops acting as another user. True when the session is the administrator's again (or nobody's). */
export async function stopActingAs(): Promise<boolean> {
  try {
    const response = await fetch("/api/impersonation", { method: "DELETE" });
    if (!response.ok) return false;
    announceIdentityChange();
    return true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Between tabs
// ---------------------------------------------------------------------------
//
// The session cookie belongs to the whole browser, so a change in one tab
// changes who every other tab is signed in as. The tab that made the change
// says so, and the others load their page again (components/IdentityWatch.tsx).

const IDENTITY_CHANNEL = "bu-identity";
// A channel also reaches the other listeners in the same tab: the tab that
// made the change must not react to its own message.
const TAB_ID = Math.random().toString(36).slice(2);

function announceIdentityChange() {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(IDENTITY_CHANNEL);
  channel.postMessage({ from: TAB_ID });
  channel.close();
}

/** Calls `listener` when another tab has changed who the browser is signed in as. Returns how to stop listening. */
export function onIdentityChange(listener: () => void): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const channel = new BroadcastChannel(IDENTITY_CHANNEL);
  channel.addEventListener("message", (event: MessageEvent<{ from?: string } | null>) => {
    if (event.data?.from !== TAB_ID) listener();
  });
  return () => channel.close();
}
