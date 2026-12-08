import type { ReactNode } from "react";
import { ProjectWorkspaceSkeleton } from "@/app/(main)/prosjekter/ProjectSkeletons";
import { PAGE_HEADERS, type PageHeaderRoute } from "@/lib/page-headers";

// Loading placeholders. Each one mirrors the layout of the page it stands in for:
// the same heading, the same boxes in the same places, with grey bars where the
// data will be.
//
// They are shown in three places, and look the same in all of them:
//   - immediately on click, by AppShell, while the next page is being fetched
//   - by each route's loading.tsx, while the server renders the page
//   - inside a page, as the fallback for the part that waits for data
//
// When a page's layout changes, change its skeleton here too.

const cardClass = "rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)]";
const legacyCardClass = "rounded-2xl border border-slate-200 bg-white shadow-sm";

/** The placeholder for a sidebar tab, looked up by the tab's href. */
export function RouteSkeleton({ href }: { href: string }) {
  switch (href) {
    case "/avtaler":
      return (
        <Page route="/avtaler">
          <GridSkeleton />
        </Page>
      );
    case "/brukere":
      return (
        <Page route="/brukere" action={<Bar className="h-10 w-40" />}>
          <GridSkeleton rows={7} />
        </Page>
      );
    case "/kunder":
      return (
        <Page route="/kunder">
          <GridSkeleton />
        </Page>
      );
    case "/aktivitet":
      return (
        <Page route="/aktivitet">
          <GridSkeleton />
        </Page>
      );
    case "/profil":
      return (
        <Page route="/profil" action={<Bar className="h-10 w-40" />}>
          <ProfileSkeleton />
        </Page>
      );
    case "/katalog":
      return (
        <Page route="/katalog">
          <CatalogSkeleton />
        </Page>
      );
    case "/telemetri":
      return (
        <Page route="/telemetri">
          <TelemetrySkeleton />
        </Page>
      );
    case "/maskiner":
      return (
        <Page route="/maskiner">
          <MachinesSkeleton />
        </Page>
      );
    case "/dokumenter":
      return <DocumentsSkeleton />;
    case "/kart":
      return <MapSkeleton />;
    case "/prosjekter":
      return <ProjectWorkspaceSkeleton />;
    case "/":
      return <HomeSkeleton />;
    default:
      return (
        <Frame label="Laster side">
          <header>
            <div className="h-9 w-64 max-w-full rounded-lg bg-slate-200" />
            <Bar className="mt-3 h-4 w-[32rem] max-w-full" />
          </header>
          <GridFrameSkeleton rows={8} />
        </Frame>
      );
  }
}

// ---------------------------------------------------------------------------
// Pages in the new table design: key figures, then a grid
// ---------------------------------------------------------------------------

/**
 * Four key figures and a grid: the body of Avtaler, Brukere, Kunder and
 * Aktivitet. Also used inside those pages while their data is being fetched.
 */
export function GridSkeleton({ rows = 10 }: { rows?: number }) {
  return (
    <div className="space-y-4" role="status" aria-busy="true" aria-label="Laster innhold">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className={`${cardClass} px-4 py-3`} style={{ boxShadow: "inset 3px 0 0 #e2e8f0" }}>
            <Bar className="h-3 w-28" />
            <div className="mt-2 h-7 w-16 rounded bg-slate-200" />
            <Bar className="mt-2 h-3 w-36" />
          </div>
        ))}
      </div>
      <GridFrameSkeleton rows={rows} />
    </div>
  );
}

