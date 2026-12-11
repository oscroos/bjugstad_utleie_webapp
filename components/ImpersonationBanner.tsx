"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { IconUserShare } from "@tabler/icons-react";
import { stopActingAs } from "@/lib/impersonation-client";

// The banner an administrator sees at the top of every page while acting as
// another user ("opptre som bruker"): who they act as, and the way out.
//
// It lies above everything else, dialogs included, so the way out is always
// within reach. Its height is --app-top in app/globals.css, which is what
// moves the rest of the page down.

/** Where the administrator lands afterwards: the list they started from. */
const AFTER_EXIT = "/brukere";

export default function ImpersonationBanner({
  userName,
  expiresAt,
}: {
  /** The user the administrator is acting as. */
  userName: string | null;
  /** When it ends by itself, as an ISO timestamp. */
  expiresAt: string;
}) {
  const [state, setState] = useState<"idle" | "ending" | "failed">("idle");
  // The time on the clock when it ends. Worked out in the browser: the server may be in another time zone.
  const [endsAt, setEndsAt] = useState<string | null>(null);
  const ending = useRef(false);

  const end = useCallback(async () => {
    if (ending.current) return;
    ending.current = true;
    setState("ending");
    if (await stopActingAs()) {
      // A full page load: what is on screen was fetched as the other user.
      window.location.assign(AFTER_EXIT);
      return;
    }
    ending.current = false;
    setState("failed");
  }, []);

  useEffect(() => {
    const until = Date.parse(expiresAt);
    if (Number.isNaN(until)) return;
    setEndsAt(clockTime(until));

    const endIfOver = () => {
      if (Date.now() >= until) void end();
    };
    const timer = window.setTimeout(endIfOver, Math.max(0, until - Date.now()) + 1000);
    // A computer that sleeps does not run timers: look again when the page is back in view.
    document.addEventListener("visibilitychange", endIfOver);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", endIfOver);
    };
  }, [expiresAt, end]);

  const name = userName?.trim() || "en annen bruker";

  return (
    <div
      role="region"
      aria-label="Du opptrer som en annen bruker"
      className="fixed inset-x-0 top-0 z-[80] flex h-10 items-center justify-center gap-3 bg-amber-400 px-3 text-sm text-slate-900 shadow-[0_1px_0_rgba(15,23,42,0.18)]"
    >
      <IconUserShare className="h-[18px] w-[18px] shrink-0" stroke={1.75} aria-hidden="true" />
      <p className="min-w-0 truncate">
        Du opptrer som <strong className="font-semibold">{name}</strong>
        <span className="hidden lg:inline">
          . Det du gjør, blir gjort på vegne av brukeren.{endsAt ? ` Avsluttes automatisk kl. ${endsAt}.` : ""}
        </span>
      </p>
      {state === "failed" ? (
        <span role="alert" className="shrink-0 font-semibold text-red-800">
          Kunne ikke avslutte
        </span>
      ) : null}
      <button
        type="button"
        onClick={() => void end()}
        disabled={state === "ending"}
        className="shrink-0 cursor-pointer rounded-md bg-slate-900 px-3 py-1 text-xs font-semibold text-white transition hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 focus-visible:ring-offset-amber-400 disabled:cursor-wait disabled:opacity-60"
      >
        {state === "ending" ? "Avslutter..." : state === "failed" ? "Prøv igjen" : "Avslutt"}
      </button>
    </div>
  );
}

function clockTime(time: number) {
  const date = new Date(time);
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
