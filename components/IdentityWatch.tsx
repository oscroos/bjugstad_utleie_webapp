"use client";

import { useEffect, useRef } from "react";
import type { Session } from "next-auth";
import { getSession, useSession } from "next-auth/react";
import { onIdentityChange } from "@/lib/impersonation-client";

// Keeps a tab honest about who the browser is signed in as.
//
// A page is drawn for one user, but the session cookie belongs to the whole
// browser. When an administrator starts or stops acting as another user in one
// tab, every other tab is from then on signed in as someone other than the
// user it was drawn for. Such a tab loads its page again, so what is on screen
// always belongs to the user the next click will be made as.

const RELOAD_KEY = "bu-identity-reload";
// A tab never loads its page again more often than this, whatever happens.
const RELOAD_PAUSE_MS = 15_000;

export default function IdentityWatch({
  userId,
  actingSince,
}: {
  /** The user the server drew this page for. Null when nobody was signed in. */
  userId: string | null;
  /** When the administrator began acting as that user. Null when the user is simply themselves. */
  actingSince: string | null;
}) {
  // The session as the sign-in library holds it. It is fetched again when the tab comes back into view.
  const { data } = useSession();
  const lookRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!userId) return;
    let active = true;
    let timer: number | undefined;

    // Asks who the cookie says the browser is right now, and loads the page
    // again if that is someone other than the user the page was drawn for.
    const look = () => {
      getSession({ broadcast: false })
        .then((session) => {
          if (!active || !isSomeoneElse(session, userId, actingSince)) return;
          const wait = reloadPause();
          if (wait > 0) {
            // This tab loaded its page again a moment ago. Look once more when the pause is over.
            window.clearTimeout(timer);
            timer = window.setTimeout(look, wait);
            return;
          }
          reload();
        })
        .catch(() => {});
    };
    lookRef.current = look;

    // Once per page load. Asking also renews the cookie, as every page load
    // did before the server began handing the session to the page.
    look();

    // Another tab says it has changed who the browser is signed in as.
    const stopListening = onIdentityChange(look);

    return () => {
      active = false;
      window.clearTimeout(timer);
      lookRef.current = () => {};
      stopListening();
    };
  }, [userId, actingSince]);

  // The sign-in library has fetched the session again, and it names someone else.
  useEffect(() => {
    if (isSomeoneElse(data, userId, actingSince)) lookRef.current();
  }, [data, userId, actingSince]);

  return null;
}

function isSomeoneElse(live: Session | null | undefined, userId: string | null, actingSince: string | null) {
  // Not signed in, on the server or in the browser: that is for the sign-in pages to handle.
  if (!userId || !live?.user?.id) return false;
  return live.user.id !== userId || (live.impersonation?.startedAt ?? null) !== actingSince;
}

/** How long this tab still has to wait before it may load its page again. 0 when it may. */
function reloadPause(): number {
  try {
    const last = Number(window.sessionStorage.getItem(RELOAD_KEY) ?? 0);
    return Math.max(0, RELOAD_PAUSE_MS - (Date.now() - last));
  } catch {
    // No storage to remember the last reload in.
    return 0;
  }
}

function reload() {
  try {
    window.sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    // Reload anyway.
  }
  window.location.reload();
}
