"use client";

import { useMemo, useState } from "react";
import { AGREEMENT_STATUS, AgreementDuration, AgreementStatusPill } from "@/components/AgreementParts";
import DataGrid, { type GridColumn } from "@/components/DataGrid";
import {
  GRID_TONES,
  GridCard,
  GridCardHeader,
  GridMuted,
  GridSearch,
  GridSegments,
  GridToolbar,
  gridLinkClass,
  gridText,
  matchesSearch,
  searchTextOf,
} from "@/components/DataGridParts";
import DialogFlowHost, { type DialogAgreementInput } from "@/components/dialogs/DialogFlowHost";
import {
  getAgreementDurationDays,
  getAgreementTiming,
  type AgreementStatus,
  type AgreementTiming,
} from "@/lib/agreement-status";
import type { AgreementPayload } from "@/lib/agreements";
import { formatDate } from "@/lib/formatters";
import { getOEMLogo } from "@/lib/get_OEM_logo";
import type { ProjectMachine } from "@/lib/projects";

// "Maskiner tilknyttet prosjektet": one row per machine on a rental agreement
// marked with the project's number. Same grid, status pills and duration bar
// as the Avtaler tab, so an agreement looks the same in both places.

type ProjectMachinesSectionProps = {
  machines: ProjectMachine[];
  error: string | null;
  projectNumber: string;
  viewer?: { id?: string | null; role?: string | null };
};

type Row = {
  entry: ProjectMachine;
  label: string;
  timing: AgreementTiming;
  startTime: number | null;
  endTime: number | null;
  /** Days the agreement has run: from its start until today, or until its end if it has ended. */
  durationDays: number | null;
  /** Everything the search field looks in, lower case. */
  searchText: string;
};

/** The status filter above the grid. "current" is everything on an agreement that runs today. */
type View = "current" | "upcoming" | "ended" | "all";

const VIEW_MATCH: Record<View, (status: AgreementStatus) => boolean> = {
  current: (status) => status === "ACTIVE" || status === "ENDING",
  upcoming: (status) => status === "UPCOMING",
  ended: (status) => status === "ENDED",
  all: () => true,
};

const VIEW_LABELS: Array<{ value: View; label: string }> = [
  { value: "all", label: "Alle" },
  { value: "current", label: "På leie" },
  { value: "upcoming", label: "Ikke startet" },
  { value: "ended", label: "Avsluttet" },
];

