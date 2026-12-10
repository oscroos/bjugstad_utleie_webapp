"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { IconDownload } from "@tabler/icons-react";
import { OemLogo } from "@/app/(main)/kart/KartParts";
import { AgreementDuration } from "@/components/AgreementParts";
import DataGrid, { type GridColumn } from "@/components/DataGrid";
import {
  GRID_TONES,
  GridBars,
  GridFigure,
  GridFigures,
  GridMuted,
  GridPill,
  GridSearch,
  GridSegments,
  GridToolbar,
  gridLinkClass,
  gridText,
  matchesSearch,
  type GridTone,
} from "@/components/DataGridParts";
import DialogFlowHost, { type DialogAgreementInput, type DialogCustomerRef } from "@/components/dialogs/DialogFlowHost";
import { secondaryButtonSmallClass } from "@/lib/buttonStyles";
import type { MachineAgreementSummary } from "@/types/machines";
import {
  ACTIVITY_DAYS,
  LONG_STILL_DAYS,
  RECENT_DAYS,
  TRACKING_LABELS,
  figuresOf,
  formatAgo,
  formatDayTime,
  formatIdle,
  formatKm,
  formatPlainDay,
  isRegistered,
  osloDay,
  overviewCsv,
  statusCounts,
  statusRank,
  type MachineOverviewPayload,
  type MachineRow,
  type OverviewModel,
  type StatusView,
  type TrackingStatus,
} from "./machines-data";

// The Maskiner tab's list: the machines the viewer may see, with the rental
// agreement each is on and what its tracking unit tells. The filters at the top
// are the tab's own (see MachinesView.tsx): the key figures and the list both
// show the machines that they leave.

type Viewer = { id?: string | null; role?: string | null };

type DialogActions = {
  openAgreement: (agreement: DialogAgreementInput) => void;
  openCustomer: (customer?: DialogCustomerRef) => Promise<void>;
  openMachine: (
    machine: { id: string; name: string; make: string | null },
    renter?: string | null,
    renterId?: string | number | null,
  ) => Promise<void>;
};

type MachinesOverviewProps = {
  payload: MachineOverviewPayload;
  model: OverviewModel;
  /** The machines that the tab's filters leave. */
  rows: MachineRow[];
  /** Whether those filters narrow anything down. */
  scoped: boolean;
  /** Changes when the filters do, so the list starts on its first page again. */
  scopeKey: string;
  /** The tab's row of filters, with the switch to its other view for those who have one. */
  filterRow: ReactNode;
  viewer?: Viewer;
};

const TRACKING_TONES: Record<TrackingStatus, GridTone> = {
  moving: "emerald",
  still: "amber",
  reporting: "sky",
  silent: "slate",
  untracked: "slate",
};

const numberFormat = new Intl.NumberFormat("nb-NO");

export default function MachinesOverview(props: MachinesOverviewProps) {
  return (
    <DialogFlowHost viewer={props.viewer}>
      {({ openAgreement, openCustomer, openMachine }) => (
        <OverviewWorkspace {...props} openAgreement={openAgreement} openCustomer={openCustomer} openMachine={openMachine} />
      )}
    </DialogFlowHost>
  );
}

