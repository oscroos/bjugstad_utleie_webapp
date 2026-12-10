"use client";

import type { ReactNode } from "react";
import { IconSearch, IconX } from "@tabler/icons-react";
import { initialsOf } from "@/lib/formatters";

// The pieces that go around and inside a DataGrid: key figures above it, the
// status filter and search field in its toolbar, and pills, chips and counts in
// its cells. Shared so every tab that uses the new table design looks the same.

const numberFormat = new Intl.NumberFormat("nb-NO");

/** Text link for a cell whose value opens something (an agreement, a customer, a user). */
export const gridLinkClass =
  "max-w-full cursor-pointer truncate text-left font-medium text-slate-900 underline-offset-2 hover:text-blue-700 hover:underline";

/** The colours used for status across the grids. `accent` is the row marker and key-figure edge. */
export const GRID_TONES = {
  emerald: { accent: "#10b981", pill: "bg-emerald-50 text-emerald-700 ring-emerald-600/20", dot: "bg-emerald-500", bar: "bg-emerald-500" },
  amber: { accent: "#f59e0b", pill: "bg-amber-50 text-amber-800 ring-amber-600/25", dot: "bg-amber-500", bar: "bg-amber-500" },
  sky: { accent: "#0ea5e9", pill: "bg-sky-50 text-sky-700 ring-sky-600/20", dot: "bg-sky-500", bar: "bg-sky-500" },
  violet: { accent: "#7c3aed", pill: "bg-violet-50 text-violet-700 ring-violet-600/20", dot: "bg-violet-500", bar: "bg-violet-500" },
  blue: { accent: "#1d4ed8", pill: "bg-blue-50 text-blue-700 ring-blue-600/20", dot: "bg-blue-500", bar: "bg-blue-500" },
  red: { accent: "#ef4444", pill: "bg-red-50 text-red-700 ring-red-600/20", dot: "bg-red-500", bar: "bg-red-500" },
  slate: { accent: "#cbd5e1", pill: "bg-slate-100 text-slate-600 ring-slate-500/15", dot: "bg-slate-400", bar: "bg-slate-300" },
} as const;

export type GridTone = keyof typeof GRID_TONES;

/** The row of key figures above a grid. */
export function GridFigures({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{children}</div>;
}

/**
 * One key figure. With `onClick` it is a button, used as a shortcut to the
 * matching filter; `active` marks the one whose filter is on.
 *
 * `value` is normally a count. A text value ("45 % av perioden") is shown as it
 * is, a little smaller so it fits. `children` go under the detail line, for
 * example a progress bar.
 */
export function GridFigure({
  label,
  value,
  detail,
  tone,
  active = false,
  onClick,
  children,
}: {
  label: string;
  value: number | string;
  detail: string;
  tone: GridTone;
  active?: boolean;
  onClick?: () => void;
  children?: ReactNode;
}) {
  const content = (
    <>
      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</span>
      <span
        className={`mt-1 block font-semibold leading-8 tracking-tight tabular-nums text-slate-900 ${
          typeof value === "number" ? "text-[28px]" : "text-[22px]"
        }`}
      >
        {typeof value === "number" ? numberFormat.format(value) : value}
      </span>
      <span className="mt-0.5 block text-xs text-slate-500">{detail}</span>
      {children ? <span className="mt-2 block">{children}</span> : null}
    </>
  );
  const className = `block w-full rounded-xl border bg-white px-4 py-3 text-left ${active ? "border-slate-900" : "border-slate-200"}`;
  // The coloured edge ties the figure to the status colour used in the grid.
  const style = { boxShadow: `inset 3px 0 0 ${GRID_TONES[tone].accent}, 0 1px 2px rgba(15,23,42,0.05)` };

  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      style={style}
      className={`${className} cursor-pointer transition hover:border-slate-400`}
    >
      {content}
    </button>
  ) : (
    <div style={style} className={className}>
      {content}
    </div>
  );
}

