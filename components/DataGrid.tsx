"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { IconArrowDown, IconArrowUp, IconChevronLeft, IconChevronRight, IconSelector } from "@tabler/icons-react";

// The app's table ("data grid").
//
// It is dense and quiet: hairline borders, small uppercase headings, tabular
// figures, one sort arrow per column, and colour used only where it carries
// meaning (a status marker at
// the start of the row, status pills, progress bars). Filtering lives in the
// toolbar above the grid, not in the column headings.

export type GridColumn<T> = {
  id: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Makes the column sortable. Null and undefined sort last. */
  sortValue?: (row: T) => string | number | null | undefined;
  align?: "left" | "right";
  /** Extra classes for the cells, for example a width or "whitespace-nowrap". */
  className?: string;
};

type SortState = { columnId: string; direction: "asc" | "desc" } | null;

type DataGridProps<T> = {
  rows: T[];
  columns: GridColumn<T>[];
  getRowId: (row: T, index: number) => string;
  defaultSort?: { columnId: string; direction: "asc" | "desc" };
  emptyMessage?: string;
  /** A CSS colour for the thin marker at the start of the row, for example by status. */
  rowAccent?: (row: T) => string | undefined;
  /** Makes the whole row clickable. Links, chips and buttons inside a cell keep their own click. */
  onRowClick?: (row: T) => void;
  /** Extra classes for a row, for example to highlight the signed-in user's own row. */
  rowClassName?: (row: T) => string | undefined;
  /** Filters, search and counts, shown in a bar above the column headings. */
  toolbar?: ReactNode;
  /** When this value changes (a filter was changed), the grid goes back to page 1. */
  resetPageKey?: unknown;
  pageSizeOptions?: number[];
  /** What the rows are called in the footer: "avtaler", "brukere"... */
  rowNoun?: string;
  /**
   * For a short list inside a card: the grid has no frame of its own, and the
   * footer is left out while everything fits on one page.
   */
  embedded?: boolean;
  /**
   * For a grid in a panel of a fixed height: the grid fills the panel, the
   * column headings stay in place while the rows scroll under them, and the
   * footer sits at the bottom. The grid has no frame of its own.
   */
  fillHeight?: boolean;
  /** Less space between the columns, for a grid with many of them. */
  dense?: boolean;
  /**
   * Brings a row into view: the grid turns to the row's page and scrolls to it.
   * For a row that was picked somewhere else, for example on a map. Pass a new
   * object for every request; `seq` only has to differ from the last one.
   */
  reveal?: { rowId: string; seq: number } | null;
};

const collator = new Intl.Collator("nb-NO", { numeric: true, sensitivity: "base" });
const numberFormat = new Intl.NumberFormat("nb-NO");