function OverviewWorkspace({
  payload,
  model,
  rows,
  scoped,
  scopeKey,
  filterRow,
  openAgreement,
  openCustomer,
  openMachine,
}: MachinesOverviewProps & DialogActions) {
  // Ages are counted from when the list was fetched, so the server and the browser write the same.
  const nowMs = useMemo(() => new Date(payload.fetchedAt).getTime(), [payload.fetchedAt]);

  const [view, setView] = useState<StatusView>("all");
  const [search, setSearch] = useState("");

  const counts = useMemo(() => statusCounts(rows), [rows]);
  const figures = useMemo(() => figuresOf(rows), [rows]);

  const segments = useMemo(() => {
    const shown: Array<{ value: StatusView; label: string }> = [{ value: "all", label: "Alle" }];
    // Without the movement, no machine can be told to move or to stand still.
    if (model.hasActivity) {
      shown.push({ value: "moving", label: TRACKING_LABELS.moving }, { value: "still", label: TRACKING_LABELS.still });
    }
    if (counts.reporting > 0) shown.push({ value: "reporting", label: TRACKING_LABELS.reporting });
    shown.push({ value: "silent", label: TRACKING_LABELS.silent }, { value: "untracked", label: TRACKING_LABELS.untracked });
    return shown.map((segment) => ({ ...segment, count: counts[segment.value] }));
  }, [counts, model.hasActivity]);

  // A status that is no longer offered (the filters above changed) gives way to "Alle".
  const shownView = segments.some((segment) => segment.value === view) ? view : "all";

  const visibleRows = useMemo(
    () => rows.filter((row) => (shownView === "all" || row.status === shownView) && matchesSearch(row.searchText, search)),
    [rows, search, shownView],
  );

  // The popups are reached through a ref, so the columns stay the same from one render to the next.
  const dialogs = useRef({ openAgreement, openCustomer, openMachine });
  dialogs.current = { openAgreement, openCustomer, openMachine };

  const columns = useMemo(
    () => overviewColumns(model, nowMs, dialogs),
    [model, nowMs],
  );

  return (
    <div className="space-y-4">
      {filterRow}

      {payload.agreementsMissing ? (
        <Notice>Leieavtalene kunne ikke hentes akkurat nå. Maskinene vises uten avtale, leietaker og prosjekt.</Notice>
      ) : null}
      {model.hasActivity ? null : (
        <Notice>Bevegelsene kunne ikke hentes akkurat nå. Listen vises uten kjørt distanse, og uten hvilke maskiner som står stille.</Notice>
      )}

      {/* Key figures for what the filters above leave. The first three are also shortcuts to the status filter. */}
      <GridFigures>
        <GridFigure
          label={model.hasUnrented ? "Maskiner" : "Maskiner på leie"}
          value={figures.machines}
          detail={machinesDetail(model, payload.agreementsMissing, figures.rented, figures.agreements)}
          tone="blue"
          active={shownView === "all"}
          onClick={() => setView("all")}
        />
        <GridFigure
          label={TRACKING_LABELS.moving}
          value={model.hasActivity ? figures.moving : "-"}
          detail={`Har kjørt siste ${RECENT_DAYS} dager`}
          tone="emerald"
          active={shownView === "moving"}
          onClick={model.hasActivity ? () => setView("moving") : undefined}
        />
        <GridFigure
          label={TRACKING_LABELS.still}
          value={model.hasActivity ? figures.still : "-"}
          detail={
            figures.stillLong > 0
              ? `${numberFormat.format(figures.stillLong)} i ${LONG_STILL_DAYS} dager eller mer`
              : `Har ikke kjørt siste ${RECENT_DAYS} dager`
          }
          tone="amber"
          active={shownView === "still"}
          onClick={model.hasActivity ? () => setView("still") : undefined}
        />
        <GridFigure
          label={`Kjørt siste ${ACTIVITY_DAYS} dager`}
          value={model.hasActivity ? formatKm(figures.km) : "-"}
          detail={
            model.hasActivity
              ? `${numberFormat.format(figures.withOdometer)} ${figures.withOdometer === 1 ? "maskin" : "maskiner"} med kilometerstand`
              : "Ikke tilgjengelig akkurat nå"
          }
          tone="violet"
        />
      </GridFigures>

      <DataGrid
        dense
        rows={visibleRows}
        columns={columns}
        getRowId={(row) => row.machine.id}
        defaultSort={{ columnId: "seen", direction: "desc" }}
        rowAccent={(row) => GRID_TONES[TRACKING_TONES[row.status]].accent}
        onRowClick={(row) =>
          void openMachine(
            { id: row.machine.id, name: row.machine.name, make: row.machine.oem ?? null },
            row.renter,
            row.agreement?.customerId ?? null,
          )
        }
        resetPageKey={`${shownView}|${search}|${scopeKey}`}
        rowNoun="maskiner"
        emptyMessage={
          search.trim()
            ? "Ingen maskiner passer med søket."
            : shownView !== "all"
              ? "Ingen maskiner med denne statusen."
              : scoped
                ? "Ingen maskiner passer med filtrene."
                : model.hasUnrented
                  ? "Ingen maskiner i registeret."
                  : "Ingen maskiner på løpende leieavtaler."
        }
        toolbar={
          <GridToolbar>
            <GridSegments label="Filtrer på sporing" value={shownView} onChange={setView} options={segments} />
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <GridSearch
                value={search}
                onChange={setSearch}
                placeholder="Søk på maskin, ID, avtale, prosjekt..."
                label="Søk i maskiner"
              />
              <button
                type="button"
                onClick={() => downloadCsv(visibleRows, osloDay(new Date(payload.fetchedAt)))}
                disabled={visibleRows.length === 0}
                title="Last ned listen slik den er filtrert nå, som en fil for Excel"
                className={`${secondaryButtonSmallClass} h-8 shrink-0`}
              >
                <IconDownload className="h-4 w-4" />
                Eksporter
              </button>
            </div>
          </GridToolbar>
        }
      />

      <p className="text-xs leading-5 text-slate-500">
        Status og kjørt distanse kommer fra sporingsenheten på maskinen: posisjonene og kilometerstanden den sender.
        Arbeid som gjøres stående på stedet gir ikke utslag. Driftstimer, drivstoff og utslipp mottas ikke fra maskinene ennå.
      </p>
    </div>
  );
}

