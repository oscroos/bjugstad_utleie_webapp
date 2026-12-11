// The Kart tab's frame: the class names that the page and its loading
// placeholder share, so the two cannot drift apart, and the height of the
// list docked under the map.

/**
 * The page fills the window: the whole height beside the sidebar, and on a
 * phone the height below the top bar (4.25 rem tall, see components/Navbar.tsx).
 * --app-top is the height of the banner at the top of the window while an
 * administrator acts as another user, and 0 otherwise (app/globals.css).
 * The height is also kept in --kart-height, for what is sized from it.
 */
export const KART_ROOT_CLASS =
  "relative isolate h-[var(--kart-height)] w-full overflow-hidden bg-slate-100 [--kart-height:calc(100dvh_-_4.25rem_-_var(--app-top))] md:[--kart-height:calc(100dvh_-_var(--app-top))]";

/**
 * How tall the list under the map is until the user drags it: a third of the
 * page, but neither very short nor more than a handful of rows. As a class,
 * so the list has the height from its first frame, and as a number for what
 * is calculated from it; the two must agree (tests/kart-layout.test.ts).
 */
export const KART_DOCK_BODY_CLASS = "h-[clamp(10rem,calc(var(--kart-height)/3),18.5rem)]";
export function kartDockBodyHeight(pageHeight: number) {
  return Math.min(296, Math.max(160, pageHeight / 3));
}

/** The list docked at the bottom of the page. A container, so its top row can follow its width. */
export const KART_DOCK_CLASS =
  "@container absolute inset-x-0 bottom-0 z-20 flex flex-col border-t border-slate-200 bg-white shadow-[0_-6px_16px_-6px_rgba(15,23,42,0.18)]";

/**
 * The row at the top of the dock. With room: the tabs to the left, filter and
 * search to the right, and last the button that folds the list away. Without:
 * the tabs and the button on one row, filter and search under them.
 */
export const KART_DOCK_STRIP_CLASS =
  "grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 border-b border-slate-200 px-4 @5xl:grid-cols-[auto_minmax(0,1fr)_auto]";
export const KART_DOCK_TABS_CLASS = "col-start-1 row-start-1 flex min-w-0";
export const KART_DOCK_FILTER_CLASS =
  "col-span-2 row-start-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 pb-2 @5xl:col-span-1 @5xl:col-start-2 @5xl:row-start-1 @5xl:justify-end @5xl:py-2";
export const KART_DOCK_FOLD_CLASS = "col-start-2 row-start-1 @5xl:col-start-3";

/** One of the dock's two tabs, in the look of the sub-tabs on a project. */
export function kartDockTabClass(active: boolean) {
  return `-mb-px flex min-h-12 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-semibold transition ${
    active
      ? "border-blue-700 text-blue-700"
      : "border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900"
  }`;
}
