"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import DataGrid, { type GridColumn } from "@/components/DataGrid";
import {
  GRID_TONES,
  GridAvatar,
  GridFigure,
  GridFigures,
  GridMuted,
  GridPill,
  GridSearch,
  GridSegments,
  GridToolbar,
  gridLinkClass,
  matchesSearch,
  searchTextOf,
  type GridTone,
} from "@/components/DataGridParts";
import UserAccessDialog from "@/components/dialogs/UserAccessDialog";
import type { ActivityItem, ActivitySummary, ActivityUser } from "@/lib/activity";
import { AUDIT_CATEGORY_LABELS, type AuditCategory, type AuditChange } from "@/lib/audit";
import { formatDate } from "@/lib/formatters";

// The Aktivitet tab (admin) in the new table design: what happened the last
// week as key figures, a filter on the kind of event, a search field, and one
// grid with who, what, where, and the old and new value for edits.

type ActivityTableProps = {
  items: ActivityItem[];
  /** Totals for the key figures, counted over the whole period and not only the rows in the list. */
  summary: ActivitySummary;
};

type Row = {
  item: ActivityItem;
  time: number;
  searchText: string;
};

/** The filter above the grid: everything, or one kind of event. */
type View = "all" | AuditCategory;

const CATEGORY_TONE: Record<AuditCategory, GridTone> = {
  LOGIN: "slate",
  // The colour of the banner an administrator sees while acting as another user.
  IMPERSONATION: "amber",
  PROJECT: "blue",
  ACCESS: "violet",
  ZONES: "amber",
  MASSES: "sky",
  DOCUMENTS: "emerald",
  CALL_OFF: "sky",
  CATALOG: "slate",
  TELEMETRY: "slate",
  OTHER: "slate",
};

// The order of the filter choices. Kinds that do not occur in the list are left out.
const CATEGORY_ORDER: AuditCategory[] = [
  "LOGIN",
  "IMPERSONATION",
  "PROJECT",
  "ACCESS",
  "ZONES",
  "MASSES",
  "DOCUMENTS",
  "CALL_OFF",
  "CATALOG",
  "TELEMETRY",
  "OTHER",
];

const VISIBLE_CHANGES = 3;

