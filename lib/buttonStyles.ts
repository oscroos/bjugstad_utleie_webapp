export const standardButtonClass =
  "cursor-pointer inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-300";

export const standardButtonCompactClass =
  "cursor-pointer inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-300";

/** The dark button in a small size, next to secondaryButtonSmallClass: the main action on a small card. */
export const standardButtonSmallClass =
  "cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-900 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:border-slate-700 hover:bg-slate-700 disabled:cursor-not-allowed disabled:border-slate-300 disabled:bg-slate-300";

/** White with a grey outline, for the action next to the main one: "Lukk", "Avbryt". */
export const secondaryButtonClass =
  "cursor-pointer inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

/** The grey outline button in a small size, for a card heading or a table row: "Rediger soner", "Vis i kart". */
export const secondaryButtonSmallClass =
  "cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

/** Square, icon-only button in the grey outline style: the pencil on a card. Give it an aria-label and a title. */
export const secondaryIconButtonClass =
  "cursor-pointer inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

/** White with a red outline, for a destructive action that should not shout: "Slett bruker". */
export const destructiveOutlineButtonClass =
  "cursor-pointer inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-700 shadow-sm transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50";

/** The red outline button in a small size, next to secondaryButtonSmallClass: "Avbryt redigering", "Slett". */
export const destructiveOutlineButtonSmallClass =
  "cursor-pointer inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-700 shadow-sm transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50";

export const destructiveButtonClass =
  "cursor-pointer inline-flex items-center justify-center gap-2 rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-red-800 disabled:cursor-not-allowed disabled:bg-red-300";

export const destructiveButtonCompactClass =
  "cursor-pointer inline-flex items-center justify-center gap-2 rounded-lg bg-red-700 px-3 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-red-800 disabled:cursor-not-allowed disabled:bg-red-300";

/** Square, icon-only button for removing something: a red trash can. Give it an aria-label and a title. */
export const destructiveIconButtonClass =
  "cursor-pointer inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 shadow-sm transition hover:border-red-300 hover:bg-red-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-300";

/** As destructiveIconButtonClass, one size down so it fits a table row in the grid. */
export const destructiveIconButtonSmallClass =
  "cursor-pointer inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 shadow-sm transition hover:border-red-300 hover:bg-red-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-300";