export default function DataGrid<T>({
  rows,
  columns,
  getRowId,
  defaultSort,
  emptyMessage = "Ingen rader å vise.",
  rowAccent,
  onRowClick,
  rowClassName,
  toolbar,
  resetPageKey,
  pageSizeOptions = [25, 50, 100],
  rowNoun = "rader",
  embedded = false,
  fillHeight = false,
  dense = false,
  reveal = null,
}: DataGridProps<T>) {
  const [sort, setSort] = useState<SortState>(defaultSort ?? null);
  const [pageSize, setPageSize] = useState(pageSizeOptions[0]);
  const [page, setPage] = useState(1);
  const tableRef = useRef<HTMLTableElement>(null);

  const sortedRows = useMemo(() => {
    const column = sort ? columns.find((entry) => entry.id === sort.columnId) : undefined;
    if (!sort || !column?.sortValue) return rows;
    const direction = sort.direction === "asc" ? 1 : -1;
    const valueOf = column.sortValue;
    return [...rows].sort((a, b) => {
      const left = valueOf(a);
      const right = valueOf(b);
      const leftEmpty = left === null || left === undefined || left === "";
      const rightEmpty = right === null || right === undefined || right === "";
      // Empty values go last whichever way the column is sorted.
      if (leftEmpty || rightEmpty) return leftEmpty === rightEmpty ? 0 : leftEmpty ? 1 : -1;
      if (typeof left === "number" && typeof right === "number") return (left - right) * direction;
      return collator.compare(String(left), String(right)) * direction;
    });
  }, [columns, rows, sort]);

  const pageCount = Math.max(1, Math.ceil(sortedRows.length / pageSize));

  useEffect(() => {
    setPage(1);
  }, [resetPageKey, pageSize, sort]);

  useEffect(() => {
    setPage((current) => Math.min(current, pageCount));
  }, [pageCount]);

  // A reveal request is acted on once, with the rows as they are at that moment.
  // They are read through a ref, so sorting or filtering afterwards does not
  // pull the grid back to the revealed row.
  const revealFromRef = useRef({ sortedRows, getRowId, pageSize });
  revealFromRef.current = { sortedRows, getRowId, pageSize };

  useEffect(() => {
    if (!reveal) return;
    const from = revealFromRef.current;
    const index = from.sortedRows.findIndex((row, rowIndex) => from.getRowId(row, rowIndex) === reveal.rowId);
    if (index >= 0) setPage(Math.floor(index / from.pageSize) + 1);
  }, [reveal]);

  // Scroll to the row once its page is showing.
  useEffect(() => {
    if (!reveal) return;
    for (const row of tableRef.current?.querySelectorAll<HTMLElement>("tr[data-row-id]") ?? []) {
      if (row.dataset.rowId === reveal.rowId) {
        row.scrollIntoView({ block: "nearest" });
        return;
      }
    }
  }, [reveal, page]);

  const first = (page - 1) * pageSize;
  const visibleRows = sortedRows.slice(first, first + pageSize);

  function toggleSort(columnId: string) {
    setSort((current) =>
      current?.columnId === columnId
        ? { columnId, direction: current.direction === "asc" ? "desc" : "asc" }
        : { columnId, direction: "asc" },
    );
  }

  // Inside a card or popup the outer columns line up with its 20 px side padding.
  // In a dense grid they keep the 16 px of the toolbar above them.
  const edgePadding = embedded ? "first:pl-5 last:pr-5" : dense ? "first:pl-4 last:pr-4" : "";
  const cellPadding = dense ? "px-3" : "px-4";
  // A heading that stays in place needs its own background, and draws its
  // hairline as a shadow: a border would scroll away with the table.
  const headingEdge = fillHeight
    ? "sticky top-0 z-[1] bg-slate-50 shadow-[inset_0_-1px_0_#e2e8f0]"
    : "border-b border-slate-200";

  return (
    <div
      className={
        fillHeight
          ? "flex h-full min-h-0 flex-col bg-white"
          : embedded
            ? "overflow-hidden bg-white"
            : "overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)]"
      }
    >
      {toolbar ? (
        <div className={`border-b border-slate-200 py-3 ${embedded ? "px-5" : "px-4"} ${fillHeight ? "shrink-0" : ""}`}>
          {toolbar}
        </div>
      ) : null}

      <div className={fillHeight ? "min-h-0 flex-1 overflow-auto overscroll-contain" : "overflow-x-auto"}>
        <table ref={tableRef} className="min-w-full border-collapse text-[13px] leading-5 text-slate-700">
          <thead>
            <tr className="bg-slate-50">
              {columns.map((column) => {
                const sorted = sort?.columnId === column.id ? sort.direction : null;
                const SortIcon = sorted === "asc" ? IconArrowUp : sorted === "desc" ? IconArrowDown : IconSelector;
                return (
                  <th
                    key={column.id}
                    scope="col"
                    aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
                    className={`h-9 whitespace-nowrap ${cellPadding} text-[11px] font-semibold uppercase tracking-wider text-slate-500 ${headingEdge} ${edgePadding} ${
                      column.align === "right" ? "text-right" : "text-left"
                    }`}
                  >
                    {column.sortValue ? (
                      <button
                        type="button"
                        onClick={() => toggleSort(column.id)}
                        className={`group inline-flex cursor-pointer items-center gap-1 uppercase tracking-wider transition hover:text-slate-900 ${
                          sorted ? "text-slate-900" : ""
                        } ${column.align === "right" ? "flex-row-reverse" : ""}`}
                      >
                        {column.header}
                        <SortIcon
                          className={`h-3.5 w-3.5 ${sorted ? "text-blue-600" : "text-slate-300 group-hover:text-slate-500"}`}
                        />
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row, index) => {
              const accent = rowAccent?.(row);
              const rowId = getRowId(row, first + index);
              return (
                <tr
                  key={rowId}
                  data-row-id={rowId}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  // Also reachable with the keyboard when the row is clickable.
                  tabIndex={onRowClick ? 0 : undefined}
                  onKeyDown={
                    onRowClick
                      ? (event) => {
                          if (event.key === "Enter" && event.target === event.currentTarget) onRowClick(row);
                        }
                      : undefined
                  }
                  // scroll-mt: a revealed row stops below the headings that stay in place.
                  className={`border-b border-slate-100 transition-colors last:border-b-0 hover:bg-slate-50 ${
                    fillHeight ? "scroll-mt-9" : ""
                  } ${onRowClick ? "cursor-pointer focus-visible:bg-blue-50 focus-visible:outline-none" : ""} ${
                    rowClassName?.(row) ?? ""
                  }`}
                >
                  {columns.map((column, columnIndex) => (
                    <td
                      key={column.id}
                      className={`h-11 ${cellPadding} py-1.5 align-middle ${edgePadding} ${column.align === "right" ? "text-right tabular-nums" : ""} ${
                        column.className ?? ""
                      }`}
                      style={columnIndex === 0 && accent ? { boxShadow: `inset 3px 0 0 ${accent}` } : undefined}
                    >
                      {column.cell(row)}
                    </td>
                  ))}
                </tr>
              );
            })}
            {visibleRows.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className={`px-4 text-center text-sm text-slate-500 ${embedded ? "py-6" : "py-14"}`}
                >
                  {emptyMessage}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {embedded && sortedRows.length <= pageSizeOptions[0] ? null : (
      <div className={`flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 py-2 text-xs text-slate-600 ${embedded ? "px-5" : "px-4"} ${fillHeight ? "shrink-0" : ""}`}>
        <span className="tabular-nums">
          {sortedRows.length === 0
            ? `0 ${rowNoun}`
            : `${numberFormat.format(first + 1)}–${numberFormat.format(Math.min(first + pageSize, sortedRows.length))} av ${numberFormat.format(sortedRows.length)} ${rowNoun}`}
        </span>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5">
            <span className="text-slate-500">Rader per side</span>
            <select
              value={pageSize}
              onChange={(event) => setPageSize(Number(event.target.value))}
              className="h-7 rounded-md border border-slate-300 bg-white px-1.5 text-xs text-slate-700 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            >
              {pageSizeOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center gap-1">
            <PageButton label="Forrige side" disabled={page <= 1} onClick={() => setPage((current) => current - 1)}>
              <IconChevronLeft className="h-4 w-4" />
            </PageButton>
            <span className="min-w-[5.5rem] text-center tabular-nums">
              Side {numberFormat.format(page)} av {numberFormat.format(pageCount)}
            </span>
            <PageButton
              label="Neste side"
              disabled={page >= pageCount}
              onClick={() => setPage((current) => current + 1)}
            >
              <IconChevronRight className="h-4 w-4" />
            </PageButton>
          </div>
        </div>
      </div>
      )}
    </div>
  );
}

function PageButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-slate-300 bg-white text-slate-600 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-300"
    >
      {children}
    </button>
  );
}
