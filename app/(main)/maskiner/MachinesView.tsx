"use client";

import dynamic from "next/dynamic";
import { useMemo, useState, type ReactNode } from "react";
import { GridSegments } from "@/components/DataGridParts";
import { FilterMenu, FilterMenuMulti, FilterReset, FilterRow } from "@/components/FilterMenu";
import { MachinesSkeleton } from "@/components/PageSkeleton";
import MachinesOverview from "./MachinesOverview";
import {
  EMPTY_SCOPE,
  buildOverviewModel,
  inScope,
  isScoped,
  machineOptions,
  osloDay,
  pickedRows,
  scopeOptions,
  type MachineOverviewPayload,
  type OverviewScope,
  type RentalScope,
} from "./machines-data";

// The Maskiner tab. Everyone gets the overview: the list of their machines.
// Those who are shown the dashboard as well start on it, and get a switch
// between the two at the right end of the row of filters.
//
// The filters are the same in both views and are kept here, so a choice of
// customer, project, category or machines holds when the view is changed.

// Its own file, so those who are not shown the dashboard never download its made-up figures or its charts.
const MachinesDashboard = dynamic(() => import("./MachinesDashboard"), {
  loading: () => <MachinesSkeleton />,
});

type ViewKey = "dashboard" | "overview";

type MachinesViewProps = {
  payload: MachineOverviewPayload;
  viewer?: { id?: string | null; role?: string | null };
  /** Whether the viewer is shown the dashboard with example figures. */
  showDashboard: boolean;
};

export default function MachinesView({ payload, viewer, showDashboard }: MachinesViewProps) {
  const model = useMemo(() => buildOverviewModel(payload), [payload]);

  const [view, setView] = useState<ViewKey>(showDashboard ? "dashboard" : "overview");
  // The overview is put on the page the first time it is opened, and stays there.
  const [overviewOpened, setOverviewOpened] = useState(!showDashboard);

  const [scope, setScope] = useState<OverviewScope>(EMPTY_SCOPE);
  // Null: every machine the filters leave. Otherwise the ones that are ticked.
  const [picked, setPicked] = useState<string[] | null>(null);

  const options = useMemo(() => scopeOptions(model, scope), [model, scope]);
  const scopedRows = useMemo(() => model.rows.filter((row) => inScope(row, scope)), [model, scope]);
  const rows = useMemo(() => pickedRows(scopedRows, picked), [picked, scopedRows]);
  const pickable = useMemo(() => machineOptions(scopedRows), [scopedRows]);
  const rowIds = useMemo(() => rows.map((row) => row.machine.id), [rows]);

  /** The machines are picked among those the other filters leave, so the picking starts over when one of them changes. */
  const narrow = (next: OverviewScope) => {
    setScope(next);
    setPicked(null);
  };

  // A filter is offered when it has something to tell apart. With no machines there is nothing to filter.
  const filters: ReactNode[] = [];
  const hasMachines = model.rows.length > 0;
  if (hasMachines && model.hasSeveralRenters) {
    filters.push(
      <FilterMenu
        key="renter"
        label="Leietaker"
        allLabel="Alle leietakere"
        options={options.renters}
        value={scope.renter}
        // A project belongs to one customer, so the choice of project does not survive a change of customer.
        onChange={(renter) => narrow({ ...scope, renter, project: null })}
      />,
    );
  }
  // A machine is on a project through its agreement: without the agreements, no project has machines.
  if (hasMachines && model.hasAgreements && options.projects.length > 0) {
    filters.push(
      <FilterMenu
        key="project"
        label="Prosjekt"
        allLabel="Alle prosjekter"
        options={options.projects}
        value={scope.project}
        onChange={(project) => narrow({ ...scope, project })}
      />,
    );
  }
  if (hasMachines && (options.categories.length > 1 || scope.category !== null)) {
    filters.push(
      <FilterMenu
        key="category"
        label="Kategori"
        allLabel="Alle kategorier"
        options={options.categories}
        value={scope.category}
        onChange={(category) => narrow({ ...scope, category })}
      />,
    );
  }
  // Only someone who sees the whole register has machines that are not on rent.
  if (model.hasUnrented && model.hasAgreements) {
    filters.push(
      <FilterMenu
        key="rental"
        label="Leie"
        allLabel="Alle maskiner"
        options={[
          { value: "rented", label: "Med leieavtale", count: options.rental.rented },
          { value: "unrented", label: "Uten leieavtale", count: options.rental.unrented },
        ]}
        value={scope.rental === "all" ? null : scope.rental}
        onChange={(rental) => narrow({ ...scope, rental: (rental ?? "all") as RentalScope })}
      />,
    );
  }
  if (scopedRows.length > 1 || picked !== null) {
    filters.push(
      <FilterMenuMulti
        key="machines"
        label="Maskiner"
        options={pickable}
        values={rowIds}
        onChange={(values) => setPicked(values.length === scopedRows.length ? null : values)}
      />,
    );
  }

  const scoped = isScoped(scope) || picked !== null;
  // While the list is looked at, the dashboard behind it keeps the machines it had: the list does not wait for figures nobody sees.
  const dashboardRows = useHeld(rows, view === "dashboard");

  const viewSwitch = showDashboard ? (
    <GridSegments<ViewKey>
      label="Visning"
      value={view}
      onChange={(next) => {
        setView(next);
        if (next === "overview") setOverviewOpened(true);
      }}
      options={[
        { value: "dashboard", label: "Dashboard" },
        { value: "overview", label: "Oversikt" },
      ]}
    />
  ) : null;

  /** The row of filters at the top of a view. `extra` is what only that view can be narrowed down by. */
  const filterRow = (extra?: ReactNode) =>
    filters.length > 0 || extra || viewSwitch ? (
      <FilterRow aside={viewSwitch}>
        {filters}
        {extra}
        {scoped ? (
          <FilterReset
            onClick={() => {
              setScope(EMPTY_SCOPE);
              setPicked(null);
            }}
          />
        ) : null}
      </FilterRow>
    ) : null;

  const overview = (
    <MachinesOverview
      payload={payload}
      model={model}
      rows={rows}
      scoped={scoped}
      scopeKey={`${scope.renter}|${scope.project}|${scope.category}|${scope.rental}|${picked === null ? "" : picked.length}`}
      filterRow={filterRow()}
      viewer={viewer}
    />
  );

  if (!showDashboard) return overview;

  // Both views stay on the page, one of them hidden, so each keeps what was chosen in it while the other is looked at.
  return (
    <>
      <div hidden={view !== "dashboard"}>
        <MachinesDashboard rows={dashboardRows} today={osloDay(new Date(payload.fetchedAt))} filterRow={filterRow} />
      </div>
      {overviewOpened ? <div hidden={view !== "overview"}>{overview}</div> : null}
    </>
  );
}

/** The value as it is now while `live`, and as it was when that ended while not. */
function useHeld<T>(value: T, live: boolean): T {
  const [held, setHeld] = useState(value);
  if (live && held !== value) setHeld(value);
  return live ? value : held;
}
