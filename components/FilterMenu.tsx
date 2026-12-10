"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { IconCheck, IconChevronDown, IconSearch } from "@tabler/icons-react";

// A filter as a button with a menu under it: "Prosjekt  Alle prosjekter ▾".
// Used above a page's key figures and grid, for what the whole page is
// narrowed down to. FilterMenu picks one of the choices, FilterMenuMulti any
// number of them. A long list of choices gets a search field.

export type FilterOption = {
  value: string;
  label: string;
  /** How many rows the choice gives. */
  count?: number;
  /** A word after the label, to tell two choices with the same label apart. */
  hint?: string;
};

const numberFormat = new Intl.NumberFormat("nb-NO");

/** A list with more choices than this gets a search field. */
const SEARCH_FROM = 8;

const itemClass =
  "flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-slate-700 hover:bg-slate-100 focus-visible:bg-slate-100 focus-visible:outline-none";

/**
 * The row of filters above a page's key figures and grid. `aside` is kept at
 * the right end of the row, for a switch between the page's views: it stays
 * where it is while the filters wrap. On a narrow screen it goes above them.
 */
export function FilterRow({ aside, children }: { aside?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
      {aside ? <div className="lg:order-last lg:shrink-0">{aside}</div> : null}
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

/** "Nullstill", after the filters of a row when any of them narrows something down. */
export function FilterReset({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="cursor-pointer rounded px-1.5 py-1 text-xs font-semibold text-blue-700 hover:underline"
    >
      Nullstill
    </button>
  );
}

/** One choice out of a list, or all of them. */
export function FilterMenu({
  label,
  allLabel,
  options,
  value,
  onChange,
  align = "left",
}: {
  /** What is filtered on, shown in front of the choice: "Prosjekt". */
  label: string;
  /** The choice that narrows nothing down: "Alle prosjekter". */
  allLabel: string;
  options: FilterOption[];
  /** The value of the chosen option, or null for all. */
  value: string | null;
  onChange: (value: string | null) => void;
  /** Which edge of the button the menu lines up with. */
  align?: "left" | "right";
}) {
  const chosen = value === null ? null : (options.find((option) => option.value === value) ?? null);

  return (
    <MenuShell label={label} summary={chosen?.label ?? allLabel} active={value !== null} align={align}>
      {(close) => (
        <SearchedList
          label={label}
          options={options}
          onEnter={(first) => {
            onChange(first.value);
            close();
          }}
        >
          {(shown, searching) => (
            <>
              {searching ? null : (
                <OptionButton
                  label={allLabel}
                  selected={value === null}
                  focusFirst={value === null}
                  onClick={() => {
                    onChange(null);
                    close();
                  }}
                />
              )}
              {shown.map((option) => (
                <OptionButton
                  key={option.value}
                  label={option.label}
                  hint={option.hint}
                  count={option.count}
                  selected={option.value === value}
                  focusFirst={option.value === value}
                  onClick={() => {
                    onChange(option.value);
                    close();
                  }}
                />
              ))}
            </>
          )}
        </SearchedList>
      )}
    </MenuShell>
  );
}

/** Any number of choices out of a list. */
export function FilterMenuMulti({
  label,
  options,
  values,
  onChange,
  align = "left",
}: {
  /** What is chosen among, shown in front of the count: "Maskiner". */
  label: string;
  options: FilterOption[];
  /** The values of the chosen options. */
  values: string[];
  onChange: (values: string[]) => void;
  align?: "left" | "right";
}) {
  const chosen = new Set(values);
  const all = options.length > 0 && options.every((option) => chosen.has(option.value));
  const summary = all
    ? `Alle (${numberFormat.format(options.length)})`
    : `${numberFormat.format(options.filter((option) => chosen.has(option.value)).length)} av ${numberFormat.format(options.length)}`;

  const toggle = (value: string) => {
    // The order of the options is kept, whatever order they were ticked in.
    onChange(options.filter((option) => (option.value === value ? !chosen.has(value) : chosen.has(option.value))).map((option) => option.value));
  };

  return (
    <MenuShell label={label} summary={summary} active={!all} align={align}>
      {() => (
        <SearchedList
          label={label}
          options={options}
          header={
            <div className="flex items-center gap-3 px-2 pb-1.5 pt-0.5 text-xs font-semibold">
              <button
                type="button"
                data-menu-item
                disabled={all}
                onClick={() => onChange(options.map((option) => option.value))}
                className="cursor-pointer text-blue-700 hover:underline disabled:cursor-default disabled:text-slate-400 disabled:no-underline"
              >
                Velg alle
              </button>
              <button
                type="button"
                data-menu-item
                disabled={values.length === 0}
                onClick={() => onChange([])}
                className="cursor-pointer text-blue-700 hover:underline disabled:cursor-default disabled:text-slate-400 disabled:no-underline"
              >
                Fjern alle
              </button>
            </div>
          }
        >
          {(shown) =>
            shown.map((option) => (
              <label key={option.value} className={itemClass}>
                <input
                  type="checkbox"
                  data-menu-item
                  checked={chosen.has(option.value)}
                  onChange={() => toggle(option.value)}
                  className="h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 accent-slate-900"
                />
                <OptionText label={option.label} hint={option.hint} count={option.count} />
              </label>
            ))
          }
        </SearchedList>
      )}
    </MenuShell>
  );
}

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------

/** The button and the menu that opens under it. */
function MenuShell({
  label,
  summary,
  active,
  align,
  children,
}: {
  label: string;
  /** What the button says is chosen. */
  summary: string;
  /** Whether the filter narrows anything down. The button is then outlined in dark. */
  active: boolean;
  align: "left" | "right";
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // A click anywhere else closes the menu. Escape does too, and hands the keyboard back to the button.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  // The menu opens with the keyboard in it: in the search field, or on what is chosen.
  useEffect(() => {
    if (!open) return;
    const menu = menuRef.current;
    const target =
      menu?.querySelector<HTMLElement>("[data-menu-search]") ??
      menu?.querySelector<HTMLElement>("[data-menu-first]") ??
      menu?.querySelector<HTMLElement>("[data-menu-item]:not(:disabled)");
    target?.focus();
  }, [open]);

  /** The arrow keys move between the choices. */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const fromSearch = (event.target as HTMLElement).hasAttribute("data-menu-search");
    const step =
      event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : !fromSearch && event.key === "Home" ? "first" : !fromSearch && event.key === "End" ? "last" : null;
    if (step === null) return;
    const items = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-menu-item]:not(:disabled)")];
    if (items.length === 0) return;
    const at = items.indexOf(document.activeElement as HTMLElement);
    const next = step === "first" ? 0 : step === "last" ? items.length - 1 : Math.min(items.length - 1, Math.max(0, at + step));
    items[next].focus();
    event.preventDefault();
  };

  return (
    <div ref={rootRef} className="relative max-w-full">
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`inline-flex h-8 max-w-full cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border bg-white px-2.5 text-xs font-semibold shadow-sm transition hover:bg-slate-50 ${
          active ? "border-slate-900" : "border-slate-300"
        }`}
      >
        <span className="text-slate-500">{label}</span>
        <span className="max-w-[14rem] truncate text-slate-900">{summary}</span>
        <IconChevronDown className={`h-3.5 w-3.5 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open ? (
        <div
          ref={menuRef}
          onKeyDown={onKeyDown}
          // As wide as its longest choice, within limits: a project is listed with its customer's name after it.
          className={`absolute top-full z-30 mt-1.5 w-max min-w-[14rem] max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg sm:max-w-[26rem] ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {children(() => {
            setOpen(false);
            buttonRef.current?.focus();
          })}
        </div>
      ) : null}
    </div>
  );
}

