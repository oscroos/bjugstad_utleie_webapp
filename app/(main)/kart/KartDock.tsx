"use client";

import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type Ref } from "react";
import Link from "next/link";
import { IconAlertTriangle, IconChevronDown, IconChevronUp, IconRefresh } from "@tabler/icons-react";
import DataGrid, { type GridColumn } from "@/components/DataGrid";
import {
  GridChip,
  GridCount,
  GridMuted,
  GridSearch,
  GridSegments,
  gridLinkClass,
  gridText,
} from "@/components/DataGridParts";
import { secondaryButtonSmallClass, secondaryIconButtonClass } from "@/lib/buttonStyles";
import type { AppError } from "@/lib/errors";
import { formatArea, formatDate } from "@/lib/formatters";
import { KartFilterSkeleton, KartRowsSkeleton } from "./KartLoadingShell";
import { OemLogo, ZoneSwatch } from "./KartParts";
import type { KartMachine, KartZone } from "./kart-data";
import {
  KART_DOCK_BODY_CLASS,
  KART_DOCK_CLASS,
  KART_DOCK_FILTER_CLASS,
  KART_DOCK_FOLD_CLASS,
  KART_DOCK_STRIP_CLASS,
  KART_DOCK_TABS_CLASS,
  kartDockTabClass,
} from "./kart-layout";

// The list docked at the bottom of the map: the machines and the zones, one tab
// each, in the same grid as the rest of the app. Its top edge can be dragged to
// give the list or the map more room.

export type DockTab = "machines" | "zones";
export type MachineView = "all" | "inZone" | "noPosition";
export type ZoneView = "all" | "withMachines" | "empty";

/** One of the two lists: its rows and how they are narrowed down. */
export type DockList<Row, View extends string> = {
  /** The rows left after filter and search. Null while they are being fetched. */
  rows: Row[] | null;
  /** How many there are before filter and search. */
  total: number;
  /** Why the rows could not be fetched. */
  error: AppError | null;
  view: View;
  onViewChange: (view: View) => void;
  viewOptions: Array<{ value: View; label: string; count: number }>;
  search: string;
  onSearchChange: (search: string) => void;
  /** The row of whatever is selected on the map. */
  selectedId: string | null;
  /** Brings a row picked on the map into view. */
  reveal: { rowId: string; seq: number } | null;
};

export type DockLayout = {
  /** The height the user has given the list, in pixels. Null until they do: the page's own height for it. */
  bodyHeight: number | null;
  collapsed: boolean;
};

type KartDockProps = {
  ref?: Ref<HTMLElement>;
  tab: DockTab;
  onTabChange: (tab: DockTab) => void;
  machines: DockList<KartMachine, MachineView>;
  zones: DockList<KartZone, ZoneView>;
  /** These columns are shown only when there is something to put in them. */
  hasAgreements: boolean;
  hasZones: boolean;
  hasSeveralCustomers: boolean;
  layout: DockLayout;
  /** The list's height in pixels while the user has not set one. */
  defaultBodyHeight: number;
  /** The tallest the list may be, so some map is always left. */
  maxBodyHeight: number;
  onLayoutChange: (layout: DockLayout) => void;
  /** True while the top edge is being dragged. */
  onDraggingChange: (dragging: boolean) => void;
  onRetry: () => void;
  /** A click on a row. */
  onMachineClick: (machine: KartMachine) => void;
  onZoneClick: (zone: KartZone) => void;
  /** A click on a zone's chip in the machine list. */
  onZoneChipClick: (zone: KartZone) => void;
  onOpenAgreement: (machine: KartMachine) => void;
  /**
   * On a narrow screen: the card for what is selected. It takes the list's
   * place at the bottom of the page until it is closed, so it does not lie on
   * top of the very thing it is about.
   */
  sheet?: ReactNode;
};

/** The list is never dragged shorter than this; below half of it, it folds away. */
const MIN_BODY_HEIGHT = 120;
const numberFormat = new Intl.NumberFormat("nb-NO");