function machinesDetail(model: OverviewModel, agreementsMissing: boolean, rented: number, agreements: number) {
  if (model.hasUnrented) {
    return agreementsMissing || !model.hasAgreements ? "I maskinregisteret" : `${numberFormat.format(rented)} med leieavtale`;
  }
  return `På ${numberFormat.format(agreements)} ${agreements === 1 ? "løpende avtale" : "løpende avtaler"}`;
}

/** A line about something that is missing from the page just now. */
function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[13px] leading-5 text-amber-900">
      {children}
    </p>
  );
}

// ---------------------------------------------------------------------------
// The columns
// ---------------------------------------------------------------------------

function overviewColumns(
  model: OverviewModel,
  nowMs: number,
  dialogs: { current: Pick<DialogActions, "openAgreement" | "openCustomer"> },
): GridColumn<MachineRow>[] {
  const columns: GridColumn<MachineRow>[] = [
    {
      id: "name",
      header: "Maskin",
      sortValue: (row) => row.machine.name,
      className: "min-w-[12rem] max-w-[17rem]",
      cell: (row) => (
        <span className="flex items-center gap-2.5">
          <OemLogo oem={row.machine.oem} />
          <span className="truncate font-medium text-slate-900" title={row.machine.name}>
            {row.machine.name}
          </span>
        </span>
      ),
    },
    {
      id: "id",
      header: "ID",
      sortValue: (row) => (isRegistered(row) ? row.machine.id : null),
      className: "whitespace-nowrap",
      cell: (row) =>
        isRegistered(row) ? (
          <span className="font-mono text-[12.5px] text-slate-600">{row.machine.id}</span>
        ) : (
          <GridMuted>-</GridMuted>
        ),
    },
    {
      id: "status",
      header: "Status",
      sortValue: (row) => statusRank(row, nowMs),
      className: "whitespace-nowrap",
      cell: (row) => <StatusCell row={row} />,
    },
    {
      id: "seen",
      header: "Sist sett",
      align: "right",
      sortValue: (row) => row.seenAtMs,
      className: "whitespace-nowrap",
      cell: (row) =>
        row.seenAtMs !== null ? (
          <span title={formatDayTime(row.seenAtMs) ?? undefined}>{formatAgo(row.seenAtMs, nowMs)}</span>
        ) : (
          <GridMuted>{row.machine.tracked ? "Ukjent" : "-"}</GridMuted>
        ),
    },
  ];

  if (model.hasActivity) {
    columns.push({
      id: "km",
      header: `Kjørt ${ACTIVITY_DAYS} d`,
      align: "right",
      sortValue: (row) => row.km,
      className: "whitespace-nowrap",
      cell: (row) => <DrivenCell row={row} dayLabels={model.dayLabels} />,
    });
  }

  // Who has the machine, on which project, and on which agreement. The widest
  // columns are held in, so that these are in view on a laptop without scrolling sideways.
  if (model.hasAgreements) {
    if (model.hasSeveralRenters) {
      columns.push({
        id: "renter",
        header: "Leietaker",
        sortValue: (row) => row.renter,
        className: "max-w-[13rem]",
        cell: (row) => {
          const agreement = row.agreement;
          if (!agreement || !row.renter) return <GridMuted>-</GridMuted>;
          if (agreement.customerId == null) {
            return (
              <span className="block truncate" title={row.renter}>
                {row.renter}
              </span>
            );
          }
          return (
            <button
              type="button"
              title={row.renter}
              onClick={(event) => {
                // The row has its own click: it opens the machine.
                event.stopPropagation();
                void dialogs.current.openCustomer({ id: agreement.customerId, name: row.renter });
              }}
              className={`${gridLinkClass} block`}
            >
              {row.renter}
            </button>
          );
        },
      });
    }

    columns.push(
      {
        id: "project",
        header: "Prosjekt",
        sortValue: (row) => row.project?.label,
        className: "max-w-[13rem]",
        cell: (row) => {
          const project = row.project;
          if (!project) return <GridMuted>-</GridMuted>;
          // A project that is set up in the portal opens there; otherwise the number on the agreement is all there is.
          return project.portalId ? (
            <Link
              href={`/prosjekter/${encodeURIComponent(project.portalId)}`}
              onClick={(event) => event.stopPropagation()}
              title={project.label}
              className={`${gridLinkClass} block`}
            >
              {project.label}
            </Link>
          ) : (
            <span className="font-mono text-xs text-slate-600">{project.number}</span>
          );
        },
      },
      {
        id: "agreement",
        header: "Avtale",
        sortValue: (row) => row.agreement?.id,
        className: "whitespace-nowrap",
        cell: (row) => {
          const agreement = row.agreement;
          return agreement ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                dialogs.current.openAgreement(toDialogAgreement(agreement, row.renter));
              }}
              className={`${gridLinkClass} font-mono text-[12.5px] font-semibold`}
            >
              {agreement.id}
            </button>
          ) : (
            <GridMuted>-</GridMuted>
          );
        },
      },
      {
        id: "duration",
        header: "Varighet",
        sortValue: (row) => row.durationDays,
        className: "whitespace-nowrap",
        cell: (row) =>
          row.timing ? <AgreementDuration compact timing={row.timing} durationDays={row.durationDays} /> : <GridMuted>-</GridMuted>,
      },
    );
  }

  columns.push(
    {
      id: "category",
      header: "Kategori",
      sortValue: (row) => row.machine.category,
      cell: (row) => gridText(row.machine.category, "block max-w-[11rem] truncate"),
    },
    {
      id: "control",
      header: "Kontrolldato",
      align: "right",
      sortValue: (row) => row.controlMs,
      className: "whitespace-nowrap",
      cell: (row) => formatPlainDay(row.machine.controlDate) ?? <GridMuted>-</GridMuted>,
    },
  );

  return columns;
}

