"use client";

import { Suspense, use, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { IconPencil, IconTarget, IconX } from "@tabler/icons-react";
import DataGrid, { type GridColumn } from "@/components/DataGrid";
import {
  GRID_TONES,
  GridCard,
  GridCardHeader,
  GridFigure,
  GridFigures,
  GridPill,
  type GridTone,
} from "@/components/DataGridParts";
import {
  destructiveOutlineButtonSmallClass,
  secondaryButtonClass,
  secondaryButtonSmallClass,
  secondaryIconButtonClass,
} from "@/lib/buttonStyles";
import { formatDate } from "@/lib/formatters";
import {
  CLIENT_TYPE_LABELS,
  CONTRACT_TYPE_LABELS,
  KPI_METRIC_LABELS,
  KPI_METRIC_OPTIONS,
  PROJECT_STATUS_LABELS,
  type ClientTypeValue,
  type ContractTypeValue,
  type ProjectStatusValue,
} from "@/lib/project-status";
import type {
  ProjectListItem,
  ProjectMachinePosition,
  ProjectMachinesResult,
  ProjectWorkspace,
} from "@/lib/projects";
import { MachinesSectionSkeleton } from "../ProjectSkeletons";
import ProjectSwitcher from "../ProjectSwitcher";
import { PROJECT_TABS, projectTabClass, type ProjectTab } from "../project-tabs";
import ProjectAccessPanel from "./ProjectAccessPanel";
import type { ProjectSetupSection } from "../ProjectSetupForm";
import ProjectAboutSection from "./ProjectAboutSection";
import ProjectDocumentsPanel from "./ProjectDocumentsPanel";
import ProjectEditOverlay from "./ProjectEditOverlay";
import ProjectMachinesSection from "./ProjectMachinesSection";
import ProjectZonesEditor from "./ProjectZonesEditor";

type Viewer = { id?: string | null; role?: string | null };

export type MapCenter = { lat: number; lng: number };

type ProjectWorkspaceClientProps = {
  project: ProjectWorkspace;
  projects: ProjectListItem[];
  /** Streamed from the server; resolves when the Bjugstad rental lookup is done. */
  machinesPromise: Promise<ProjectMachinesResult>;
  mapFallbackCenterPromise: Promise<MapCenter | null>;
  /** Streamed from the server; positions of the machines on the project's active agreements. */
  machinePositionsPromise: Promise<ProjectMachinePosition[]>;
  viewer: Viewer;
  canCreateProject: boolean;
  canEdit: boolean;
};

/** The colour of the "avvik" pill in the header. */
const DEVIATION_TONE: Record<ProjectWorkspace["deviations"]["level"], GridTone> = {
  GREEN: "emerald",
  YELLOW: "amber",
  RED: "red",
};

/** What an edit button opens: the whole project, or one part of it. */
type EditTarget = "all" | "kpis" | "masses";

const EDIT_TARGETS: Record<EditTarget, { title: string; sections: ProjectSetupSection[] }> = {
  all: { title: "Rediger prosjekt", sections: ["info", "contract", "kpis", "fields", "masses"] },
  kpis: { title: "Rediger kontraktsmål", sections: ["kpis"] },
  masses: { title: "Rediger masseplan", sections: ["masses"] },
};

export default function ProjectWorkspaceClient({
  project,
  projects,
  machinesPromise,
  mapFallbackCenterPromise,
  machinePositionsPromise,
  viewer,
  canCreateProject,
  canEdit,
}: ProjectWorkspaceClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ProjectTab>("info");
  // Which edit overlay is open, if any.
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);

  return (
    <main className="space-y-6 p-8">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <ProjectSwitcher
            currentProjectId={project.id}
            currentProjectName={project.name}
            projects={projects}
            canCreateProject={canCreateProject}
          />
          <p className="mt-2 text-slate-600">
            {project.projectNumber} · {project.customerName ?? `Kunde ${project.customerId}`}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <GridPill tone="sky">
              {PROJECT_STATUS_LABELS[project.status as ProjectStatusValue] ?? project.status}
            </GridPill>
            <GridPill tone={DEVIATION_TONE[project.deviations.level]}>{project.deviations.label}</GridPill>
            {project.clientName ? (
              // The client is not a status, so it gets the neutral chip and not a pill.
              <span
                title="Byggherre"
                className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-xs text-slate-700"
              >
                {project.clientName}
              </span>
            ) : null}
          </div>
        </div>
        {canEdit ? (
          <button type="button" onClick={() => setEditTarget("all")} className={`${secondaryButtonClass} shrink-0`}>
            <IconPencil className="h-4 w-4" />
            Rediger prosjekt
          </button>
        ) : null}
      </header>

      <nav className="flex gap-1 overflow-x-auto border-b border-slate-200" aria-label="Prosjektfaner">
        {PROJECT_TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`${projectTabClass(activeTab === tab.id)} cursor-pointer`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {activeTab === "info" ? (
        <ProjectInfoTab
          project={project}
          machinesPromise={machinesPromise}
          viewer={viewer}
          canEdit={canEdit}
          onEdit={setEditTarget}
          onSaved={() => router.refresh()}
        />
      ) : null}
      {activeTab === "map" ? (
        <ProjectMapTab
          project={project}
          canEdit={canEdit}
          fallbackCenterPromise={mapFallbackCenterPromise}
          machinePositionsPromise={machinePositionsPromise}
        />
      ) : null}
      {activeTab === "masses" ? (
        <ProjectMassesTab project={project} canEdit={canEdit} onEdit={setEditTarget} />
      ) : null}
      {activeTab === "documents" ? <ProjectDocumentsTab projectId={project.id} canEdit={canEdit} /> : null}
      {activeTab === "access" ? (
        <ProjectAccessPanel
          key={project.id}
          projectId={project.id}
          customerName={project.customerName ?? `Kunde ${project.customerId}`}
        />
      ) : null}

      {editTarget ? (
        <ProjectEditOverlay
          // A new overlay per target, so the form never carries values over from another part.
          key={editTarget}
          projectId={project.id}
          title={EDIT_TARGETS[editTarget].title}
          subtitle={`${project.projectNumber} · ${project.name}`}
          sections={EDIT_TARGETS[editTarget].sections}
          onClose={() => setEditTarget(null)}
          onSaved={() => {
            setEditTarget(null);
            // Reload the page's data, so the saved values show at once.
            router.refresh();
          }}
        />
      ) : null}
    </main>
  );
}

function ProjectInfoTab({
  project,
  machinesPromise,
  viewer,
  canEdit,
  onEdit,
  onSaved,
}: {
  project: ProjectWorkspace;
  machinesPromise: Promise<ProjectMachinesResult>;
  viewer: Viewer;
  canEdit: boolean;
  onEdit: (target: EditTarget) => void;
  /** Reloads the project after something on this tab was saved. */
  onSaved: () => void;
}) {
  const timeline = computeTimeline(project.startDate, project.endDate);
  const kpiCounts = {
    ok: project.kpis.filter((kpi) => kpi.status === "OK").length,
    warning: project.kpis.filter((kpi) => kpi.status === "WARNING").length,
    breach: project.kpis.filter((kpi) => kpi.status === "BREACH").length,
    missing: project.kpis.filter((kpi) => kpi.status === "DATA_MISSING").length,
  };
  const massPlan = project.massTypes.reduce(
    (acc, massType) => ({
      plannedIn: acc.plannedIn + massType.plannedIn,
      plannedOut: acc.plannedOut + massType.plannedOut,
    }),
    { plannedIn: 0, plannedOut: 0 },
  );
  const massUnit = project.massTypes.length
    ? Array.from(new Set(project.massTypes.map((massType) => massType.unit))).length === 1
      ? project.massTypes[0].unit
      : ""
    : "";

  return (
    <div className="space-y-4">
      {/* Key figures */}
      <GridFigures>
        <GridFigure
          tone="blue"
          label="Kontraktssum"
          value={project.contractSizeNok === null ? "Ikke satt" : formatCurrency(project.contractSizeNok)}
          detail={
            project.contractType
              ? `${CONTRACT_TYPE_LABELS[project.contractType as ContractTypeValue]}${
                  project.clientType ? ` · ${CLIENT_TYPE_LABELS[project.clientType as ClientTypeValue]} byggherre` : ""
                }`
              : "Kontraktstype ikke satt"
          }
        />
        <GridFigure tone="violet" label="Fremdrift" value={timeline.headline} detail={timeline.detail}>
          {timeline.percent !== null ? <ProgressBar percent={timeline.percent} className="bg-violet-500" /> : null}
        </GridFigure>
        <GridFigure
          tone={
            project.kpis.length === 0
              ? "slate"
              : kpiCounts.breach
                ? "red"
                : kpiCounts.warning || kpiCounts.missing
                  ? "amber"
                  : "emerald"
          }
          label="Kontraktsmål"
          value={project.kpis.length === 0 ? "Ingen" : `${kpiCounts.ok} av ${project.kpis.length} OK`}
          detail={
            project.kpis.length === 0
              ? "Ingen mål registrert"
              : [
                  kpiCounts.breach ? `${kpiCounts.breach} brudd` : null,
                  kpiCounts.warning ? `${kpiCounts.warning} nær grense` : null,
                  kpiCounts.missing ? `${kpiCounts.missing} mangler data` : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || "Alle mål innenfor"
          }
        >
          {project.kpis.length > 0 ? (
            // One segment per status, as wide as the number of goals with that status.
            <span className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
              {kpiCounts.ok ? <span className="bg-emerald-500" style={{ flex: kpiCounts.ok }} /> : null}
              {kpiCounts.warning ? <span className="bg-amber-500" style={{ flex: kpiCounts.warning }} /> : null}
              {kpiCounts.breach ? <span className="bg-red-500" style={{ flex: kpiCounts.breach }} /> : null}
              {kpiCounts.missing ? <span className="bg-slate-300" style={{ flex: kpiCounts.missing }} /> : null}
            </span>
          ) : null}
        </GridFigure>
        <GridFigure
          tone="sky"
          label="Masseplan"
          value={
            project.massTypes.length === 0
              ? "Ingen"
              : `${project.massTypes.length} ${project.massTypes.length === 1 ? "massetype" : "massetyper"}`
          }
          detail={
            project.massTypes.length === 0
              ? "Ingen massetyper valgt"
              : `${formatNumber(massPlan.plannedIn)} ${massUnit} inn · ${formatNumber(massPlan.plannedOut)} ${massUnit} ut`
          }
        />
      </GridFigures>

      {/* Project facts and contract goals */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <ProjectAboutSection project={project} canEdit={canEdit} onSaved={onSaved} />

        {/*
          The box never grows with the number of goals. On wide screens it is exactly as
          tall as "Om prosjektet" beside it (it is taken out of the row's height
          calculation); on narrow screens it has a fixed maximum. The goals scroll inside.
        */}
        <div className="relative">
          <GridCard className="flex max-h-[34rem] flex-col xl:absolute xl:inset-0 xl:max-h-none">
            <GridCardHeader
              title="Kontraktsmål"
              count={project.kpis.length}
              description="Målt verdi mot kontraktsfestet grense."
            >
              {canEdit ? <EditIconButton label="Rediger kontraktsmål" onClick={() => onEdit("kpis")} /> : null}
            </GridCardHeader>
            {project.kpis.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <IconTarget className="mx-auto h-7 w-7 text-slate-300" />
                <p className="mt-3 text-[13px] font-medium text-slate-700">Ingen kontraktsmål registrert</p>
                <p className="mt-1 text-[13px] text-slate-500">
                  Legg inn mål for CO2, tomgang, drivstoff eller massegjenbruk for å følge opp kontrakten.
                </p>
              </div>
            ) : (
              <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto">
                {project.kpis.map((kpi) => (
                  <KpiRow key={kpi.id} kpi={kpi} />
                ))}
              </ul>
            )}
          </GridCard>
        </div>
      </div>

      <Suspense fallback={<MachinesSectionSkeleton />}>
        <StreamedMachinesSection
          machinesPromise={machinesPromise}
          projectNumber={project.projectNumber}
          viewer={viewer}
        />
      </Suspense>
    </div>
  );
}

/**
 * The edit button on a box: pencil only, in the same outline style as the
 * "Rediger prosjekt" button. The label is read by screen readers and shown on hover.
 */
function EditIconButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className={secondaryIconButtonClass}>
      <IconPencil className="h-4 w-4" />
    </button>
  );
}