export default function KartDock({
  ref,
  tab,
  onTabChange,
  machines,
  zones,
  hasAgreements,
  hasZones,
  hasSeveralCustomers,
  layout,
  defaultBodyHeight,
  maxBodyHeight,
  onLayoutChange,
  onDraggingChange,
  onRetry,
  onMachineClick,
  onZoneClick,
  onZoneChipClick,
  onOpenAgreement,
  sheet = null,
}: KartDockProps) {
  // The height while the edge is being dragged; the page hears about it when the drag ends.
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const dragRef = useRef<{ startY: number; startHeight: number; height: number; moved: boolean } | null>(null);

  const ceiling = Math.max(MIN_BODY_HEIGHT, maxBodyHeight);
  const restingHeight = layout.collapsed ? 0 : Math.min(layout.bodyHeight ?? defaultBodyHeight, ceiling);
  const bodyHeight = dragHeight ?? restingHeight;
  // Until the user has set a height, the page's own height for the list applies.
  const ownHeight = dragHeight === null && !layout.collapsed && layout.bodyHeight === null;

  const toggle = () => onLayoutChange({ ...layout, collapsed: !layout.collapsed });

  /** Settles on a height: below half the minimum the list folds away and keeps the height it had. */
  const settle = (height: number) => {
    if (height < MIN_BODY_HEIGHT / 2) onLayoutChange({ ...layout, collapsed: true });
    else onLayoutChange({ bodyHeight: Math.min(Math.max(height, MIN_BODY_HEIGHT), ceiling), collapsed: false });
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { startY: event.clientY, startHeight: restingHeight, height: restingHeight, moved: false };
  };

  /** The height a drag has reached with the pointer at `clientY`. */
  const draggedTo = (drag: { startY: number; startHeight: number }, clientY: number) =>
    Math.min(Math.max(drag.startHeight + (drag.startY - clientY), 0), ceiling);

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (!drag.moved) {
      // A few pixels of play, so a click with an unsteady hand is still a click.
      if (Math.abs(drag.startY - event.clientY) < 4) return;
      drag.moved = true;
      onDraggingChange(true);
    }
    drag.height = draggedTo(drag, event.clientY);
    setDragHeight(drag.height);
  };

  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (!drag.moved) {
      if (event.type === "pointerup") toggle();
      return;
    }
    // Where the pointer was let go is what counts, also when the last move has not been drawn yet.
    settle(event.type === "pointerup" ? draggedTo(drag, event.clientY) : drag.height);
    setDragHeight(null);
    onDraggingChange(false);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 96 : 24;
    if (event.key === "ArrowUp") settle(Math.max(restingHeight + step, MIN_BODY_HEIGHT));
    else if (event.key === "ArrowDown") settle(restingHeight - step < MIN_BODY_HEIGHT ? 0 : restingHeight - step);
    else if (event.key === "Home") settle(ceiling);
    else if (event.key === "End") settle(0);
    else if (event.key === "Enter" || event.key === " ") toggle();
    else return;
    event.preventDefault();
  };

  const list = tab === "machines" ? machines : zones;
  // A list that is being fetched, or could not be, has nothing to narrow down:
  // while it is fetched a placeholder keeps the filter's room, after a failure
  // the room goes to the message.
  const canFilter = list.rows !== null && !list.error;
  const sheetOpen = sheet !== null && sheet !== undefined && sheet !== false;

  return (
    <section
      ref={ref}
      aria-label={sheetOpen ? "Valgt i kartet" : "Maskiner og anleggssoner"}
      // As a sheet the dock is as tall as the card needs, up to a good half of the page.
      className={`${KART_DOCK_CLASS} ${sheetOpen ? "max-h-[60%]" : ""}`}
    >
      {sheet}

      {/* The list stays in place behind the sheet, so it is as it was left when the sheet is closed. */}
      <div className={sheetOpen ? "hidden" : "contents"}>
        {/* The top edge: drag to resize, click to fold the list away or bring it back. */}
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label="Høyden på listen under kartet"
          aria-valuemin={0}
          aria-valuemax={Math.round(ceiling)}
          aria-valuenow={Math.round(bodyHeight)}
          tabIndex={0}
          title="Dra for å endre høyden. Klikk for å skjule eller vise listen."
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onKeyDown={onKeyDown}
          className="group absolute inset-x-0 -top-2 z-[1] flex h-4 cursor-row-resize touch-none items-center justify-center focus:outline-none"
        >
          <span className="h-1 w-10 rounded-full bg-slate-300 transition group-hover:bg-slate-500 group-focus-visible:bg-blue-600" />
        </div>

        <div className={KART_DOCK_STRIP_CLASS}>
          <div role="tablist" aria-label="Liste" className={KART_DOCK_TABS_CLASS}>
            <DockTabButton
              label="Maskiner"
              shown={machines.rows?.length ?? null}
              total={machines.total}
              active={tab === "machines"}
              onClick={() => onTabChange("machines")}
            />
            <DockTabButton
              label="Anleggssoner"
              shown={zones.rows?.length ?? null}
              total={zones.total}
              active={tab === "zones"}
              onClick={() => onTabChange("zones")}
            />
          </div>

          {canFilter ? (
            <div className={KART_DOCK_FILTER_CLASS}>
              {tab === "machines" ? (
                <ListFilter list={machines} label="Filtrer maskiner" searchLabel="Søk i maskiner" placeholder="Søk på maskin, ID, merke..." />
              ) : (
                <ListFilter list={zones} label="Filtrer anleggssoner" searchLabel="Søk i anleggssoner" placeholder="Søk på sone, prosjekt, kunde..." />
              )}
            </div>
          ) : list.error ? null : (
            <KartFilterSkeleton />
          )}

          <button
            type="button"
            onClick={toggle}
            aria-expanded={!layout.collapsed}
            aria-label={layout.collapsed ? "Vis listen" : "Skjul listen"}
            title={layout.collapsed ? "Vis listen" : "Skjul listen"}
            className={`${secondaryIconButtonClass} ${KART_DOCK_FOLD_CLASS}`}
          >
            {layout.collapsed ? <IconChevronUp className="h-4 w-4" /> : <IconChevronDown className="h-4 w-4" />}
          </button>
        </div>

        <div
          role="tabpanel"
          hidden={bodyHeight === 0}
          className={`min-h-0 overflow-hidden ${ownHeight ? KART_DOCK_BODY_CLASS : ""} ${
            dragHeight === null ? "transition-[height] duration-150" : ""
          }`}
          style={ownHeight ? undefined : { height: bodyHeight }}
        >
          {list.error ? (
            <ListError error={list.error} onRetry={onRetry} />
          ) : tab === "machines" ? (
            machines.rows === null ? (
              <KartRowsSkeleton label="Laster maskiner" />
            ) : (
              <MachineGrid
                list={machines}
                rows={machines.rows}
                hasAgreements={hasAgreements}
                hasZones={hasZones}
                onMachineClick={onMachineClick}
                onZoneChipClick={onZoneChipClick}
                onOpenAgreement={onOpenAgreement}
              />
            )
          ) : zones.rows === null ? (
            <KartRowsSkeleton label="Laster anleggssoner" />
          ) : (
            <ZoneGrid list={zones} rows={zones.rows} hasSeveralCustomers={hasSeveralCustomers} onZoneClick={onZoneClick} />
          )}
        </div>
      </div>
    </section>
  );
}