/** The grid's toolbar row: filter to the left, search to the right. */
export function GridToolbar({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-between gap-3">{children}</div>;
}

/**
 * A segmented choice: a filter with a count on each choice, or without counts a
 * plain switch between views. A choice that cannot be made now is `disabled`,
 * with a `title` that says why.
 */
export function GridSegments<V extends string>({
  label,
  options,
  value,
  onChange,
}: {
  /** What the choice is about, for screen readers. */
  label: string;
  options: Array<{ value: V; label: string; count?: number; disabled?: boolean; title?: string }>;
  value: V;
  onChange: (value: V) => void;
}) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex flex-wrap rounded-lg bg-slate-100 p-0.5">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={selected}
            disabled={option.disabled}
            title={option.title}
            onClick={() => onChange(option.value)}
            className={`inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:text-slate-400 ${
              selected ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900 disabled:hover:text-slate-400"
            }`}
          >
            {option.label}
            {option.count !== undefined ? (
              <span
                className={`rounded px-1 text-[11px] tabular-nums ${
                  selected ? "bg-slate-900 text-white" : "bg-slate-200 text-slate-600"
                }`}
              >
                {numberFormat.format(option.count)}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function GridSearch({
  value,
  onChange,
  placeholder,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** For screen readers, for example "Søk i avtaler". */
  label: string;
}) {
  return (
    <div className="relative w-full sm:w-72">
      <IconSearch className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-8 text-[13px] text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Tøm søk"
          className="absolute right-1.5 top-1/2 flex h-5 w-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <IconX className="h-3.5 w-3.5" />
        </button>
      ) : null}
    </div>
  );
}

/** Whether a row matches the search text: every word must occur somewhere in the row's text. */
export function matchesSearch(haystack: string, search: string) {
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return words.every((word) => haystack.includes(word));
}

/** Lower-case text of everything a row can be found by. */
export function searchTextOf(parts: Array<string | number | null | undefined>) {
  return parts
    .filter((part) => part !== null && part !== undefined && part !== "")
    .join(" ")
    .toLowerCase();
}

/** Status pill with a dot. */
export function GridPill({ tone, children }: { tone: GridTone; children: ReactNode }) {
  const style = GRID_TONES[tone];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${style.pill}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {children}
    </span>
  );
}

/** A small dark count, in front of a list of chips or on its own. */
export function GridCount({ value, muted = false }: { value: number; muted?: boolean }) {
  return (
    <span
      className={`inline-flex h-5 min-w-5 items-center justify-center rounded px-1 text-[11px] font-semibold tabular-nums ${
        muted ? "bg-slate-100 text-slate-400" : "bg-slate-900 text-white"
      }`}
    >
      {numberFormat.format(value)}
    </span>
  );
}

/** A neutral chip that opens something, for example a machine or a company. Without `onClick` it is just a label. */
export function GridChip({ label, onClick }: { label: string; onClick?: () => void }) {
  if (!onClick) {
    return (
      <span
        title={label}
        className="max-w-[9rem] truncate rounded border border-slate-200 bg-white px-1.5 py-0.5 text-xs text-slate-700"
      >
        {label}
      </span>
    );
  }
  return (
    <button
      type="button"
      title={label}
      onClick={(event) => {
        // The row itself may be clickable; the chip has its own target.
        event.stopPropagation();
        onClick();
      }}
      className="max-w-[9rem] cursor-pointer truncate rounded border border-slate-200 bg-white px-1.5 py-0.5 text-xs text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800"
    >
      {label}
    </button>
  );
}

/** "+3": the rest of a chip list that did not fit. */
export function GridMore({ count, title, onClick }: { count: number; title: string; onClick?: () => void }) {
  const className = "rounded px-1 py-0.5 text-xs font-semibold text-slate-500";
  return onClick ? (
    <button
      type="button"
      title={title}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={`${className} cursor-pointer hover:bg-slate-100 hover:text-slate-900`}
    >
      +{count}
    </button>
  ) : (
    <span title={title} className={className}>
      +{count}
    </span>
  );
}

/** Greyed-out text for "nothing here": a dash, "Ingen", "Åpen". */
export function GridMuted({ children }: { children: ReactNode }) {
  return <span className="text-slate-400">{children}</span>;
}

/** A value that may be missing: the text, or a muted dash when it is empty. */
export function gridText(value: string | number | null | undefined, className = "") {
  const shown = value === null || value === undefined ? "" : String(value).trim();
  return shown ? <span className={className}>{shown}</span> : <GridMuted>-</GridMuted>;
}

