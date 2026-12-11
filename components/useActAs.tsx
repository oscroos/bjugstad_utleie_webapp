"use client";

import { useCallback, useState } from "react";
import { useDialogs } from "@/components/dialogs/ConfirmDialog";
import { IMPERSONATION_MAX_MINUTES } from "@/lib/impersonation";
import { startActingAs } from "@/lib/impersonation-client";

/**
 * "Opptre som bruker", for a button on a user: asks first, starts, and then
 * loads the portal again as that user. `pendingId` is the user it is being
 * started for, while that is under way.
 */
export function useActAs() {
  const { confirm } = useDialogs();
  const [pendingId, setPendingId] = useState<string | null>(null);

  const actAs = useCallback(
    async (user: { id: string; name: string | null }) => {
      const name = user.name?.trim() || "brukeren";
      const confirmed = await confirm({
        title: `Opptre som ${name}?`,
        message: (
          <>
            <p>
              Du ser portalen slik brukeren ser den, og det du gjør blir gjort på vegne av brukeren. Under Aktivitet står
              det at det var du som gjorde det.
            </p>
            <p className="mt-2">
              Det avsluttes når du trykker «Avslutt» øverst på siden, og av seg selv etter {IMPERSONATION_MAX_MINUTES}{" "}
              minutter.
            </p>
          </>
        ),
        confirmLabel: "Opptre som bruker",
      });
      if (!confirmed) return;

      setPendingId(user.id);
      const result = await startActingAs(user.id);
      if (result.ok) {
        // A full page load, so that everything on screen is fetched as the other user.
        window.location.assign("/");
        return;
      }

      setPendingId(null);
      void confirm({
        title: "Kunne ikke opptre som brukeren",
        message: result.error,
        confirmLabel: "OK",
        closeInCorner: true,
      });
    },
    [confirm],
  );

  return { actAs, pendingId };
}