function DockTabButton({
  label,
  shown,
  total,
  active,
  onClick,
}: {
  label: string;
  /** Rows after filter and search. Null while they are being fetched. */
  shown: number | null;
  total: number;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" role="tab" aria-selected={active} onClick={onClick} className={`cursor-pointer ${kartDockTabClass(active)}`}>
      {label}
      {shown !== null ? (
        <span
          className={`rounded px-1 text-[11px] font-semibold tabular-nums ${
            active ? "bg-blue-50 text-blue-700" : "bg-slate-100 text-slate-500"
          }`}
        >
          {/* A filter that is on stays visible here, also while the other tab is open. */}
          {shown === total
            ? numberFormat.format(total)
            : `${numberFormat.format(shown)} av ${numberFormat.format(total)}`}
        </span>
      ) : null}
    </button>
  );
}

function ListFilter<Row, View extends string>({
  list,
  label,
  searchLabel,
  placeholder,
}: {
  list: DockList<Row, View>;
  label: string;
  searchLabel: string;
  placeholder: string;
}) {
  return (
    <>
      <GridSegments label={label} value={list.view} onChange={list.onViewChange} options={list.viewOptions} />
      <GridSearch value={list.search} onChange={list.onSearchChange} placeholder={placeholder} label={searchLabel} />
    </>
  );
}