/** The grid itself: toolbar, column headings, rows and the footer. */
function GridFrameSkeleton({ rows }: { rows: number }) {
  return (
    <div className={`${cardClass} overflow-hidden`}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <Bar className="h-8 w-96 max-w-full rounded-lg" />
        <Bar className="h-8 w-72 max-w-full rounded-lg" />
      </div>
      <div className="h-9 border-b border-slate-200 bg-slate-50" />
      <RowBars rows={rows} className="h-11 px-4" />
      <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/70 px-4 py-2">
        <Bar className="h-3 w-32" />
        <Bar className="h-7 w-56 rounded-md" />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Min profil
// ---------------------------------------------------------------------------

function ProfileSkeleton() {
  return (
    <>
      <section className="space-y-3">
        <SectionHeading />
        <div className={cardClass}>
          <div className="flex items-center gap-4 border-b border-slate-200 px-5 py-4">
            <div className="h-14 w-14 shrink-0 rounded-full bg-slate-200" />
            <div className="space-y-2">
              <div className="h-5 w-48 rounded bg-slate-200" />
              <Bar className="h-4 w-28 rounded-full" />
            </div>
          </div>
          <FactsSkeleton count={4} />
          <div className="flex justify-between border-t border-slate-200 bg-slate-50/70 px-5 py-3">
            <Bar className="h-9 w-52 rounded-lg" />
            <Bar className="h-9 w-28 rounded-lg" />
          </div>
        </div>
      </section>
      <section className="space-y-3">
        <SectionHeading />
        <ProfileCompanySkeleton />
      </section>
    </>
  );
}

/** One company card on Min profil. Also the fallback while the companies are fetched. */
export function ProfileCompanySkeleton() {
  return (
    <div className={`${cardClass} overflow-hidden`} role="status" aria-busy="true" aria-label="Laster selskap">
      <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
        <div className="space-y-2">
          <div className="h-5 w-64 max-w-full rounded bg-slate-200" />
          <Bar className="h-3 w-24" />
        </div>
        <Bar className="h-5 w-28 rounded-full" />
      </div>
      <FactsSkeleton count={5} />
      <div className="border-t border-slate-200">
        <div className="h-9 bg-slate-50" />
        <RowBars rows={3} className="h-11 border-t px-5" bordered="top" />
      </div>
    </div>
  );
}

function FactsSkeleton({ count }: { count: number }) {
  return (
    <div className="grid gap-x-8 gap-y-4 px-5 py-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="space-y-2">
          <Bar className="h-2.5 w-20" />
          <Bar className="h-4 w-40 max-w-full" />
        </div>
      ))}
    </div>
  );
}

function SectionHeading() {
  return (
    <div className="space-y-2">
      <div className="h-5 w-36 rounded bg-slate-200" />
      <Bar className="h-3 w-96 max-w-full" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Katalog and Telemetri (admin forms with a table underneath)
// ---------------------------------------------------------------------------

function CatalogSkeleton() {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[0, 1, 2, 3].map((index) => (
            <Bar key={index} className="h-8 w-40 rounded-full" />
          ))}
        </div>
        <Bar className="h-10 w-28" />
      </div>
      {[0, 1].map((section) => (
        <FormAndTableSkeleton key={section} fields={6} rows={4} />
      ))}
    </>
  );
}

function TelemetrySkeleton() {
  return (
    <>
      <Bar className="h-14 w-full rounded-lg" />
      <FormAndTableSkeleton fields={3} rows={0} radius="rounded-lg" />
      <FormAndTableSkeleton fields={0} rows={5} radius="rounded-lg" />
    </>
  );
}

/** A box with a heading, a row of form fields and a table. */
function FormAndTableSkeleton({ fields, rows, radius = "rounded-2xl" }: { fields: number; rows: number; radius?: string }) {
  return (
    <section className={`${radius} overflow-hidden border border-slate-200 bg-white shadow-sm`}>
      <div className="border-b border-slate-100 px-6 py-4">
        <div className="h-6 w-44 rounded bg-slate-200" />
      </div>
      {fields > 0 ? (
        <div className="grid gap-4 border-b border-slate-100 p-6 sm:grid-cols-2 lg:grid-cols-6">
          {Array.from({ length: fields }, (_, index) => (
            <div key={index} className="space-y-2">
              <Bar className="h-3 w-20" />
              <Bar className="h-10 w-full rounded-lg" />
            </div>
          ))}
        </div>
      ) : null}
      {rows > 0 ? (
        <div>
          <div className="h-10 bg-slate-50" />
          <RowBars rows={rows} className="h-14 px-6" bordered="top" />
        </div>
      ) : null}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Maskiner, Dokumenter, Kart and the start page
// ---------------------------------------------------------------------------

function MachinesSkeleton() {
  return (
    <>
      <Bar className="h-4 w-24" />
      <div className="grid gap-6 xl:grid-cols-[1.12fr_0.88fr]">
        <section className="rounded-[26px] border border-slate-200 bg-white shadow-sm">
          <div className="space-y-2 border-b border-slate-100 px-6 py-5">
            <div className="h-6 w-48 rounded bg-slate-200" />
            <Bar className="h-3 w-72 max-w-full" />
          </div>
          <div className="space-y-3 px-4 py-4">
            {[0, 1, 2, 3, 4, 5].map((index) => (
              <Bar key={index} className="h-11" />
            ))}
          </div>
        </section>
        <section className="rounded-[26px] border border-slate-200 bg-white p-4 shadow-sm">
          <Bar className="h-full min-h-[22rem] rounded-[24px]" />
        </section>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <div key={index} className="space-y-3 rounded-[24px] border border-slate-200 bg-white p-4 shadow-sm">
            <Bar className="h-4 w-32" />
            <Bar className="h-9 w-full" />
          </div>
        ))}
      </div>
    </>
  );
}