function StatusCell({ row }: { row: MachineRow }) {
  if (row.status === "untracked") return <GridMuted>{TRACKING_LABELS.untracked}</GridMuted>;
  if (row.status === "still") {
    return (
      <span
        title={
          row.idleDays === null
            ? `Har ikke kjørt de siste ${ACTIVITY_DAYS} dagene`
            : `Kjørte sist for ${row.idleDays} dager siden`
        }
      >
        <GridPill tone="amber">
          {TRACKING_LABELS.still}
          <span className="font-normal tabular-nums">{formatIdle(row.idleDays)}</span>
        </GridPill>
      </span>
    );
  }
  return (
    <span
      title={
        row.status === "moving"
          ? row.idleDays === 0
            ? "Har kjørt i dag"
            : `Kjørte sist for ${row.idleDays} ${row.idleDays === 1 ? "dag" : "dager"} siden`
          : row.status === "silent"
            ? `Har ikke sendt posisjon de siste ${RECENT_DAYS} dagene`
            : "Sender posisjon"
      }
    >
      <GridPill tone={TRACKING_TONES[row.status]}>{TRACKING_LABELS[row.status]}</GridPill>
    </span>
  );
}

/** A bar per day of the period, and the km they add up to. */
function DrivenCell({ row, dayLabels }: { row: MachineRow; dayLabels: string[] }) {
  const bars = row.bars;
  if (!bars) return <GridMuted>-</GridMuted>;
  const days = row.days ?? "";
  const hasOdometer = row.km !== null;

  return (
    <span className="inline-flex items-center justify-end gap-2">
      <GridBars
        dense
        values={bars}
        max={Math.max(...bars)}
        label={
          hasOdometer
            ? `Kjørt per dag de siste ${ACTIVITY_DAYS} dagene, ${formatKm(row.km ?? 0)} til sammen`
            : `Dager med bevegelse de siste ${ACTIVITY_DAYS} dagene: ${row.movedDays}`
        }
        barTitle={(value, index) => {
          const day = dayLabels[index] ?? "";
          if (days[index] === "-") return `${day}: ingen posisjon`;
          if (hasOdometer) return `${day}: ${formatKm(value)}`;
          return `${day}: ${value > 0 ? "i bevegelse" : "i ro"}`;
        }}
      />
      {hasOdometer ? (
        <span className="w-[3.75rem] text-right">{formatKm(row.km ?? 0)}</span>
      ) : (
        // Without a kilometre reading, the days the machine moved on are what there is to count.
        <span
          className="w-[3.75rem] text-right text-slate-500"
          title="Sporingsenheten sender ikke kilometerstand. Tallet er dager med bevegelse."
        >
          {row.movedDays} {row.movedDays === 1 ? "dag" : "dager"}
        </span>
      )}
    </span>
  );
}

