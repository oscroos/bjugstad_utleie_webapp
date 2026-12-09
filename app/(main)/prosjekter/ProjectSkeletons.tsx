import { SkeletonBar as Bar, SkeletonRows } from "@/components/SkeletonParts";
import { PROJECT_TABS, projectTabClass } from "./project-tabs";

// Loading placeholders for the Prosjekter tab. Each one mirrors what it stands
// in for: the same tabs, boxes and headings, with grey bars where the data will
// be. Same style as components/PageSkeleton.tsx: no spinner, one bar per row.
//
// When the layout of the project page changes, change its skeleton here too.

const cardClass =
  "overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)]";

/** A card's heading row with its real title; `description` adds a bar for the line under it. */
function CardHeading({ title, description = false }: { title: string; description?: boolean }) {
  return (
    <div className="flex min-h-12 flex-col justify-center border-b border-slate-200 px-5 py-2">
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      {description ? <Bar className="mb-0.5 mt-1.5 h-2.5 w-72 max-w-full" /> : null}
    </div>
  );
}

export function ProjectWorkspaceSkeleton() {
  return (
    <main className="space-y-6 p-8" role="status" aria-busy="true" aria-label="Laster prosjekt">
      <header>
        {/* Project name, "number · customer", status pills: each line as tall as the real one */}
        <div className="flex h-[42px] items-center">
          <div className="h-9 w-80 max-w-full rounded-lg bg-slate-200" />
        </div>
        <div className="mt-2 flex h-6 items-center">
          <Bar className="h-4 w-56" />
        </div>
        <div className="mt-3 flex h-[22px] items-center gap-2">
          <Bar className="h-5 w-16 rounded-full" />
          <Bar className="h-5 w-24 rounded-full" />
        </div>
      </header>

      <div className="pointer-events-none flex gap-1 overflow-x-auto border-b border-slate-200" aria-hidden="true">
        {PROJECT_TABS.map((tab, index) => {
          const Icon = tab.icon;
          return (
            <span key={tab.id} className={projectTabClass(index === 0)}>
              <Icon className="h-4 w-4" />
              {tab.label}
            </span>
          );
        })}
      </div>

      <div className="space-y-4">
        {/* Key figures */}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            // Label, figure, detail line and the thin bar under it: 118 px, as the real tile.
            <div key={index} className={`${cardClass} px-4 py-3`} style={{ boxShadow: "inset 3px 0 0 #e2e8f0" }}>
              <Bar className="mt-1.5 h-3 w-28" />
              <div className="mt-3 h-7 w-32 rounded bg-slate-200" />
              <Bar className="mt-2 h-3 w-40 max-w-full" />
              <Bar className="mt-2 h-1.5 w-full rounded-full" />
            </div>
          ))}
        </div>

        <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section className={cardClass}>
            <CardHeading title="Om prosjektet" description />
            {/* The description, the 14 fact rows and the "Sist oppdatert" strip */}
            <div className="space-y-2 border-b border-slate-200 px-5 py-4">
              <Bar className="h-3 w-3/5" />
              <Bar className="h-3 w-2/5" />
            </div>
            <SkeletonRows rows={14} className="h-[37px] px-5" />
            <div className="h-[33px] border-t border-slate-200 bg-slate-50/70" />
          </section>
          <section className={cardClass}>
            <CardHeading title="Kontraktsmål" description />
            <SkeletonRows rows={3} className="h-24 px-5" />
          </section>
        </div>

        <MachinesSectionSkeleton />
      </div>
    </main>
  );
}

/** The machines card, while the rental lookup is running. Also part of the page skeleton above. */
export function MachinesSectionSkeleton() {
  return (
    <section className={cardClass} role="status" aria-busy="true" aria-label="Henter maskiner fra leieavtaler">
      <CardHeading title="Maskiner tilknyttet prosjektet" description />
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
        <Bar className="h-8 w-80 max-w-full rounded-lg" />
        <Bar className="h-8 w-72 max-w-full rounded-lg" />
      </div>
      <div className="h-9 border-b border-slate-200 bg-slate-50" />
      <SkeletonRows rows={4} className="h-11 px-5" />
    </section>
  );
}

/** The pages with the project form: "Nytt prosjekt" and "Prosjektoppsett". */
export function ProjectFormSkeleton({ label = "Laster..." }: { label?: string }) {
  return (
    <main className="space-y-6 p-8" role="status" aria-busy="true" aria-label={label}>
      <header className="space-y-3">
        <Bar className="h-4 w-36" />
        <div className="h-9 w-72 max-w-full rounded-lg bg-slate-200" />
        <Bar className="h-4 w-56" />
      </header>
      {["Prosjektinformasjon", "Kontrakt og byggherre"].map((title) => (
        <section key={title} className={cardClass}>
          <CardHeading title={title} />
          <div className="grid gap-4 p-5 md:grid-cols-2">
            {Array.from({ length: 8 }, (_, index) => (
              <div key={index} className="space-y-2">
                <Bar className="h-3 w-24" />
                <Bar className="h-9 w-full rounded-lg" />
              </div>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