function DocumentsSkeleton() {
  const header = PAGE_HEADERS["/dokumenter"];
  return (
    <Frame label="Laster dokumenter">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900">{header.title}</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-600">{header.subtitle}</p>
        </div>
        <div className="space-y-2">
          <Bar className="h-3 w-16" />
          <Bar className="h-10 w-72 max-w-full rounded-lg" />
        </div>
      </header>
      <div className="flex gap-6 border-b border-slate-200 pb-3">
        <Bar className="h-5 w-32" />
        <Bar className="h-5 w-20" />
      </div>
      <section className={legacyCardClass}>
        <div className="grid gap-5 p-6 xl:grid-cols-[20rem_1fr]">
          <div className="space-y-2 rounded-xl border border-slate-200 p-3">
            {[0, 1, 2, 3, 4, 5, 6].map((index) => (
              <Bar key={index} className={`h-8 ${index % 3 === 0 ? "" : "ml-5"}`} />
            ))}
          </div>
          <div className="space-y-3">
            <div className="h-6 w-48 rounded bg-slate-200" />
            <div className="overflow-hidden rounded-xl border border-slate-200">
              <div className="h-10 bg-slate-50" />
              <RowBars rows={4} className="h-12 px-4" bordered="top" />
            </div>
          </div>
        </div>
      </section>
    </Frame>
  );
}

function MapSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Laster kart"
      className="flex h-screen w-full items-center justify-center gap-3 bg-slate-100 text-sm text-slate-500"
    >
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-200 border-t-blue-600" />
      Laster kart...
    </div>
  );
}

function HomeSkeleton() {
  return (
    <Frame label="Laster startsiden">
      <div className="max-w-3xl space-y-4">
        <Bar className="h-4 w-36" />
        <div className="h-10 w-[30rem] max-w-full rounded-lg bg-slate-200" />
        <Bar className="h-4 w-full" />
        <Bar className="h-4 w-2/3" />
      </div>
      <div className="mt-8 grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((index) => (
          <section key={index} className="overflow-hidden rounded-[1.5rem] border border-slate-200 bg-white">
            <div className="border-b border-slate-200 bg-slate-50/80 p-3.5">
              <Bar className="h-36 rounded-xl" />
            </div>
            <div className="space-y-3 p-5">
              <div className="h-6 w-40 rounded bg-slate-200" />
              <Bar className="h-3 w-full" />
              <Bar className="h-3 w-3/4" />
            </div>
          </section>
        ))}
      </div>
    </Frame>
  );
}

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------

/** A page with its real heading and the line under it, as the page itself shows them. */
function Page({ route, action, children }: { route: PageHeaderRoute; action?: ReactNode; children: ReactNode }) {
  const header = PAGE_HEADERS[route];
  return (
    <Frame label={`Laster ${header.title.toLowerCase()}`}>
      <header className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900">{header.title}</h1>
          <p className="mt-2 text-slate-600">{header.subtitle}</p>
        </div>
        {action}
      </header>
      {children}
    </Frame>
  );
}

function Frame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="space-y-6 p-8">
      {children}
    </div>
  );
}

/**
 * Table rows: one wide bar per row is enough to say "a row goes here". The bars
 * vary a little in length, so the list reads as rows and not as one block.
 */
function RowBars({
  rows,
  className,
  bordered = "bottom",
}: {
  rows: number;
  /** Row height and side padding. */
  className: string;
  /** Where the hairline between rows sits. */
  bordered?: "top" | "bottom";
}) {
  const widths = ["w-11/12", "w-4/5", "w-full", "w-3/4", "w-5/6"];
  return (
    <>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className={`flex items-center border-slate-100 ${
            bordered === "top" ? "border-t" : "border-b last:border-b-0"
          } ${className}`}
        >
          <Bar className={`h-3.5 ${widths[index % widths.length]}`} />
        </div>
      ))}
    </>
  );
}

function Bar({ className }: { className: string }) {
  return <div className={`rounded bg-slate-100 ${className}`} />;
}
