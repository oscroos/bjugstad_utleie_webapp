import { IconFileText, IconFolder, IconMap2, IconTarget, IconUsers } from "@tabler/icons-react";

// The sub-tabs of a project, in the order they are shown. Kept apart from the
// page itself, so the loading skeleton can show the very same tabs.

export const PROJECT_TABS = [
  { id: "info", label: "Prosjektinfo", icon: IconFolder },
  { id: "map", label: "Anleggskart", icon: IconMap2 },
  { id: "masses", label: "Masse & lasslister", icon: IconTarget },
  { id: "documents", label: "Dokumenter", icon: IconFileText },
  { id: "access", label: "Brukertilganger", icon: IconUsers },
] as const;

export type ProjectTab = (typeof PROJECT_TABS)[number]["id"];

/** How a sub-tab looks, selected or not. Shared with the skeleton so the two cannot drift apart. */
export function projectTabClass(active: boolean) {
  return `flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-semibold transition ${
    active
      ? "border-blue-700 text-blue-700"
      : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900"
  }`;
}