// ---------------------------------------------------------------------------
// Cards with facts (a profile, a company)
// ---------------------------------------------------------------------------

/** The frame used by the grid, for content that is not a table. */
export function GridCard({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section
      className={`overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)] ${className}`}
    >
      {children}
    </section>
  );
}

/**
 * The heading row of a card: what it holds, how many, and a line about it, with
 * the card's buttons at the right (pass them as children).
 */
export function GridCardHeader({
  title,
  count,
  description,
  children,
}: {
  title: string;
  /** Number of rows in the card, shown next to the heading. */
  count?: number;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-slate-200 px-5 py-2">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
          {count !== undefined ? <GridCount value={count} muted={count === 0} /> : null}
        </div>
        {description ? <p className="mt-0.5 text-xs text-slate-500">{description}</p> : null}
      </div>
      {/* max-w-full: on a narrow screen the buttons wrap inside the card instead of running out of it. */}
      {children ? <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">{children}</div> : null}
    </div>
  );
}

/** A set of labelled values, laid out in up to four columns. */
export function GridFacts({ children }: { children: ReactNode }) {
  return <dl className="grid gap-x-8 gap-y-4 px-5 py-4 sm:grid-cols-2 xl:grid-cols-4">{children}</dl>;
}

/**
 * One labelled value: a small uppercase label with the value under it. `wide`
 * gives it the whole row, for long text such as a comment.
 */
export function GridFact({ label, wide = false, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`min-w-0 ${wide ? "sm:col-span-2 xl:col-span-4" : ""}`}>
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-[13px] leading-5 text-slate-900">{children}</dd>
    </div>
  );
}

// ---------------------------------------------------------------------------
// People and activity
// ---------------------------------------------------------------------------

const AVATAR_COLOURS = [
  "bg-blue-100 text-blue-800",
  "bg-emerald-100 text-emerald-800",
  "bg-violet-100 text-violet-800",
  "bg-amber-100 text-amber-800",
  "bg-sky-100 text-sky-800",
  "bg-rose-100 text-rose-800",
  "bg-teal-100 text-teal-800",
];

/** A round "profile picture" with the person's initials. The colour is fixed per person. */
export function GridAvatar({
  name,
  seed,
  size = "sm",
}: {
  name: string | null | undefined;
  seed: string;
  /** "sm" for table rows, "lg" for the top of a profile. */
  size?: "sm" | "lg";
}) {
  let hash = 0;
  for (const character of seed) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold tracking-wide ${
        size === "lg" ? "h-14 w-14 text-lg" : "h-7 w-7 text-[11px]"
      } ${AVATAR_COLOURS[hash % AVATAR_COLOURS.length]}`}
    >
      {initialsOf(name)}
    </span>
  );
}

/**
 * A tiny bar chart, one bar per period, oldest first. `max` is what a full-height
 * bar stands for; pass the same value for every row so rows can be compared.
 */
export function GridBars({
  values,
  max,
  barTitle,
  label,
  dense = false,
}: {
  values: number[];
  /** What a full-height bar stands for. Anything above zero counts, also far below 1. */
  max: number;
  /** Hover text for one bar. */
  barTitle: (value: number, index: number) => string;
  /** What the chart shows, for screen readers. */
  label: string;
  /** Thinner bars, for many periods in a narrow column. */
  dense?: boolean;
}) {
  const top = max > 0 ? max : 1;
  return (
    <span role="img" aria-label={label} className="inline-flex h-5 items-stretch gap-px">
      {values.map((value, index) => (
        // The hover text answers over the whole height, so a low bar is as easy to point at as a tall one.
        <span key={index} title={barTitle(value, index)} className={`flex items-end ${dense ? "w-0.5" : "w-1.5"}`}>
          <span
            className={`w-full rounded-[1px] ${value > 0 ? "bg-blue-500" : "bg-slate-200"}`}
            // Empty periods keep a low stub, so the time axis stays readable; the smallest real bar is clearly taller.
            style={{ height: value > 0 ? `${Math.max(25, Math.round((value / top) * 100))}%` : "2px" }}
          />
        </span>
      ))}
    </span>
  );
}
