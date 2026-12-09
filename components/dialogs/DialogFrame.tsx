"use client";

import type { ComponentType, ReactNode } from "react";
import { IconChevronLeft, IconX } from "@tabler/icons-react";
import { GridCount } from "@/components/DataGridParts";
import { secondaryButtonClass } from "@/lib/buttonStyles";

// The shared frame for the detail popups (Kunde, Bruker, Avtale, Maskin), in the
// same design as the tables. All four get the same three parts:
//
//   header   an icon or picture, what it is, its name and id, a status pill, close
//   body     grey, with each section as its own white card so they read as separate
//   footer   actions on the popup; "Lukk" is always there, at the right
//
// The header and footer stay in place while the body scrolls.
//
//   <DialogFrame kind="Kunde" title={name} subtitle={`ID ${id}`} lead={<DialogIcon icon={IconBuilding} />} onClose={...}>
//     <DialogSection title="Generelt">...</DialogSection>
//     <DialogSection title="Brukertilganger" count={3}>...</DialogSection>
//   </DialogFrame>

export type DialogBreadcrumb = { label: string; onClick?: () => void };

export function DialogFrame({
  kind,
  title,
  subtitle,
  lead,
  status,
  breadcrumbs,
  onBack,
  onClose,
  closeLabel = "Lukk",
  footerStart,
  footerNote,
  actions,
  children,
}: {
  /** What the popup shows, as a small label above the title: "Kunde", "Bruker", "Avtale", "Maskin". */
  kind: string;
  /** Leave out (null) while the name is still being fetched; a grey bar stands in for it. */
  title: string | null;
  /** Shown under the title in a fixed-width font, typically the id. */
  subtitle?: string | null;
  /** In front of the title: <DialogIcon>, <DialogLogo> or an initials circle. */
  lead: ReactNode;
  /** Pills at the right of the header, next to the close button. */
  status?: ReactNode;
  /** The trail back to the popups this one was opened from. Shown when there is somewhere to go back to. */
  breadcrumbs?: DialogBreadcrumb[];
  onBack?: () => void;
  onClose: () => void;
  /** Text on the footer's close button. Use "Avbryt" while there are unsaved changes. */
  closeLabel?: string;
  /** Left side of the footer, for an action that stands apart, such as deleting. */
  footerStart?: ReactNode;
  /** A short message in the footer, in front of the buttons: a hint or an error. */
  footerNote?: ReactNode;
  /** Buttons at the right of the footer, after "Lukk". */
  actions?: ReactNode;
  children: ReactNode;
}) {
  const trail = breadcrumbs && breadcrumbs.length > 1 ? breadcrumbs : null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 px-4 py-8">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title ? `${kind}: ${title}` : kind}
        className="flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-slate-900/10"
      >
        <div className="shrink-0 border-b border-slate-200 px-5 py-4">
          {trail ? (
            <div className="mb-3 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
              <button
                type="button"
                onClick={onBack ?? onClose}
                aria-label="Tilbake"
                className="mr-0.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-slate-200 text-slate-500 transition hover:bg-slate-50 hover:text-slate-700"
              >
                <IconChevronLeft className="h-3.5 w-3.5" />
              </button>
              {trail.map((item, index) => {
                const isCurrent = index === trail.length - 1;
                return (
                  <span key={`${item.label}-${index}`} className="flex items-center gap-1.5">
                    {item.onClick && !isCurrent ? (
                      <button
                        type="button"
                        onClick={item.onClick}
                        className="cursor-pointer transition hover:text-slate-700 hover:underline"
                      >
                        {item.label}
                      </button>
                    ) : (
                      <span className="text-slate-600">{item.label}</span>
                    )}
                    {isCurrent ? null : <span aria-hidden="true">/</span>}
                  </span>
                );
              })}
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3.5">
              {lead}
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{kind}</p>
                {title ? (
                  <h2 className="truncate text-xl font-semibold leading-7 text-slate-900">{title}</h2>
                ) : (
                  <div className="my-1 h-5 w-56 max-w-full rounded bg-slate-200" />
                )}
                {subtitle ? <p className="mt-0.5 truncate font-mono text-xs text-slate-500">{subtitle}</p> : null}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              {status}
              <button
                type="button"
                onClick={onClose}
                aria-label="Lukk"
                className="cursor-pointer rounded-full p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
              >
                <IconX className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-slate-100 p-4">{children}</div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-5 py-3">
          <div className="flex items-center gap-3">{footerStart}</div>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
            {footerNote}
            <button type="button" onClick={onClose} className={secondaryButtonClass}>
              {closeLabel}
            </button>
            {actions}
          </div>
        </div>
      </div>
    </div>
  );
}

const leadTileClass = "flex h-14 w-14 shrink-0 items-center justify-center rounded-lg";

/** The square in front of the title for things that are not people: a company, an agreement, a machine. */
export function DialogIcon({ icon: Icon }: { icon: ComponentType<{ className?: string }> }) {
  return (
    <span aria-hidden="true" className={`${leadTileClass} bg-slate-100 text-slate-600 ring-1 ring-inset ring-slate-200`}>
      <Icon className="h-7 w-7" />
    </span>
  );
}

/** As <DialogIcon>, with a picture (a manufacturer's logo) in the square. */
export function DialogLogo({ src, alt }: { src: string; alt: string }) {
  return (
    <span className={`${leadTileClass} overflow-hidden bg-white p-1.5 ring-1 ring-inset ring-slate-200`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="max-h-full max-w-full object-contain" />
    </span>
  );
}

/** A short footer message. `error` is read out by screen readers. */
export function DialogFooterNote({ tone = "muted", children }: { tone?: "muted" | "error"; children: ReactNode }) {
  return (
    <span role={tone === "error" ? "alert" : undefined} className={`text-sm ${tone === "error" ? "text-red-700" : "text-slate-500"}`}>
      {children}
    </span>
  );
}

/**
 * One part of a popup, as its own card with a heading and an optional count.
 * Put labelled facts, a grid or a <DialogMessage> straight inside it.
 */
export function DialogSection({
  title,
  count,
  aside,
  children,
}: {
  title: string;
  /** Number of rows in the section, shown next to the heading. */
  count?: number;
  /** Something at the right of the heading, for example a note. */
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)]">
      <div className="flex min-h-11 items-center justify-between gap-3 border-b border-slate-200 px-5 py-2">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          {count !== undefined ? <GridCount value={count} muted={count === 0} /> : null}
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** A line of text inside a section in place of its content: nothing found, or an error. */
export function DialogMessage({ tone = "muted", children }: { tone?: "muted" | "error"; children: ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : undefined}
      className={`px-5 py-4 text-[13px] ${tone === "error" ? "text-red-700" : "text-slate-500"}`}
    >
      {children}
    </p>
  );
}

/** A message in place of all the sections: the popup could not be loaded, or there is nothing to show. */
export function DialogNotice({ tone = "muted", children }: { tone?: "muted" | "error"; children: ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : undefined}
      className={`rounded-lg border px-5 py-4 text-sm ${
        tone === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-slate-200 bg-white text-slate-600"
      }`}
    >
      {children}
    </p>
  );
}