export default function ActivityTable({ items, summary }: ActivityTableProps) {
  const [selectedUser, setSelectedUser] = useState<ActivityUser | null>(null);
  const [view, setView] = useState<View>("all");
  const [search, setSearch] = useState("");
  // Rows whose full list of changes is shown. Shared by the old and new value columns.
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());

  function toggleExpanded(id: string) {
    setExpandedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const rows = useMemo<Row[]>(
    () =>
      items.map((item) => ({
        item,
        time: new Date(item.at).getTime(),
        searchText: searchTextOf([
          userLabel(item),
          item.actingAs ? actingAsLabel(item.actingAs) : null,
          item.customer?.name,
          item.project?.label,
          item.categoryLabel,
          item.description,
          ...item.changes.flatMap((change) => [change.label, change.from, change.to]),
        ]),
      })),
    [items],
  );

  const counts = useMemo(() => {
    const result = new Map<View, number>([["all", rows.length]]);
    for (const row of rows) result.set(row.item.category, (result.get(row.item.category) ?? 0) + 1);
    return result;
  }, [rows]);
  const period = `Siste ${summary.days} dager`;

  const segments = useMemo(
    () => [
      { value: "all" as View, label: "Alle", count: rows.length },
      ...CATEGORY_ORDER.filter((category) => counts.has(category)).map((category) => ({
        value: category as View,
        label: AUDIT_CATEGORY_LABELS[category],
        count: counts.get(category) ?? 0,
      })),
    ],
    [counts, rows.length],
  );

  const visibleRows = useMemo(
    () =>
      rows.filter(
        (row) => (view === "all" || row.item.category === view) && matchesSearch(row.searchText, search),
      ),
    [rows, search, view],
  );

  const columns: GridColumn<Row>[] = [
    {
      id: "at",
      header: "Tidspunkt",
      sortValue: (row) => row.time,
      className: "whitespace-nowrap tabular-nums",
      cell: ({ item }) => (
        <>
          <span className="text-slate-900">{formatDate(item.at, { showTime: false }) ?? "-"}</span>{" "}
          <span className="text-slate-500">{formatTime(item.at)}</span>
        </>
      ),
    },
    {
      id: "user",
      header: "Bruker",
      sortValue: ({ item }) => userLabel(item),
      className: "max-w-[15rem]",
      cell: ({ item }) => {
        // An administrator who was acting as another user: the administrator did it, on that user's behalf.
        const actingAs = item.actingAs ? (
          <span className="block truncate text-xs text-amber-800" title={`Opptrådte som ${actingAsLabel(item.actingAs)}`}>
            som {actingAsLabel(item.actingAs)}
          </span>
        ) : null;

        return item.user ? (
          <span className="flex items-center gap-2.5">
            <GridAvatar name={item.user.name} seed={item.user.id} />
            <span className="min-w-0">
              <button type="button" onClick={() => setSelectedUser(item.user)} className={`${gridLinkClass} block`}>
                {userLabel(item)}
              </button>
              {actingAs}
            </span>
          </span>
        ) : (
          // "System" for events without a person behind them, "Slettet bruker" when the person is gone.
          <>
            <GridMuted>{userLabel(item)}</GridMuted>
            {actingAs}
          </>
        );
      },
    },
    {
      id: "category",
      header: "Type",
      sortValue: ({ item }) => item.categoryLabel,
      cell: ({ item }) => <GridPill tone={CATEGORY_TONE[item.category]}>{item.categoryLabel}</GridPill>,
    },
    {
      id: "description",
      header: "Hendelse",
      sortValue: ({ item }) => item.description,
      className: "min-w-[12rem] text-slate-900",
      cell: ({ item }) => item.description,
    },
    {
      id: "project",
      header: "Prosjekt",
      sortValue: ({ item }) => item.project?.label ?? null,
      className: "max-w-[14rem]",
      cell: ({ item }) =>
        !item.project ? (
          <GridMuted>-</GridMuted>
        ) : item.project.exists ? (
          <Link href={`/prosjekter/${item.project.id}`} title={item.project.label} className={`${gridLinkClass} block`}>
            {item.project.label}
          </Link>
        ) : (
          <span className="block truncate text-slate-500" title={`${item.project.label} (slettet)`}>
            {item.project.label} <span className="text-xs">(slettet)</span>
          </span>
        ),
    },
    {
      id: "customer",
      header: "Selskap",
      sortValue: ({ item }) => (item.customer ? customerLabel(item) : null),
      className: "max-w-[14rem]",
      cell: ({ item }) =>
        item.customer ? (
          <span className="block truncate" title={customerLabel(item)}>
            {customerLabel(item)}
          </span>
        ) : (
          <GridMuted>-</GridMuted>
        ),
    },
    {
      id: "oldValue",
      header: "Gammel verdi",
      className: "min-w-[11rem]",
      cell: ({ item }) => (
        <ChangeValues
          changes={item.changes}
          side="from"
          expanded={expandedIds.has(item.id)}
          onToggle={() => toggleExpanded(item.id)}
        />
      ),
    },
    {
      id: "newValue",
      header: "Ny verdi",
      className: "min-w-[11rem]",
      cell: ({ item }) => <ChangeValues changes={item.changes} side="to" expanded={expandedIds.has(item.id)} />,
    },
  ];

  return (
    <div className="space-y-4">
      <GridFigures>
        <GridFigure
          label="Hendelser"
          value={summary.logins + summary.edits}
          detail={`${period}. ${rows.length} nyeste vises i listen.`}
          tone="blue"
          active={view === "all"}
          onClick={() => setView("all")}
        />
        <GridFigure
          label="Innlogginger"
          value={summary.logins}
          detail={period}
          tone="slate"
          active={view === "LOGIN"}
          onClick={counts.has("LOGIN") ? () => setView("LOGIN") : undefined}
        />
        <GridFigure label="Endringer" value={summary.edits} detail={`${period}, alt utenom innlogging`} tone="emerald" />
        <GridFigure label="Aktive brukere" value={summary.activeUsers} detail={period} tone="violet" />
      </GridFigures>

      <DataGrid
        rows={visibleRows}
        columns={columns}
        getRowId={(row) => row.item.id}
        defaultSort={{ columnId: "at", direction: "desc" }}
        rowAccent={(row) => GRID_TONES[CATEGORY_TONE[row.item.category]].accent}
        resetPageKey={`${view}|${search}`}
        rowNoun="hendelser"
        emptyMessage={search.trim() ? "Ingen hendelser passer med søket." : "Ingen aktivitet funnet."}
        toolbar={
          <GridToolbar>
            <GridSegments label="Filtrer på type hendelse" value={view} onChange={setView} options={segments} />
            <GridSearch
              value={search}
              onChange={setSearch}
              placeholder="Søk på bruker, prosjekt, hendelse, verdi..."
              label="Søk i aktivitet"
            />
          </GridToolbar>
        }
      />

      <UserAccessDialog
        userId={selectedUser?.id ?? null}
        initialUser={selectedUser ?? undefined}
        onClose={() => setSelectedUser(null)}
      />
    </div>
  );
}

