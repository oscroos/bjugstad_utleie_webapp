"use client";

import { useMemo, useState } from "react";
import DataGrid, { type GridColumn } from "@/components/DataGrid";
import {
  GRID_TONES,
  GridChip,
  GridCount,
  GridFigure,
  GridFigures,
  GridMore,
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
import DialogFlowHost, { type DialogAgreementInput } from "@/components/dialogs/DialogFlowHost";
import {
  ENDING_SOON_DAYS,
  formatDayCount,
  getAgreementTiming,
  type AgreementStatus,
  type AgreementTiming,
} from "@/lib/agreement-status";
import { formatDate } from "@/lib/formatters";

// The Avtaler tab in the new table design: key figures on top, then one grid for
// all agreements with a status filter and a search field, instead of two stacked
// tables for active and historical agreements.

export type AgreementRow = DialogAgreementInput;

type Row = {
  agreement: AgreementRow;
  key: string;
  timing: AgreementTiming;
  startTime: number | null;
  endTime: number | null;
  /** Days the agreement has run: from its start until today, or until its end if it has ended. */
  durationDays: number | null;
  machineCount: number;
  /** Everything the search field looks in, lower case. */
  searchText: string;
};

/** The status filter above the grid. "current" is everything that runs today. */
type View = "current" | "ending" | "upcoming" | "ended" | "all";

const STATUS: Record<AgreementStatus, { label: string; tone: GridTone }> = {
  ACTIVE: { label: "Aktiv", tone: "emerald" },
  ENDING: { label: "Utløper snart", tone: "amber" },
  UPCOMING: { label: "Ikke startet", tone: "sky" },
  ENDED: { label: "Avsluttet", tone: "slate" },
};

const VIEW_MATCH: Record<View, (status: AgreementStatus) => boolean> = {
  current: (status) => status === "ACTIVE" || status === "ENDING",
  ending: (status) => status === "ENDING",
  upcoming: (status) => status === "UPCOMING",
  ended: (status) => status === "ENDED",
  all: () => true,
};

const VIEW_LABELS: Array<{ value: View; label: string }> = [
  { value: "current", label: "Løpende" },
  { value: "ending", label: "Utløper snart" },
  { value: "upcoming", label: "Ikke startet" },
  { value: "ended", label: "Avsluttet" },
  { value: "all", label: "Alle" },
];

const DAY_MS = 24 * 60 * 60 * 1000;
const numberFormat = new Intl.NumberFormat("nb-NO");

export default function AgreementsExplorer({
  agreements,
  viewer,
}: {
  agreements: AgreementRow[];
  viewer?: { id?: string | null; role?: string | null };
}) {
  const [view, setView] = useState<View>("current");
  const [search, setSearch] = useState("");

  const rows = useMemo<Row[]>(() => {
    const now = new Date();
    return agreements.map((agreement, index) => {
      const machines = agreement.machines ?? [];
      const startTime = toTime(agreement.startDate);
      const endTime = toTime(agreement.endDate);
      const until = endTime !== null && endTime < now.getTime() ? endTime : now.getTime();
      return {
        agreement,
        key: `${agreement.id ?? "avtale"}-${index}`,
        timing: getAgreementTiming(agreement.startDate, agreement.endDate, now),
        startTime,
        endTime,
        durationDays: startTime !== null && startTime <= until ? Math.floor((until - startTime) / DAY_MS) : null,
        machineCount: machines.length,
        searchText: searchTextOf([
          agreement.id,
          agreement.customer?.name,
          agreement.projectNumber,
          agreement.location,
          ...machines.map((machine) => machine?.name),
        ]),
      };
    });
  }, [agreements]);

  const figures = useMemo(() => {
    const count = (match: (status: AgreementStatus) => boolean) => rows.filter((row) => match(row.timing.status)).length;
    const current = rows.filter((row) => VIEW_MATCH.current(row.timing.status));
    return {
      counts: {
        current: current.length,
        ending: count(VIEW_MATCH.ending),
        upcoming: count(VIEW_MATCH.upcoming),
        ended: count(VIEW_MATCH.ended),
        all: rows.length,
      } satisfies Record<View, number>,
      machinesOnRent: current.reduce((sum, row) => sum + row.machineCount, 0),
      openEnded: current.filter((row) => row.endTime === null).length,
    };
  }, [rows]);

  const visibleRows = useMemo(
    () => rows.filter((row) => VIEW_MATCH[view](row.timing.status) && matchesSearch(row.searchText, search)),
    [rows, search, view],
  );

  return (
    <DialogFlowHost viewer={viewer}>
      {({ openAgreement, openCustomer, openMachine }) => {
        const columns: GridColumn<Row>[] = [
          {
            id: "id",
            header: "Avtale",
            sortValue: (row) => row.agreement.id?.toString() ?? null,
            className: "whitespace-nowrap",
            cell: (row) => (
              <button
                type="button"
                onClick={() => openAgreement(row.agreement)}
                className={`${gridLinkClass} font-mono text-[12.5px] font-semibold`}
              >
                {row.agreement.id?.toString() ?? "-"}
              </button>
            ),
          },
          {
            id: "customer",
            header: "Kunde",
            sortValue: (row) => row.agreement.customer?.name ?? null,
            className: "max-w-[16rem]",
            cell: (row) =>
              row.agreement.customer?.name ? (
                <button
                  type="button"
                  onClick={() => void openCustomer(row.agreement.customer)}
                  title={row.agreement.customer.name}
                  className={`${gridLinkClass} block`}
                >
                  {row.agreement.customer.name}
                </button>
              ) : (
                <GridMuted>-</GridMuted>
              ),
          },
          {
            id: "status",
            header: "Status",
            sortValue: (row) => STATUS[row.timing.status].label,
            cell: (row) => <GridPill tone={STATUS[row.timing.status].tone}>{STATUS[row.timing.status].label}</GridPill>,
          },
          {
            id: "startDate",
            header: "Start",
            align: "right",
            sortValue: (row) => row.startTime,
            className: "whitespace-nowrap",
            cell: (row) => formatDate(row.agreement.startDate, { showTime: false }) ?? <GridMuted>-</GridMuted>,
          },
          {
            id: "endDate",
            header: "Slutt",
            align: "right",
            sortValue: (row) => row.endTime,
            className: "whitespace-nowrap",
            cell: (row) => formatDate(row.agreement.endDate, { showTime: false }) ?? <GridMuted>Åpen</GridMuted>,
          },
          {
            id: "duration",
            header: "Varighet",
            sortValue: (row) => row.durationDays,
            className: "whitespace-nowrap",
            cell: (row) => <Duration timing={row.timing} durationDays={row.durationDays} />,
          },
          {
            id: "machines",
            header: "Maskiner",
            sortValue: (row) => row.machineCount,
            className: "min-w-[14rem]",
            cell: (row) => {
              const machines = row.agreement.machines ?? [];
              if (machines.length === 0) return <GridMuted>Ingen</GridMuted>;
              const shown = machines.slice(0, 2);
              return (
                <div className="flex items-center gap-1.5">
                  <GridCount value={machines.length} />
                  {shown.map((machine, index) => (
                    <GridChip
                      key={`${row.key}-${machine?.id ?? index}-${index}`}
                      label={machine?.name?.trim() || (machine?.id !== undefined ? `Maskin ${machine.id}` : "Maskin")}
                      onClick={() =>
                        void openMachine(machine, row.agreement.customer?.name ?? null, row.agreement.customer?.id ?? null)
                      }
                    />
                  ))}
                  {machines.length > shown.length ? (
                    <GridMore
                      count={machines.length - shown.length}
                      title="Se alle maskinene på avtalen"
                      onClick={() => openAgreement(row.agreement)}
                    />
                  ) : null}
                </div>
              );
            },
          },
          {
            id: "project",
            header: "Prosjekt",
            sortValue: (row) => row.agreement.projectNumber ?? null,
            className: "whitespace-nowrap",
            cell: (row) =>
              row.agreement.projectNumber ? (
                <span className="font-mono text-xs text-slate-600">{row.agreement.projectNumber}</span>
              ) : (
                <GridMuted>-</GridMuted>
              ),
          },
          {
            id: "location",
            header: "Sted",
            sortValue: (row) => row.agreement.location ?? null,
            className: "max-w-[12rem]",
            cell: (row) =>
              row.agreement.location ? (
                <span className="block truncate" title={row.agreement.location}>
                  {row.agreement.location}
                </span>
              ) : (
                <GridMuted>-</GridMuted>
              ),
          },
        ];

        return (
          <div className="space-y-4">
            {/* Key figures. The first, third and fourth also work as shortcuts to the matching filter. */}
            <GridFigures>
              <GridFigure
                label="Løpende avtaler"
                value={figures.counts.current}
                detail={
                  figures.openEnded > 0
                    ? `${numberFormat.format(figures.openEnded)} uten sluttdato`
                    : "Alle har sluttdato"
                }
                tone="emerald"
                active={view === "current"}
                onClick={() => setView("current")}
              />
              <GridFigure label="Maskiner på leie" value={figures.machinesOnRent} detail="På løpende avtaler" tone="blue" />
              <GridFigure
                label="Utløper snart"
                value={figures.counts.ending}
                detail={`Innen ${ENDING_SOON_DAYS} dager`}
                tone="amber"
                active={view === "ending"}
                onClick={() => setView("ending")}
              />
              <GridFigure
                label="Ikke startet"
                value={figures.counts.upcoming}
                detail="Startdato frem i tid"
                tone="sky"
                active={view === "upcoming"}
                onClick={() => setView("upcoming")}
              />
            </GridFigures>

            <DataGrid
              rows={visibleRows}
              columns={columns}
              getRowId={(row) => row.key}
              defaultSort={{ columnId: "startDate", direction: "desc" }}
              rowAccent={(row) => GRID_TONES[STATUS[row.timing.status].tone].accent}
              resetPageKey={`${view}|${search}`}
              rowNoun="avtaler"
              emptyMessage={
                search.trim()
                  ? "Ingen avtaler passer med søket."
                  : view === "all"
                    ? "Ingen avtaler ennå."
                    : "Ingen avtaler med denne statusen."
              }
              toolbar={
                <GridToolbar>
                  <GridSegments
                    label="Filtrer på status"
                    value={view}
                    onChange={setView}
                    options={VIEW_LABELS.map((entry) => ({ ...entry, count: figures.counts[entry.value] }))}
                  />
                  <GridSearch
                    value={search}
                    onChange={setSearch}
                    placeholder="Søk på avtale, kunde, maskin, prosjekt..."
                    label="Søk i avtaler"
                  />
                </GridToolbar>
              }
            />
          </div>
        );
      }}
    </DialogFlowHost>
  );
}

/**
 * How long the agreement has run. Most agreements have no end date, so the time
 * since the start is the figure that is always there; agreements with an end
 * date also get a bar for the share of the period used and the days left.
 */
function Duration({ timing, durationDays }: { timing: AgreementTiming; durationDays: number | null }) {
  if (timing.status === "UPCOMING") {
    return (
      <span className="text-sky-700">
        {timing.daysUntilStart !== null ? `starter om ${formatDayCount(timing.daysUntilStart)}` : "-"}
      </span>
    );
  }

  const ran = durationDays === null ? null : formatDayCount(durationDays);
  if (timing.status === "ENDED") {
    return ran ? <span className="tabular-nums text-slate-500">{ran}</span> : <GridMuted>-</GridMuted>;
  }
  if (timing.daysLeft === null) {
    return ran ? <span className="tabular-nums text-slate-700">{ran}</span> : <GridMuted>-</GridMuted>;
  }

  return (
    <span
      className="inline-flex items-center gap-2"
      title={`Har løpt i ${ran ?? "ukjent tid"}. ${numberFormat.format(timing.daysLeft)} ${timing.daysLeft === 1 ? "dag" : "dager"} igjen.`}
    >
      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-100">
        <span
          className={`block h-full rounded-full ${GRID_TONES[STATUS[timing.status].tone].bar}`}
          style={{ width: `${Math.round((timing.progress ?? 0) * 100)}%` }}
        />
      </span>
      <span className={`tabular-nums ${timing.status === "ENDING" ? "font-semibold text-amber-700" : "text-slate-700"}`}>
        {formatDayCount(timing.daysLeft)} igjen
      </span>
    </span>
  );
}

function toTime(value?: string | Date | null): number | null {
  if (!value) return null;
  const time = (value instanceof Date ? value : new Date(value)).getTime();
  return Number.isNaN(time) ? null : time;
}