function StreamedMachinesSection({
  machinesPromise,
  projectNumber,
  viewer,
}: {
  machinesPromise: Promise<ProjectMachinesResult>;
  projectNumber: string;
  viewer: Viewer;
}) {
  const machines = use(machinesPromise);
  return (
    <ProjectMachinesSection
      machines={machines.machines}
      error={machines.error}
      projectNumber={projectNumber}
      viewer={viewer}
    />
  );
}

function ProgressBar({ percent, className }: { percent: number; className: string }) {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <span className="block h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
      <span className={`block h-full rounded-full ${className}`} style={{ width: `${clamped}%` }} />
    </span>
  );
}

type Kpi = ProjectWorkspace["kpis"][number];

const KPI_TONE: Record<Kpi["status"], GridTone> = {
  OK: "emerald",
  WARNING: "amber",
  BREACH: "red",
  DATA_MISSING: "slate",
};

/** One contract goal: what it is, where it stands, and the measured value against the limit. */
function KpiRow({ kpi }: { kpi: Kpi }) {
  const direction = KPI_METRIC_OPTIONS.find((option) => option.value === kpi.metric)?.direction ?? "MAX";
  const hasData = kpi.status !== "DATA_MISSING" && kpi.currentValue !== null;
  const ratio =
    hasData && kpi.targetValue > 0 ? (kpi.currentValue as number) / kpi.targetValue : null;
  const percent = ratio === null ? 0 : Math.min(100, ratio * 100);
  const tone = KPI_TONE[kpi.status];

  return (
    // The coloured edge is the same status marker as at the start of a table row.
    <li className="px-5 py-3" style={{ boxShadow: `inset 3px 0 0 ${GRID_TONES[tone].accent}` }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-[13px] font-semibold text-slate-900">{kpi.label}</div>
          <div className="truncate text-xs text-slate-500">
            {KPI_METRIC_LABELS[kpi.metric] ?? kpi.metric}
            {kpi.contractRef ? ` · ${kpi.contractRef}` : ""}
          </div>
        </div>
        <GridPill tone={tone}>{kpi.statusLabel}</GridPill>
      </div>

      <div className="mt-2 flex items-baseline gap-1.5">
        <span className="text-xl font-semibold leading-7 tracking-tight tabular-nums text-slate-900">
          {hasData ? formatNumber(kpi.currentValue as number) : "–"}
        </span>
        <span className="text-xs tabular-nums text-slate-500">
          / {formatNumber(kpi.targetValue)} {kpi.unit}
        </span>
      </div>

      <div className="mt-1.5 flex items-center gap-3">
        <span className="min-w-0 flex-1">
          <ProgressBar percent={percent} className={GRID_TONES[tone].bar} />
        </span>
        <span className="shrink-0 text-xs tabular-nums text-slate-500">
          {!hasData
            ? "Ingen måledata ennå"
            : direction === "MAX"
              ? `${formatNumber(percent)} % av grensen brukt`
              : `${formatNumber(percent)} % av minstekravet nådd`}
        </span>
      </div>
    </li>
  );
}

function computeTimeline(startDate: string | null, endDate: string | null) {
  const start = startDate ? new Date(startDate) : null;
  const end = endDate ? new Date(endDate) : null;
  const validStart = start && !Number.isNaN(start.getTime()) ? start : null;
  const validEnd = end && !Number.isNaN(end.getTime()) ? end : null;
  const now = new Date();
  const dayMs = 24 * 60 * 60 * 1000;

  if (validStart && validEnd && validEnd.getTime() > validStart.getTime()) {
    const total = validEnd.getTime() - validStart.getTime();
    const elapsed = now.getTime() - validStart.getTime();
    const percent = Math.max(0, Math.min(100, (elapsed / total) * 100));
    const daysLeft = Math.ceil((validEnd.getTime() - now.getTime()) / dayMs);
    const totalDays = Math.round(total / dayMs);

    if (now.getTime() < validStart.getTime()) {
      const daysUntil = Math.ceil((validStart.getTime() - now.getTime()) / dayMs);
      return {
        percent,
        headline: `Starter om ${daysUntil} ${daysUntil === 1 ? "dag" : "dager"}`,
        detail: `${formatPeriod(startDate, endDate)} · ${totalDays} dager`,
      };
    }
    if (daysLeft < 0) {
      return {
        percent,
        headline: "Periode utløpt",
        detail: `Sluttfrist ${formatDate(endDate, { showTime: false }) ?? "-"} · ${Math.abs(daysLeft)} dager siden`,
      };
    }
    return {
      percent,
      headline: `${Math.round(percent)} % av perioden`,
      detail: `${daysLeft} ${daysLeft === 1 ? "dag" : "dager"} igjen til ${formatDate(endDate, { showTime: false }) ?? "-"}`,
    };
  }

  if (validStart || validEnd) {
    return {
      percent: null,
      headline: validStart ? "Pågår" : "Frist satt",
      detail: formatPeriod(startDate, endDate),
    };
  }

  return { percent: null, headline: "Ikke planlagt", detail: "Oppstart og sluttfrist er ikke satt" };
}

function ProjectMapTab({
  project,
  canEdit,
  fallbackCenterPromise,
  machinePositionsPromise,
}: {
  project: ProjectWorkspace;
  canEdit: boolean;
  fallbackCenterPromise: Promise<MapCenter | null>;
  machinePositionsPromise: Promise<ProjectMachinePosition[]>;
}) {
  // The zones are shown read-only until the user switches edit mode on.
  const [editing, setEditing] = useState(false);
  const stopEditing = useCallback(() => setEditing(false), []);
  // Set by the zones editor: leaves edit mode, asking first if there are unsaved changes.
  const cancelEditingRef = useRef<(() => void) | null>(null);

  // The machines come from the slow rental lookup. The map does not wait for
  // them; they are added when they arrive.
  // null until they have arrived, so nothing claims "0 maskiner" while still loading.
  const [machines, setMachines] = useState<ProjectMachinePosition[] | null>(null);
  useEffect(() => {
    let current = true;
    machinePositionsPromise.then(
      (positions) => {
        if (current) setMachines(positions);
      },
      () => {},
    );
    return () => {
      current = false;
    };
  }, [machinePositionsPromise]);

  return (
    <GridCard>
      <GridCardHeader
        title="Anleggskart"
        description={[
          formatAddressInline(project) !== "-" ? formatAddressInline(project) : null,
          machines === null ? null : countLabel(machines.length, "maskin", "maskiner"),
          countLabel(project.zones.length, "sone", "soner"),
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        {!canEdit ? null : editing ? (
          <button
            type="button"
            onClick={() => cancelEditingRef.current?.()}
            className={destructiveOutlineButtonSmallClass}
          >
            <IconX className="h-4 w-4" />
            Avbryt redigering
          </button>
        ) : (
          <button type="button" onClick={() => setEditing(true)} className={secondaryButtonSmallClass}>
            <IconPencil className="h-4 w-4" />
            Rediger soner
          </button>
        )}
      </GridCardHeader>
      <div className="p-5">
        {project.zones.length > 0 ? (
          <ProjectZonesEditor
            key={project.id}
            projectId={project.id}
            initialZones={project.zones}
            canEdit={canEdit}
            editing={editing}
            onStopEditing={stopEditing}
            cancelEditingRef={cancelEditingRef}
            machines={machines}
            fallbackCenter={null}
          />
        ) : (
          // Without zones the map starts on the project's machines, which come
          // from the streamed rental lookup.
          <Suspense fallback={<MapAreaSkeleton />}>
            <ZonesEditorWithFallbackCenter
              project={project}
              canEdit={canEdit}
              editing={editing}
              onStopEditing={stopEditing}
              cancelEditingRef={cancelEditingRef}
              machines={machines}
              fallbackCenterPromise={fallbackCenterPromise}
            />
          </Suspense>
        )}
      </div>
    </GridCard>
  );
}

function ZonesEditorWithFallbackCenter({
  project,
  canEdit,
  editing,
  onStopEditing,
  cancelEditingRef,
  machines,
  fallbackCenterPromise,
}: {
  project: ProjectWorkspace;
  canEdit: boolean;
  editing: boolean;
  onStopEditing: () => void;
  cancelEditingRef: React.MutableRefObject<(() => void) | null>;
  machines: ProjectMachinePosition[] | null;
  fallbackCenterPromise: Promise<MapCenter | null>;
}) {
  const fallbackCenter = use(fallbackCenterPromise);
  return (
    <ProjectZonesEditor
      key={project.id}
      projectId={project.id}
      initialZones={project.zones}
      canEdit={canEdit}
      editing={editing}
      onStopEditing={onStopEditing}
      cancelEditingRef={cancelEditingRef}
      machines={machines}
      fallbackCenter={fallbackCenter}
    />
  );
}

/** Stands in for the map while its starting point is being worked out: a grey block of the map's size. */
function MapAreaSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Laster kart"
      className="h-[480px] w-full rounded-lg border border-slate-200 bg-slate-100"
    />
  );
}

type MassType = ProjectWorkspace["massTypes"][number];

const MASS_COLUMNS: GridColumn<MassType>[] = [
  {
    id: "name",
    header: "Massetype",
    sortValue: (massType) => massType.name,
    cell: (massType) => <span className="font-medium text-slate-900">{massType.name}</span>,
  },
  {
    id: "unit",
    header: "Enhet",
    sortValue: (massType) => massType.unit,
    cell: (massType) => massType.unit,
  },
  {
    id: "tonnPerM3",
    header: "Tonn/m3",
    align: "right",
    sortValue: (massType) => massType.tonnPerM3,
    cell: (massType) => formatNumber(massType.tonnPerM3),
  },
  {
    id: "plannedIn",
    header: "Plan inn",
    align: "right",
    sortValue: (massType) => massType.plannedIn,
    cell: (massType) => formatNumber(massType.plannedIn),
  },
  {
    id: "plannedOut",
    header: "Plan ut",
    align: "right",
    sortValue: (massType) => massType.plannedOut,
    cell: (massType) => formatNumber(massType.plannedOut),
  },
];

function ProjectMassesTab({
  project,
  canEdit,
  onEdit,
}: {
  project: ProjectWorkspace;
  canEdit: boolean;
  onEdit: (target: EditTarget) => void;
}) {
  return (
    <GridCard>
      <GridCardHeader title="Masse & lasslister" count={project.massTypes.length}>
        {canEdit ? <EditIconButton label="Rediger masseplan" onClick={() => onEdit("masses")} /> : null}
      </GridCardHeader>
      <DataGrid
        embedded
        rows={project.massTypes}
        columns={MASS_COLUMNS}
        getRowId={(massType) => massType.id}
        emptyMessage="Ingen massetyper valgt."
        rowNoun="massetyper"
      />
    </GridCard>
  );
}

function ProjectDocumentsTab({
  projectId,
  canEdit,
}: {
  projectId: string;
  canEdit: boolean;
}) {
  return <ProjectDocumentsPanel projectId={projectId} canEdit={canEdit} />;
}

/** "1 maskin", "3 maskiner", "0 soner". */
function countLabel(count: number, singular: string, plural: string) {
  return `${count} ${count === 1 ? singular : plural}`;
}

function formatAddressInline(project: ProjectWorkspace) {
  const cityLine = [project.postalCode, project.city].filter(Boolean).join(" ");
  return [project.addressLine, cityLine].filter(Boolean).join(", ") || "-";
}

function formatPeriod(startDate: string | null, endDate: string | null) {
  const start = formatDate(startDate, { showTime: false }) ?? "-";
  const end = formatDate(endDate, { showTime: false }) ?? "-";
  return `${start} til ${end}`;
}

function formatCurrency(value: number | null) {
  if (value === null) return "-";
  return new Intl.NumberFormat("nb-NO", {
    style: "currency",
    currency: "NOK",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("nb-NO", { maximumFractionDigits: 2 }).format(value);
}