// One column of the old/new value pair. Every change takes the same fixed height
// in both columns (a label line and a one-line value), so the old value and the
// new value of a change always sit on the same line. Long values are cut off and
// shown in full on hover.
function ChangeValues({
  changes,
  side,
  expanded,
  onToggle,
}: {
  changes: AuditChange[];
  side: "from" | "to";
  expanded: boolean;
  /** Only the old value column gets the "show more" button. */
  onToggle?: () => void;
}) {
  if (changes.length === 0) return <GridMuted>-</GridMuted>;

  const visible = expanded ? changes : changes.slice(0, VISIBLE_CHANGES);
  const hidden = changes.length - visible.length;

  return (
    <div className="space-y-1 py-1 text-xs">
      {visible.map((change, index) => {
        const value = change[side];
        return (
          <div key={`${change.label}-${index}`} className="h-9">
            <div className="h-4 max-w-[15rem] truncate text-[11px] font-medium text-slate-500" title={change.label}>
              {change.label}
            </div>
            <div className="flex h-5 items-center">
              {value === null ? (
                <span className="italic text-slate-400">tom</span>
              ) : (
                <span
                  title={value}
                  className={`max-w-[15rem] truncate rounded px-1.5 font-medium ${
                    side === "from" ? "bg-slate-100 text-slate-700" : "bg-emerald-50 text-emerald-800"
                  }`}
                >
                  {value}
                </span>
              )}
            </div>
          </div>
        );
      })}
      {onToggle && changes.length > VISIBLE_CHANGES ? (
        <button
          type="button"
          onClick={onToggle}
          className="cursor-pointer text-xs font-semibold text-blue-700 hover:text-blue-900"
        >
          {expanded ? "Vis færre" : `Vis ${hidden} til`}
        </button>
      ) : null}
    </div>
  );
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function userLabel(item: ActivityItem) {
  if (item.user) return item.user.name?.trim() || "Ukjent navn";
  return item.userDeleted ? "Slettet bruker" : "System";
}

function actingAsLabel(actingAs: NonNullable<ActivityItem["actingAs"]>) {
  return actingAs.name?.trim() || "ukjent bruker";
}

function customerLabel(item: ActivityItem) {
  if (!item.customer) return "-";
  return item.customer.name?.trim() || `Kunde ${item.customer.id}`;
}