/** The choices, under a search field when there are many of them. */
function SearchedList({
  label,
  options,
  header,
  onEnter,
  children,
}: {
  label: string;
  options: FilterOption[];
  /** Stays above the choices while they scroll. */
  header?: ReactNode;
  /** Enter in the search field takes the first choice that is shown. */
  onEnter?: (first: FilterOption) => void;
  /** Draws the choices that are left after the search. `searching` is true while the field has text in it. */
  children: (shown: FilterOption[], searching: boolean) => ReactNode;
}) {
  const [search, setSearch] = useState("");
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown =
    words.length === 0
      ? options
      : options.filter((option) => {
          const text = `${option.label} ${option.hint ?? ""}`.toLowerCase();
          return words.every((word) => text.includes(word));
        });

  return (
    <>
      {options.length > SEARCH_FROM ? (
        <div className="relative mb-1.5">
          <IconSearch className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            data-menu-search
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || !onEnter || shown.length === 0) return;
              event.preventDefault();
              onEnter(shown[0]);
            }}
            placeholder="Søk..."
            aria-label={`Søk i ${label.toLowerCase()}`}
            className="h-8 w-full rounded-lg border border-slate-300 bg-white pl-8 pr-2 text-[13px] text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 [&::-webkit-search-cancel-button]:hidden"
          />
        </div>
      ) : null}
      {header}
      <div role="group" aria-label={label} className="max-h-72 overflow-y-auto overscroll-contain">
        {children(shown, words.length > 0)}
        {shown.length === 0 ? <p className="px-2 py-3 text-center text-xs text-slate-500">Ingen treff</p> : null}
      </div>
    </>
  );
}

function OptionButton({
  label,
  hint,
  count,
  selected,
  focusFirst,
  onClick,
}: {
  label: string;
  hint?: string;
  count?: number;
  selected: boolean;
  /** The choice the keyboard lands on when the menu opens. */
  focusFirst: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      data-menu-item
      data-menu-first={focusFirst ? "" : undefined}
      aria-pressed={selected}
      onClick={onClick}
      className={`${itemClass} ${selected ? "font-semibold text-slate-900" : ""}`}
    >
      <IconCheck className={`h-4 w-4 shrink-0 ${selected ? "text-slate-900" : "invisible"}`} />
      <OptionText label={label} hint={hint} count={count} />
    </button>
  );
}

function OptionText({ label, hint, count }: { label: string; hint?: string; count?: number }) {
  return (
    <>
      <span className="min-w-0 flex-1 truncate" title={hint ? `${label} (${hint})` : label}>
        {label}
        {hint ? <span className="ml-1.5 font-normal text-slate-400">{hint}</span> : null}
      </span>
      {count !== undefined ? (
        <span className="shrink-0 text-xs font-normal tabular-nums text-slate-400">{numberFormat.format(count)}</span>
      ) : null}
    </>
  );
}