function ListError({ error, onRetry }: { error: AppError; onRetry: () => void }) {
  return (
    <div role="alert" className="flex h-full items-start gap-3 overflow-auto px-5 py-5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-50 ring-1 ring-inset ring-red-600/20">
        <IconAlertTriangle className="h-4 w-4 text-red-600" />
      </span>
      <div className="min-w-0">
        <h3 className="text-sm font-semibold text-slate-900">{error.title}</h3>
        <p className="mt-0.5 max-w-2xl text-[13px] leading-5 text-slate-600">{error.message}</p>
        <button type="button" onClick={onRetry} className={`${secondaryButtonSmallClass} mt-3`}>
          <IconRefresh className="h-4 w-4" />
          Prøv igjen
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The two grids
// ---------------------------------------------------------------------------

const PAGE_SIZES = [50, 100, 250];

function MachineGrid({
  list,
  rows,
  hasAgreements,
  hasZones,
  onMachineClick,
  onZoneChipClick,
  onOpenAgreement,
}: {
  list: DockList<KartMachine, MachineView>;
  rows: KartMachine[];
  hasAgreements: boolean;
  hasZones: boolean;
  onMachineClick: (machine: KartMachine) => void;
  onZoneChipClick: (zone: KartZone) => void;
  onOpenAgreement: (machine: KartMachine) => void;
}) {
  const columns = useMemo(() => {
    const result: GridColumn<KartMachine>[] = [
      {
        id: "name",
        header: "Maskin",
        sortValue: (machine) => machine.name,
        className: "min-w-[14rem]",
        cell: (machine) => (
          <span className="flex items-center gap-2.5">
            <OemLogo oem={machine.oem} />
            <span className="truncate font-medium text-slate-900" title={machine.name}>
              {machine.name}
            </span>
          </span>
        ),
      },
      {
        id: "id",
        header: "ID",
        sortValue: (machine) => machine.id,
        className: "whitespace-nowrap",
        cell: (machine) => <span className="font-mono text-[12.5px] text-slate-600">{machine.id}</span>,
      },
      {
        id: "oem",
        header: "Merke",
        sortValue: (machine) => machine.oem,
        cell: (machine) => gridText(machine.oem),
      },
      {
        id: "category",
        header: "Kategori",
        sortValue: (machine) => machine.category,
        cell: (machine) => gridText(machine.category),
      },
    ];

    if (hasAgreements) {
      result.push(
        {
          id: "agreement",
          header: "Avtale",
          sortValue: (machine) => machine.agreement?.id,
          className: "whitespace-nowrap",
          cell: (machine) =>
            machine.agreement ? (
              <button
                type="button"
                onClick={(event) => {
                  // The row has its own click: it shows the machine in the map.
                  event.stopPropagation();
                  onOpenAgreement(machine);
                }}
                className={`${gridLinkClass} font-mono text-[12.5px] font-semibold`}
              >
                {machine.agreement.id}
              </button>
            ) : (
              <GridMuted>-</GridMuted>
            ),
        },
        {
          id: "renter",
          header: "Leietaker",
          sortValue: (machine) => machine.renter,
          cell: (machine) => gridText(machine.renter, "block max-w-[16rem] truncate"),
        },
      );
    }

    if (hasZones) {
      result.push({
        id: "zone",
        header: "Anleggssone",
        sortValue: (machine) => machine.zone?.name,
        cell: (machine) => {
          const zone = machine.zone;
          return zone ? <GridChip label={zone.name} onClick={() => onZoneChipClick(zone)} /> : <GridMuted>-</GridMuted>;
        },
      });
    }

    result.push({
      id: "seen",
      header: "Sist sett",
      align: "right",
      sortValue: (machine) => machine.seenAtMs,
      className: "whitespace-nowrap",
      cell: (machine) =>
        machine.position ? (
          (formatDate(machine.seenAt) ?? <GridMuted>Ukjent tidspunkt</GridMuted>)
        ) : (
          <GridMuted>Ingen posisjon</GridMuted>
        ),
    });
    return result;
  }, [hasAgreements, hasZones, onOpenAgreement, onZoneChipClick]);

  return (
    <DataGrid
      fillHeight
      rows={rows}
      columns={columns}
      getRowId={(machine) => machine.id}
      defaultSort={{ columnId: "seen", direction: "desc" }}
      // The same colour as the machine's dot on the map.
      rowAccent={(machine) => machine.color}
      rowClassName={(machine) => (machine.id === list.selectedId ? "bg-blue-50/60" : undefined)}
      onRowClick={onMachineClick}
      resetPageKey={`${list.view}|${list.search}`}
      pageSizeOptions={PAGE_SIZES}
      rowNoun="maskiner"
      reveal={list.reveal}
      emptyMessage={
        list.search.trim()
          ? "Ingen maskiner passer med søket."
          : list.view === "inZone"
            ? "Ingen maskiner står i en anleggssone nå."
            : list.view === "noPosition"
              ? "Alle maskinene har en posisjon."
              : "Ingen maskiner å vise."
      }
    />
  );
}

function ZoneGrid({
  list,
  rows,
  hasSeveralCustomers,
  onZoneClick,
}: {
  list: DockList<KartZone, ZoneView>;
  rows: KartZone[];
  hasSeveralCustomers: boolean;
  onZoneClick: (zone: KartZone) => void;
}) {
  const columns = useMemo(() => {
    const result: GridColumn<KartZone>[] = [
      {
        id: "name",
        header: "Anleggssone",
        sortValue: (zone) => zone.name,
        className: "min-w-[12rem]",
        cell: (zone) => (
          <span className="flex items-center gap-2.5">
            <ZoneSwatch color={zone.color} />
            <span className="truncate font-medium text-slate-900" title={zone.name}>
              {zone.name}
            </span>
          </span>
        ),
      },
      {
        id: "project",
        header: "Prosjekt",
        sortValue: (zone) => zone.projectLabel,
        cell: (zone) => (
          <Link
            href={`/prosjekter/${encodeURIComponent(zone.projectId)}`}
            // The row has its own click: it shows the zone in the map.
            onClick={(event) => event.stopPropagation()}
            title={zone.projectLabel}
            className={`${gridLinkClass} block max-w-[20rem]`}
          >
            {zone.projectLabel}
          </Link>
        ),
      },
    ];

    if (hasSeveralCustomers) {
      result.push({
        id: "customer",
        header: "Kunde",
        sortValue: (zone) => zone.customerName,
        cell: (zone) => gridText(zone.customerName?.trim() || `Kunde ${zone.customerId}`, "block max-w-[16rem] truncate"),
      });
    }

    result.push(
      {
        id: "area",
        header: "Areal",
        align: "right",
        sortValue: (zone) => zone.areaSquareMeters,
        className: "whitespace-nowrap",
        cell: (zone) => formatArea(zone.areaSquareMeters),
      },
      {
        id: "machines",
        header: "Maskiner",
        align: "right",
        sortValue: (zone) => zone.machines.length,
        cell: (zone) => <GridCount value={zone.machines.length} muted={zone.machines.length === 0} />,
      },
    );
    return result;
  }, [hasSeveralCustomers]);

  return (
    <DataGrid
      fillHeight
      rows={rows}
      columns={columns}
      getRowId={(zone) => zone.id}
      // The same colour as the zone on the map.
      rowAccent={(zone) => zone.color}
      rowClassName={(zone) => (zone.id === list.selectedId ? "bg-blue-50/60" : undefined)}
      onRowClick={onZoneClick}
      resetPageKey={`${list.view}|${list.search}`}
      pageSizeOptions={PAGE_SIZES}
      rowNoun="anleggssoner"
      reveal={list.reveal}
      emptyMessage={
        list.search.trim()
          ? "Ingen anleggssoner passer med søket."
          : list.view === "withMachines"
            ? "Ingen anleggssoner har maskiner i seg nå."
            : list.view === "empty"
              ? "Alle anleggssonene har maskiner i seg."
              : "Ingen anleggssoner er tegnet inn på prosjektene dine ennå."
      }
    />
  );
}