// ---------------------------------------------------------------------------
// Loading placeholders
// ---------------------------------------------------------------------------
//
// A popup that is loading shows its real sections with grey bars in place of the
// data, in the same style as the page skeletons in components/PageSkeleton.tsx.

/** Wraps the placeholder sections of a popup that is loading. */
export function DialogSkeleton({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="space-y-3">
      {children}
    </div>
  );
}

/** Stands in for <GridFacts>: `count` labels with a value under each. */
export function DialogFactsSkeleton({ count }: { count: number }) {
  const widths = ["w-32", "w-24", "w-40", "w-28", "w-36"];
  return (
    <div className="grid gap-x-8 gap-y-4 px-5 py-4 sm:grid-cols-2 xl:grid-cols-4">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex h-[38px] flex-col justify-between py-[3px]">
          <Bone className="h-2.5 w-20" />
          <Bone className={`h-3.5 max-w-full ${widths[index % widths.length]}`} />
        </div>
      ))}
    </div>
  );
}

/**
 * Stands in for a grid or a list: a header strip and one wide bar per row.
 * `rowClassName` is the row height, to match what is being loaded.
 */
export function DialogRowsSkeleton({
  rows,
  header = true,
  rowClassName = "h-11",
}: {
  rows: number;
  /** The grey column-heading strip; leave it out for a list without headings. */
  header?: boolean;
  rowClassName?: string;
}) {
  const widths = ["w-11/12", "w-4/5", "w-full", "w-3/4", "w-5/6"];
  return (
    <div aria-hidden="true">
      {header ? <div className="h-9 border-b border-slate-200 bg-slate-50" /> : null}
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={`flex items-center border-b border-slate-100 px-5 last:border-b-0 ${rowClassName}`}>
          <Bone className={`h-3.5 ${widths[index % widths.length]}`} />
        </div>
      ))}
    </div>
  );
}

/** Stands in for something that fills the section, such as a map. Give it the height. */
export function DialogBlockSkeleton({ className }: { className: string }) {
  return <div aria-hidden="true" className={`bg-slate-100 ${className}`} />;
}

function Bone({ className }: { className: string }) {
  return <div className={`rounded bg-slate-100 ${className}`} />;
}
