"use client";

import { IconPencil } from "@tabler/icons-react";
import { useDialogs } from "@/components/dialogs/ConfirmDialog";

// The actions on Min profil: "Rediger profil" in the page heading, and the bar at
// the bottom of the profile card. None of them is built yet; a click says so in
// the app's own dialog and tells the user where to turn meanwhile.

const outlineButtonClass =
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold shadow-sm transition";
const neutralClass = "border-slate-300 bg-white text-slate-700 hover:bg-slate-50";

function useNotAvailableYet() {
  const { confirm } = useDialogs();
  return (what: string) => {
    void confirm({
      title: "Ikke tilgjengelig ennå",
      message: `${what} kan ikke gjøres i portalen ennå. Ta kontakt med din kontoansvarlige hos Bjugstad, så hjelper de deg.`,
      confirmLabel: "OK",
      closeInCorner: true,
    });
  };
}

/** Same look as "Rediger prosjekt" on the project page. */
export function EditProfileButton() {
  const notAvailableYet = useNotAvailableYet();
  return (
    <button
      type="button"
      onClick={() => notAvailableYet("Endring av profilen")}
      className={`${outlineButtonClass} ${neutralClass} shrink-0 self-start md:self-auto`}
    >
      <IconPencil className="h-4 w-4" />
      Rediger profil
    </button>
  );
}

export default function ProfileActions() {
  const notAvailableYet = useNotAvailableYet();

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-3">
      <button
        type="button"
        onClick={() => notAvailableYet("Innsyn i lagrede data")}
        className={`${outlineButtonClass} ${neutralClass}`}
      >
        Be om innsyn i lagrede data
      </button>

      <button
        type="button"
        onClick={() => notAvailableYet("Sletting av brukeren")}
        className={`${outlineButtonClass} border-red-200 bg-white text-red-700 hover:bg-red-50`}
      >
        Slett bruker
      </button>
    </div>
  );
}