/** A machine's rental agreement in the shape the agreement popup takes. */
function toDialogAgreement(agreement: MachineAgreementSummary, renter: string | null): DialogAgreementInput {
  return {
    id: agreement.id,
    customer:
      agreement.customerId != null || renter
        ? { id: agreement.customerId ?? undefined, name: renter ?? undefined }
        : undefined,
    startDate: agreement.startDate ?? null,
    endDate: agreement.endDate ?? null,
    comment: agreement.comment ?? null,
    projectNumber: agreement.projectNumber ?? null,
    contactPersonName: agreement.contactPersonName ?? null,
    contactPersonTelephoneNumber: agreement.contactPersonTelephoneNumber ?? null,
    contactPersonEmail: agreement.contactPersonEmail ?? null,
    customerContactPersonId: agreement.customerContactPersonId ?? null,
    customerContactPersonName: agreement.customerContactPersonName ?? null,
    customerContactPersonTelephoneNumber: agreement.customerContactPersonTelephoneNumber ?? null,
    customerContactPersonEmail: agreement.customerContactPersonEmail ?? null,
    insuranceIncluded: agreement.insuranceIncluded ?? null,
    contractPrice: agreement.contractPrice ?? null,
    location: agreement.location ?? null,
    createdBy: agreement.createdBy ?? null,
    createdByTelephoneNumber: agreement.createdByTelephoneNumber ?? null,
    machines: agreement.machines ?? [],
  };
}

/** Hands the rows to the browser as a file. The first character tells Excel that the text is UTF-8. */
function downloadCsv(rows: MachineRow[], day: string) {
  const url = URL.createObjectURL(new Blob(["﻿", overviewCsv(rows)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `maskiner-${day}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // The download has the file by now; the address is of no more use.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