export default function ProjectMachinesSection({
  machines,
  error,
  projectNumber,
  viewer,
}: ProjectMachinesSectionProps) {
  const [view, setView] = useState<View>("all");
  const [search, setSearch] = useState("");

  const rows = useMemo<Row[]>(() => {
    const now = new Date();
    return machines.map((entry) => {
      const { agreement } = entry;
      const label = machineLabel(entry);
      return {
        entry,
        label,
        timing: getAgreementTiming(agreement.startDate, agreement.endDate, now),
        startTime: toTime(agreement.startDate),
        endTime: toTime(agreement.endDate),
        durationDays: getAgreementDurationDays(agreement.startDate, agreement.endDate, now),
        searchText: searchTextOf([label, entry.machine.make, entry.machine.id, agreement.id, agreement.customerName]),
      };
    });
  }, [machines]);

  const counts = useMemo(() => {
    const count = (match: (status: AgreementStatus) => boolean) => rows.filter((row) => match(row.timing.status)).length;
    return {
      current: count(VIEW_MATCH.current),
      upcoming: count(VIEW_MATCH.upcoming),
      ended: count(VIEW_MATCH.ended),
      all: rows.length,
    } satisfies Record<View, number>;
  }, [rows]);

  const visibleRows = useMemo(
    () => rows.filter((row) => VIEW_MATCH[view](row.timing.status) && matchesSearch(row.searchText, search)),
    [rows, search, view],
  );

  return (
    <GridCard>
      <GridCardHeader
        title="Maskiner tilknyttet prosjektet"
        count={error ? undefined : machines.length}
        description={
          <>
            Hentet fra leieavtaler merket med prosjektnummer <span className="font-mono">{projectNumber}</span>.
          </>
        }
      />

      {error ? (
        <div className="px-5 py-6 text-[13px]">
          <p role="alert" className="font-medium text-red-700">
            Kunne ikke hente maskiner fra avtaleregisteret.
          </p>
          <p className="mt-1 text-slate-500">{error}</p>
        </div>
      ) : machines.length === 0 ? (
        <p className="px-5 py-6 text-[13px] text-slate-500">
          Ingen maskiner er knyttet til dette prosjektet gjennom leieavtaler ennå.
        </p>
      ) : (
        <DialogFlowHost viewer={viewer}>
          {({ openAgreement, openMachine }) => {
            const openRowMachine = (row: Row) =>
              void openMachine(
                row.entry.machine,
                row.entry.agreement.customerName ?? null,
                row.entry.agreement.customerId ?? null,
              );

            const columns: GridColumn<Row>[] = [
              {
                id: "machine",
                header: "Maskin",
                sortValue: (row) => row.label,
                className: "min-w-[14rem]",
                cell: (row) => {
                  const logoSrc = getOEMLogo(row.entry.machine.make ?? row.label);
                  return (
                    <span className="flex items-center gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-md border border-slate-200 bg-white p-1">
                        {logoSrc ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={logoSrc} alt="" className="h-full w-full object-contain" />
                        ) : (
                          <span className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">OEM</span>
                        )}
                      </span>
                      <button type="button" onClick={() => openRowMachine(row)} title={row.label} className={gridLinkClass}>
                        {row.label}
                      </button>
                    </span>
                  );
                },
              },
              {
                id: "make",
                header: "Merke",
                sortValue: (row) => row.entry.machine.make ?? null,
                cell: (row) => gridText(row.entry.machine.make),
              },
              {
                id: "agreement",
                header: "Avtale",
                sortValue: (row) => row.entry.agreement.id,
                className: "whitespace-nowrap",
                cell: (row) => (
                  <button
                    type="button"
                    onClick={() => openAgreement(toDialogAgreement(row.entry.agreement))}
                    className={`${gridLinkClass} font-mono text-[12.5px] font-semibold`}
                  >
                    {row.entry.agreement.id}
                  </button>
                ),
              },
              {
                id: "status",
                header: "Status",
                sortValue: (row) => AGREEMENT_STATUS[row.timing.status].label,
                cell: (row) => <AgreementStatusPill status={row.timing.status} />,
              },
              {
                id: "startDate",
                header: "Start",
                align: "right",
                sortValue: (row) => row.startTime,
                className: "whitespace-nowrap",
                cell: (row) => formatDate(row.entry.agreement.startDate, { showTime: false }) ?? <GridMuted>-</GridMuted>,
              },
              {
                id: "endDate",
                header: "Slutt",
                align: "right",
                sortValue: (row) => row.endTime,
                className: "whitespace-nowrap",
                cell: (row) => formatDate(row.entry.agreement.endDate, { showTime: false }) ?? <GridMuted>Åpen</GridMuted>,
              },
              {
                id: "duration",
                header: "Varighet",
                sortValue: (row) => row.durationDays,
                className: "whitespace-nowrap",
                cell: (row) => <AgreementDuration timing={row.timing} durationDays={row.durationDays} />,
              },
            ];

            return (
              <DataGrid
                embedded
                rows={visibleRows}
                columns={columns}
                getRowId={(row) => row.entry.key}
                rowAccent={(row) => GRID_TONES[AGREEMENT_STATUS[row.timing.status].tone].accent}
                resetPageKey={`${view}|${search}`}
                pageSizeOptions={[10, 25, 50]}
                rowNoun="maskiner"
                emptyMessage={search.trim() ? "Ingen maskiner passer med søket." : "Ingen maskiner med denne statusen."}
                toolbar={
                  <GridToolbar>
                    <GridSegments
                      label="Filtrer på status"
                      value={view}
                      onChange={setView}
                      options={VIEW_LABELS.map((option) => ({ ...option, count: counts[option.value] }))}
                    />
                    <GridSearch
                      value={search}
                      onChange={setSearch}
                      placeholder="Søk på maskin, merke, avtale..."
                      label="Søk i prosjektets maskiner"
                    />
                  </GridToolbar>
                }
              />
            );
          }}
        </DialogFlowHost>
      )}
    </GridCard>
  );
}

function machineLabel(entry: ProjectMachine) {
  return (
    entry.machine.name?.trim() ||
    (entry.machine.id !== undefined ? `Maskin ${entry.machine.id}` : "Maskin")
  );
}

function toDialogAgreement(payload: AgreementPayload): DialogAgreementInput {
  return {
    id: payload.id,
    customer:
      payload.customerId || payload.customerName
        ? { id: payload.customerId, name: payload.customerName ?? undefined }
        : undefined,
    startDate: payload.startDate ?? null,
    endDate: payload.endDate ?? null,
    comment: payload.comment ?? null,
    projectNumber: payload.projectNumber ?? null,
    contactPersonName: payload.contactPersonName ?? null,
    contactPersonTelephoneNumber: payload.contactPersonTelephoneNumber ?? null,
    contactPersonEmail: payload.contactPersonEmail ?? null,
    customerContactPersonId: payload.customerContactPersonId ?? null,
    customerContactPersonName: payload.customerContactPersonName ?? null,
    customerContactPersonTelephoneNumber: payload.customerContactPersonTelephoneNumber ?? null,
    customerContactPersonEmail: payload.customerContactPersonEmail ?? null,
    insuranceIncluded: payload.insuranceIncluded ?? null,
    contractPrice: payload.contractPrice ?? null,
    location: payload.location ?? null,
    createdBy: payload.createdBy ?? null,
    createdByTelephoneNumber: payload.createdByTelephoneNumber ?? null,
    machines:
      payload.machines?.map((machine) => ({
        id: machine.id,
        name: machine.name ?? undefined,
        make: machine.make ?? undefined,
      })) ?? [],
  };
}

function toTime(value?: string | Date | null): number | null {
  if (!value) return null;
  const time = (value instanceof Date ? value : new Date(value)).getTime();
  return Number.isNaN(time) ? null : time;
}
