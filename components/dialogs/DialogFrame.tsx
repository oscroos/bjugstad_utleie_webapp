"use client";

import type { ReactNode } from "react";
import { IconChevronLeft, IconLoader2, IconX } from "@tabler/icons-react";
import { GridCount } from "@/components/DataGridParts";

// The shared frame for the detail popups (Kunde, Bruker, Avtale), in the same
// design as the tables: hairline borders, small uppercase labels, and sections
// separated by lines instead of boxes inside boxes.
//
//   <DialogFrame kind="Kunde" title={name} subtitle={`ID ${id}`} onClose={...}>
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
  footer,
  minHeightClass = "",
  children,
}: {
  /** What the popup shows, as a small label above the title: "Kunde", "Bruker", "Avtale". */
  kind: string;
  title: string;
  /** Shown under the title in a fixed-width font, typically the id. */
  subtitle?: string | null;
  /** Something in front of the title, for example an initials circle. */
  lead?: ReactNode;
  /** Pills at the right of the header, next to the close button. */
  status?: ReactNode;
  /** The trail back to the popups this one was opened from. */
  breadcrumbs?: DialogBreadcrumb[];
  onBack?: () => void;
  onClose: () => void;
  /** A bar at the bottom for the popup's actions. */
  footer?: ReactNode;
  /** Keeps the popup from jumping in height between "loading" and "loaded". */
  minHeightClass?: string;
  children: ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 px-4 py-8">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${kind}: ${title}`}
        className={`flex w-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl ring-1 ring-slate-900/10 ${minHeightClass}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            {breadcrumbs?.length ? (
              <div className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
                <button
                  type="button"
                  onClick={onBack ?? onClose}
                  aria-label="Tilbake"
                  className="mr-0.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-slate-200 text-slate-500 transition hover:bg-slate-50 hover:text-slate-700"
                >
                  <IconChevronLeft className="h-3.5 w-3.5" />
                </button>
                {breadcrumbs.map((item, index) => (
                  <span key={`${item.label}-${index}`} className="flex items-center gap-1.5">
                    {item.onClick ? (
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
                    {index < breadcrumbs.length - 1 ? <span aria-hidden="true">/</span> : null}
                  </span>
                ))}
              </div>
            ) : null}
            <div className="flex items-center gap-3">
              {lead}
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{kind}</p>
                <h2 className="truncate text-xl font-semibold leading-7 text-slate-900">{title}</h2>
                {subtitle ? <p className="mt-0.5 font-mono text-xs text-slate-500">{subtitle}</p> : null}
              </div>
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

        <div className="flex-1">{children}</div>

        {footer ? (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-3">
            {footer}
          </div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * One part of a popup, with a heading and an optional count. Put labelled facts
 * straight inside it; wrap a table in <DialogTable> so it gets its top line.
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
    <section className="border-b border-slate-200 last:border-b-0">
      <div className="flex items-center justify-between gap-3 px-5 pb-1 pt-4">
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

/** Spacing and the top line for a grid inside a section. */
export function DialogTable({ children }: { children: ReactNode }) {
  return <div className="mt-2 border-t border-slate-200">{children}</div>;
}

/** A line of text in place of content: loading, nothing found, or an error. */
export function DialogMessage({
  tone = "muted",
  children,
}: {
  tone?: "muted" | "loading" | "error";
  children: ReactNode;
}) {
  return (
    <p
      role={tone === "error" ? "alert" : undefined}
      className={`flex items-center gap-2.5 px-5 pb-4 pt-2 text-[13px] ${tone === "error" ? "text-red-700" : "text-slate-500"}`}
    >
      {tone === "loading" ? <IconLoader2 className="h-4 w-4 animate-spin text-blue-600" /> : null}
      {children}
    </p>
  );
}
