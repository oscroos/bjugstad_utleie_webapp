import { SkeletonBar, SkeletonRows } from "@/components/SkeletonParts";
import {
  KART_DOCK_BODY_CLASS,
  KART_DOCK_CLASS,
  KART_DOCK_FILTER_CLASS,
  KART_DOCK_STRIP_CLASS,
  KART_DOCK_TABS_CLASS,
  KART_ROOT_CLASS,
  kartDockTabClass,
} from "./kart-layout";

// The Kart tab's loading placeholder. It mirrors the page: the map area with
// its buttons at the top left, and the list docked at the bottom with its two
// tabs. It is built from the page's own class names (kart-layout.ts).

export default function KartLoadingShell() {
  return (
    <div role="status" aria-busy="true" aria-label="Laster kart" className={KART_ROOT_CLASS}>
      <div className="absolute left-3 right-14 top-3 flex flex-wrap gap-2">
        <SkeletonBar className="h-8 w-28 rounded-lg bg-white shadow-sm" />
        <SkeletonBar className="h-8 w-36 rounded-lg bg-white shadow-sm" />
        <SkeletonBar className="h-8 w-32 rounded-lg bg-white shadow-sm" />
      </div>

      <section className={KART_DOCK_CLASS}>
        <div className={KART_DOCK_STRIP_CLASS}>
          <div className={KART_DOCK_TABS_CLASS}>
            <span className={kartDockTabClass(true)}>Maskiner</span>
            <span className={kartDockTabClass(false)}>Anleggssoner</span>
          </div>
          <KartFilterSkeleton />
        </div>
        <div className={KART_DOCK_BODY_CLASS}>
          <KartRowsSkeleton />
        </div>
      </section>
    </div>
  );
}

/**
 * Stands in for a list's filter and search field while its rows are being
 * fetched. It takes the room they will take, so the list does not move when
 * they arrive.
 */
export function KartFilterSkeleton() {
  return (
    <div aria-hidden="true" className={KART_DOCK_FILTER_CLASS}>
      <SkeletonBar className="h-8 w-72 max-w-full rounded-lg" />
      <SkeletonBar className="h-8 w-full rounded-lg sm:w-72" />
    </div>
  );
}

/** A list while its rows are being fetched: the heading strip and one bar per row. Fills the box it is put in. */
export function KartRowsSkeleton({ label }: { label?: string }) {
  return (
    <div
      role={label ? "status" : undefined}
      aria-busy={label ? "true" : undefined}
      aria-label={label}
      className="h-full overflow-hidden"
    >
      <div className="h-9 border-b border-slate-200 bg-slate-50" />
      <SkeletonRows rows={12} className="h-11 px-4" />
    </div>
  );
}
