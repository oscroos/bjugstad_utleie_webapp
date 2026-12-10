"use client";

import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { IconAlertTriangle } from "@tabler/icons-react";
import { matchesSearch, searchTextOf } from "@/components/DataGridParts";
import DialogFlowHost, { type DialogAgreementInput } from "@/components/dialogs/DialogFlowHost";
import { secondaryButtonSmallClass } from "@/lib/buttonStyles";
import { boundsOfPoints } from "@/lib/geo";
import { MAP_DEFAULT_BASEMAP, resolveBasemap, type MapTheme } from "@/lib/map-style";
import type { ProjectZoneOnMap } from "@/lib/projects";
import type {
  MachineAgreementSummary,
  MachineLocationHistory,
  MachinePositionHistoryEntry,
  MapMachinesPayload,
} from "@/types/machines";
import KartControls from "./KartControls";
import KartDock, { type DockLayout, type DockList, type DockTab, type MachineView, type ZoneView } from "./KartDock";
import { HistoryCard, INSPECTOR_WIDTH, MachineCard, ZoneCard } from "./KartInspector";
import KartMap, { NARROW_MAP_WIDTH, type KartMapController, type KartMapHistory } from "./KartMap";
import {
  boundsOfKart,
  buildKartModel,
  DEFAULT_HISTORY_INTERVAL_MS,
  latestHistoryId,
  shownHistory,
  sitesOf,
  type KartHistory,
  type KartLoad,
  type KartMachine,
  type KartZone,
} from "./kart-data";
import { kartDockBodyHeight, KART_ROOT_CLASS } from "./kart-layout";
import type { BasemapOptions } from "./kart-style";

// The Kart tab: every machine the user may see and every zone of the projects
// they have access to, on one map, with the same things as a list docked under
// it. The list's filter and search decide what the map shows; a click in either
// selects the same thing in both, and opens a card about it: on the map, or on
// a narrow screen as a sheet in the list's place.

type Viewer = { id?: string | null; role?: string | null };

export type KartViewProps = {
  /** The machines the user may see. Null while they are being fetched. */
  machines: KartLoad<MapMachinesPayload> | null;
  /** The zones of the projects the user has access to. Null while they are being fetched. */
  zones: KartLoad<ProjectZoneOnMap[]> | null;
  viewer?: Viewer;
  /** Fetches the page's data again, after it failed. */
  onRetry: () => void;
};

type DialogActions = {
  openAgreement: (agreement: DialogAgreementInput) => void;
  openMachine: (
    machine: { id: string; name: string; make: string | null },
    renter?: string | null,
    renterId?: string | number | null,
  ) => Promise<void>;
};

export default function KartView(props: KartViewProps) {
  return (
    <DialogFlowHost viewer={props.viewer}>
      {({ openAgreement, openMachine }) => (
        <KartWorkspace {...props} openAgreement={openAgreement} openMachine={openMachine} />
      )}
    </DialogFlowHost>
  );
}

type Selection = { kind: "machine" | "zone"; id: string } | null;

/** Where a selection comes from decides what follows it: the map moves, or the list does. */
type ShowOptions = {
  /** Move the map to it. */
  focus: boolean;
  /** Bring its row into view in the list. */
  reveal: boolean;
};

/** How much of the map's left side the info card covers: its width and the gap to the edge. */
const INSPECTOR_INSET = INSPECTOR_WIDTH + 12;

function KartWorkspace({ machines, zones, onRetry, openAgreement, openMachine }: KartViewProps & DialogActions) {
  const model = useMemo(
    () => buildKartModel(machines?.ok ? machines.data : null, zones?.ok ? zones.data : null),
    [machines, zones],
  );

  // ---- what the list is narrowed down to; the map shows the same ----
  const [tab, setTab] = useState<DockTab>("machines");
  const [machineView, setMachineView] = useState<MachineView>("all");
  const [zoneView, setZoneView] = useState<ZoneView>("all");
  const [machineSearch, setMachineSearch] = useState("");
  const [zoneSearch, setZoneSearch] = useState("");
  // Typing stays quick: the list and the map catch up when there is time.
  const machineQuery = useDeferredValue(machineSearch);
  const zoneQuery = useDeferredValue(zoneSearch);

  const searchText = useMemo(
    () => ({
      machines: new Map(
        model.machines.map((machine) => [
          machine.id,
          searchTextOf([
            machine.name,
            machine.id,
            machine.oem,
            machine.category,
            machine.agreement?.id,
            machine.renter,
            machine.zone?.name,
            machine.zone?.projectLabel,
          ]),
        ]),
      ),
      zones: new Map(
        model.zones.map((zone) => [zone.id, searchTextOf([zone.name, zone.projectLabel, zone.customerName])]),
      ),
    }),
    [model],
  );

  const shownMachines = useMemo(() => {
    if (machineView === "all" && !machineQuery.trim()) return model.machines;
    return model.machines.filter(
      (machine) =>
        (machineView === "all" || (machineView === "inZone" ? machine.zone !== null : machine.position === null)) &&
        matchesSearch(searchText.machines.get(machine.id) ?? "", machineQuery),
    );
  }, [model, machineView, machineQuery, searchText]);

  const shownZones = useMemo(() => {
    if (zoneView === "all" && !zoneQuery.trim()) return model.zones;
    return model.zones.filter(
      (zone) =>
        (zoneView === "all" || (zoneView === "withMachines") === (zone.machines.length > 0)) &&
        matchesSearch(searchText.zones.get(zone.id) ?? "", zoneQuery),
    );
  }, [model, zoneView, zoneQuery, searchText]);

  const shownSites = useMemo(() => sitesOf(shownZones), [shownZones]);

  const machineViewOptions = useMemo(() => {
    const options: Array<{ value: MachineView; label: string; count: number }> = [
      { value: "all", label: "Alle", count: model.machines.length },
    ];
    if (model.zones.length > 0) {
      options.push({
        value: "inZone",
        label: "I anleggssone",
        count: model.machines.filter((machine) => machine.zone).length,
      });
    }
    options.push({
      value: "noPosition",
      label: "Uten posisjon",
      count: model.machines.filter((machine) => !machine.position).length,
    });
    return options;
  }, [model]);

  const zoneViewOptions = useMemo(() => {
    const withMachines = model.zones.filter((zone) => zone.machines.length > 0).length;
    const options: Array<{ value: ZoneView; label: string; count: number }> = [
      { value: "all", label: "Alle", count: model.zones.length },
      { value: "withMachines", label: "Med maskiner", count: withMachines },
      { value: "empty", label: "Uten maskiner", count: model.zones.length - withMachines },
    ];
    return options;
  }, [model]);

  // ---- what the map draws ----
  const [showMachines, setShowMachines] = useState(true);
  const [showZones, setShowZones] = useState(true);
  // Which kind of basemap is shown, and whether in its light or its dark version.
  const [basemapChoiceId, setBasemapChoiceId] = useState(MAP_DEFAULT_BASEMAP.choiceId);
  const [basemapTone, setBasemapTone] = useState<MapTheme>(MAP_DEFAULT_BASEMAP.tone);
  const shownBasemap = resolveBasemap(basemapChoiceId, basemapTone);
  const [basemap, setBasemap] = useState<BasemapOptions>({ labels: true, roads: true, borders: true });
  // Which of those three the basemap that is shown has something for.
  const [basemapSwitchable, setBasemapSwitchable] = useState<BasemapOptions>({ labels: true, roads: true, borders: true });
  const [basemapFailed, setBasemapFailed] = useState(false);
  const mapController = useRef<KartMapController | null>(null);

  // ---- what is selected ----
  const [selection, setSelection] = useState<Selection>(null);
  const [reveal, setReveal] = useState<{ tab: DockTab; rowId: string; seq: number } | null>(null);
  const revealCount = useRef(0);
  const selectedMachine = selection?.kind === "machine" ? (model.machineById.get(selection.id) ?? null) : null;
  const selectedZone = selection?.kind === "zone" ? (model.zoneById.get(selection.id) ?? null) : null;

  // ---- a machine's recent movements ----
  const [history, setHistory] = useState<KartHistory | null>(null);
  const historyRequest = useRef<AbortController | null>(null);
  /** The machine whose movements are open or being fetched. */
  const historyMachineId = useRef<string | null>(null);
  const openHistory = history && selectedMachine?.id === history.machineId ? history : null;

  const closeHistory = useCallback(() => {
    historyRequest.current?.abort();
    historyRequest.current = null;
    historyMachineId.current = null;
    setHistory(null);
  }, []);

  // A request that is still under way when the page is left has nobody to answer to.
  useEffect(() => () => historyRequest.current?.abort(), []);

  const loadHistory = useCallback(async (machine: KartMachine) => {
    historyRequest.current?.abort();
    const request = new AbortController();
    historyRequest.current = request;
    historyMachineId.current = machine.id;
    const empty: KartHistory = {
      machineId: machine.id,
      status: "loading",
      entries: [],
      truncated: false,
      rangeStart: 0,
      rangeEnd: 0,
      gapMs: DEFAULT_HISTORY_INTERVAL_MS,
      selectedId: null,
    };
    setHistory(empty);

    try {
      const response = await fetch(`/api/machines/${encodeURIComponent(machine.id)}/location-history`, {
        cache: "no-store",
        signal: request.signal,
      });
      if (!response.ok) throw new Error(`Svar ${response.status} fra posisjonshistorikken`);
      const payload = (await response.json()) as Partial<MachineLocationHistory>;
      if (request.signal.aborted) return;

      const entries = payload.history ?? [];
      setHistory({
        ...empty,
        status: entries.length > 0 ? "ready" : "empty",
        entries,
        truncated: payload.truncated === true,
        rangeEnd: Math.max(entries.length - 1, 0),
        selectedId: latestHistoryId(entries),
      });
      const bounds = boundsOfPoints(entries.map((entry): [number, number] => [entry.lng, entry.lat]));
      if (bounds) mapController.current?.fit(bounds, { maxZoom: 15, leftInset: INSPECTOR_INSET });
    } catch (error) {
      // Aborted: another machine was picked, or the card was closed.
      if (request.signal.aborted) return;
      console.error("Kunne ikke hente posisjonshistorikk", error);
      setHistory({ ...empty, status: "error" });
    }
  }, []);

  const historyShown = useMemo(() => (openHistory ? shownHistory(openHistory) : []), [openHistory]);
  const historyEntries = openHistory?.entries;
  const historyCurrentId = useMemo(() => (historyEntries ? latestHistoryId(historyEntries) : null), [historyEntries]);
  const historyReady = openHistory?.status === "ready";
  const historySelectedId = openHistory?.selectedId ?? null;
  const historyColor = selectedMachine?.color;
  const mapHistory = useMemo<KartMapHistory | null>(
    () =>
      historyReady && historyColor
        ? { entries: historyShown, selectedId: historySelectedId, currentId: historyCurrentId, color: historyColor }
        : null,
    [historyReady, historyShown, historySelectedId, historyCurrentId, historyColor],
  );

  // ---- selecting ----
  const showMachine = useCallback(
    (machine: KartMachine, { focus, reveal: revealRow }: ShowOptions) => {
      // The track on the map belongs to one machine; picking another puts it away.
      if (historyMachineId.current !== null && historyMachineId.current !== machine.id) closeHistory();
      setSelection({ kind: "machine", id: machine.id });
      if (revealRow) {
        setTab("machines");
        setReveal({ tab: "machines", rowId: machine.id, seq: ++revealCount.current });
      }
      if (focus && machine.position) {
        setShowMachines(true);
        // The card is only just being opened: the map is told how much it will cover.
        mapController.current?.focus(machine.position, { leftInset: INSPECTOR_INSET });
      }
    },
    [closeHistory],
  );

  const showZone = useCallback(
    (zone: KartZone, { focus, reveal: revealRow }: ShowOptions) => {
      closeHistory();
      setSelection({ kind: "zone", id: zone.id });
      if (revealRow) {
        setTab("zones");
        setReveal({ tab: "zones", rowId: zone.id, seq: ++revealCount.current });
      }
      if (focus) {
        setShowZones(true);
        mapController.current?.fit(zone.bounds, { maxZoom: 17, leftInset: INSPECTOR_INSET });
      }
    },
    [closeHistory],
  );

  const closeCard = useCallback(() => {
    closeHistory();
    setSelection(null);
  }, [closeHistory]);

  // ---- the popups for a machine and an agreement ----
  const dialogs = useRef({ openAgreement, openMachine });
  dialogs.current = { openAgreement, openMachine };

  const openAgreementOf = useCallback((machine: KartMachine) => {
    if (machine.agreement) dialogs.current.openAgreement(toDialogAgreement(machine.agreement, machine.renter));
  }, []);

  const openDetailsOf = useCallback((machine: KartMachine) => {
    void dialogs.current.openMachine(
      { id: machine.id, name: machine.name, make: machine.oem ?? null },
      machine.renter,
      machine.agreement?.customerId ?? null,
    );
  }, []);

  // ---- fitting the map to what is shown ----
  const shownBounds = useMemo(
    () => boundsOfKart(showMachines ? shownMachines : [], showZones ? shownZones : []),
    [showMachines, shownMachines, showZones, shownZones],
  );
  const fitShown = () => {
    if (shownBounds) mapController.current?.fit(shownBounds, { maxZoom: 14 });
  };

  /** After a filter or search: the map goes to what is left in the list that was narrowed down. */
  const fitFiltered = (machinesChanged: boolean, zonesChanged: boolean) => {
    const machinesNarrowed = machinesChanged && (machineView !== "all" || machineQuery.trim() !== "");
    const zonesNarrowed = zonesChanged && (zoneView !== "all" || zoneQuery.trim() !== "");
    const bounds =
      machinesNarrowed || zonesNarrowed
        ? boundsOfKart(
            machinesNarrowed && showMachines ? shownMachines : [],
            zonesNarrowed && showZones ? shownZones : [],
          )
        : // A filter that was taken off again: back to everything.
          shownBounds;
    // Nothing of it is on the map (machines without a position, say): the map stays where it is.
    if (bounds) mapController.current?.fit(bounds, { maxZoom: 14 });
  };
  const fitFilteredRef = useRef(fitFiltered);
  fitFilteredRef.current = fitFiltered;

  // Once, when the machines and the zones have both arrived: start with everything in view.
  const fittedAtStart = useRef(false);
  const loaded = machines !== null && zones !== null;
  useEffect(() => {
    if (fittedAtStart.current || !loaded) return;
    const bounds = boundsOfKart(model.machines, model.zones);
    if (!bounds) return;
    fittedAtStart.current = true;
    mapController.current?.fit(bounds, { maxZoom: 14 });
  }, [loaded, model]);

  // When the filter or the search of a list changes, the map follows what is
  // left in it. Not while typing, and not while a track is being looked at.
  const machineFilter = `${machineView}|${machineQuery}`;
  const zoneFilter = `${zoneView}|${zoneQuery}`;
  const fittedFilters = useRef({ machineFilter, zoneFilter });
  const trackOpen = openHistory !== null;
  useEffect(() => {
    const machinesChanged = fittedFilters.current.machineFilter !== machineFilter;
    const zonesChanged = fittedFilters.current.zoneFilter !== zoneFilter;
    if (!machinesChanged && !zonesChanged) return;
    if (trackOpen) {
      fittedFilters.current = { machineFilter, zoneFilter };
      return;
    }
    const timer = window.setTimeout(() => {
      fittedFilters.current = { machineFilter, zoneFilter };
      fitFilteredRef.current(machinesChanged, zonesChanged);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [machineFilter, zoneFilter, trackOpen]);

  // ---- the list's height, which the map must know about ----
  const rootRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLElement>(null);
  const [dockLayout, setDockLayout] = useState<DockLayout>({ bodyHeight: null, collapsed: false });
  const [dockHeight, setDockHeight] = useState(0);
  const [rootSize, setRootSize] = useState({ width: 0, height: 0 });
  // How far down the buttons on the map reach: one row of them, or more on a narrow screen.
  const controlsRef = useRef<HTMLDivElement>(null);
  const [controlsBottom, setControlsBottom] = useState(0);
  const dragging = useRef(false);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const dock = dockRef.current;
    const controls = controlsRef.current;
    if (!root || !dock || !controls) return;

    let settleTimer = 0;
    let measured = false;
    const measure = () => {
      const { clientWidth: width, clientHeight: height } = root;
      // Without a height the page is hidden (another tab is being opened): keep what was measured.
      if (height === 0) return;
      const dockNow = dock.offsetHeight;
      // The map's own buttons and the info card stay clear of the list as it moves.
      root.style.setProperty("--kart-dock", `${dockNow}px`);
      setRootSize((current) => (current.width === width && current.height === height ? current : { width, height }));
      setControlsBottom(Math.round(controls.getBoundingClientRect().bottom - root.getBoundingClientRect().top));

      // The map itself is told when the list has come to rest: not for every
      // pixel of a drag, nor for every frame of a height that slides into place.
      if (dragging.current) return;
      window.clearTimeout(settleTimer);
      if (measured) settleTimer = window.setTimeout(() => setDockHeight(dock.offsetHeight), 160);
      else setDockHeight(dockNow);
      measured = true;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(root);
    observer.observe(dock);
    observer.observe(controls);
    return () => {
      observer.disconnect();
      window.clearTimeout(settleTimer);
    };
  }, []);

  // On a narrow screen there is no room for the card beside what it is about:
  // it is shown as a sheet at the bottom, where the list is.
  const narrow = rootSize.width > 0 && rootSize.width <= NARROW_MAP_WIDTH;

  const onDraggingChange = useCallback((isDragging: boolean) => {
    dragging.current = isDragging;
    if (!isDragging && dockRef.current) setDockHeight(dockRef.current.offsetHeight);
  }, []);

  // ---- what the list gets ----
  const machineList: DockList<KartMachine, MachineView> = {
    rows: machines === null ? null : shownMachines,
    total: model.machines.length,
    error: machines?.ok === false ? machines.error : null,
    view: machineView,
    onViewChange: setMachineView,
    viewOptions: machineViewOptions,
    search: machineSearch,
    onSearchChange: setMachineSearch,
    selectedId: selectedMachine?.id ?? null,
    reveal: reveal?.tab === "machines" ? reveal : null,
  };
  const zoneList: DockList<KartZone, ZoneView> = {
    rows: zones === null ? null : shownZones,
    total: model.zones.length,
    error: zones?.ok === false ? zones.error : null,
    view: zoneView,
    onViewChange: setZoneView,
    viewOptions: zoneViewOptions,
    search: zoneSearch,
    onSearchChange: setZoneSearch,
    selectedId: selectedZone?.id ?? null,
    reveal: reveal?.tab === "zones" ? reveal : null,
  };

  const onMachineRowClick = useCallback(
    (machine: KartMachine) => showMachine(machine, { focus: true, reveal: false }),
    [showMachine],
  );
  const onZoneRowClick = useCallback(
    (zone: KartZone) => showZone(zone, { focus: true, reveal: false }),
    [showZone],
  );
  // From a zone's chip in the machine list: the map moves and the zone list opens on its row.
  const onZoneChipClick = useCallback(
    (zone: KartZone) => showZone(zone, { focus: true, reveal: true }),
    [showZone],
  );

  const positionedCount = useMemo(
    () => shownMachines.reduce((count, machine) => count + (machine.position ? 1 : 0), 0),
    [shownMachines],
  );
  // A selected machine that the filter has taken off the map gets no ring there.
  const ringedMachine = selectedMachine && shownMachines.includes(selectedMachine) ? selectedMachine : null;
  const cardOpen = selectedMachine !== null || selectedZone !== null;

  const card =
    selectedMachine && openHistory ? (
      <HistoryCard
        sheet={narrow}
        machine={selectedMachine}
        history={openHistory}
        shown={historyShown}
        currentId={historyCurrentId}
        onBack={closeHistory}
        onClose={closeCard}
        onRetry={() => void loadHistory(selectedMachine)}
        onRangeChange={(rangeStart, rangeEnd) =>
          setHistory((current) => (current ? { ...current, rangeStart, rangeEnd } : current))
        }
        onGapChange={(gapMs) => setHistory((current) => (current ? { ...current, gapMs } : current))}
        onSelectEntry={(entry: MachinePositionHistoryEntry) => {
          setHistory((current) => (current ? { ...current, selectedId: entry.id } : current));
          mapController.current?.focus([entry.lng, entry.lat], { minZoom: 14, leftInset: INSPECTOR_INSET });
        }}
      />
    ) : selectedMachine ? (
      <MachineCard
        sheet={narrow}
        machine={selectedMachine}
        canOpenDetails={/^\d+$/.test(selectedMachine.id)}
        onClose={closeCard}
        onFocus={() => showMachine(selectedMachine, { focus: true, reveal: false })}
        onShowHistory={() => void loadHistory(selectedMachine)}
        onOpenDetails={() => openDetailsOf(selectedMachine)}
        onOpenAgreement={() => openAgreementOf(selectedMachine)}
        onSelectZone={(zoneId) => {
          const zone = model.zoneById.get(zoneId);
          if (zone) showZone(zone, { focus: true, reveal: true });
        }}
      />
    ) : selectedZone ? (
      <ZoneCard
        sheet={narrow}
        zone={selectedZone}
        onClose={closeCard}
        onFocus={() => showZone(selectedZone, { focus: true, reveal: false })}
        onSelectMachine={(machineId) => {
          const machine = model.machineById.get(machineId);
          if (machine) showMachine(machine, { focus: true, reveal: true });
        }}
      />
    ) : null;

  return (
    <div ref={rootRef} data-kart-root className={KART_ROOT_CLASS}>
      <h1 className="sr-only">Kart</h1>

      <KartMap
        styleUrl={shownBasemap.styleUrl}
        theme={shownBasemap.theme}
        basemap={basemap}
        showMachines={showMachines}
        showZones={showZones}
        machines={shownMachines}
        zones={shownZones}
        sites={shownSites}
        selectedMachine={ringedMachine}
        selectedZoneId={selectedZone?.id ?? null}
        history={mapHistory}
        bottomInset={dockHeight}
        leftInset={cardOpen && !narrow ? INSPECTOR_INSET : 0}
        topInset={controlsBottom}
        controllerRef={mapController}
        onMachineClick={(machineId) => {
          const machine = model.machineById.get(machineId);
          if (machine) showMachine(machine, { focus: false, reveal: true });
        }}
        onZoneClick={(zoneId) => {
          const zone = model.zoneById.get(zoneId);
          if (zone) showZone(zone, { focus: false, reveal: true });
        }}
        onSiteClick={(projectId) => {
          const site = shownSites.find((entry) => entry.projectId === projectId);
          if (site) mapController.current?.fit(site.bounds, { maxZoom: 17 });
        }}
        onHistoryPointClick={(historyId) => {
          setHistory((current) => (current ? { ...current, selectedId: historyId } : current));
        }}
        onBackgroundClick={() => {
          // A stray click next to the track should not put the track away.
          if (!trackOpen) setSelection(null);
        }}
        onBasemapError={setBasemapFailed}
        onBasemapSwitches={(available) =>
          setBasemapSwitchable((current) =>
            current.labels === available.labels && current.roads === available.roads && current.borders === available.borders
              ? current
              : available,
          )
        }
      />

      {/* On top of the map, in the part of it that the list leaves free: the buttons, and under them the
          card. They end above the map's scale, which is in the corner under them. Only the menu of the
          "Kartvisning" button reaches further down, and it opens on top of the list: hence above it (z-20). */}
      <div
        className="pointer-events-none absolute left-3 right-14 top-3 z-30 flex flex-col items-start gap-2"
        style={{ bottom: "calc(var(--kart-dock, 0px) + 2.75rem)" }}
      >
        <div ref={controlsRef} className="flex max-w-full flex-col items-start gap-2">
          <KartControls
            showMachines={showMachines}
            showZones={showZones}
            onShowMachinesChange={setShowMachines}
            onShowZonesChange={setShowZones}
            machineCount={machines === null ? null : positionedCount}
            zoneCount={zones === null ? null : shownZones.length}
            basemapChoiceId={basemapChoiceId}
            onBasemapChoiceChange={setBasemapChoiceId}
            basemapTone={basemapTone}
            onBasemapToneChange={setBasemapTone}
            basemap={basemap}
            onBasemapChange={setBasemap}
            basemapSwitchable={basemapSwitchable}
            onFitAll={fitShown}
            canFitAll={shownBounds !== null}
          />

          {basemapFailed ? (
            <div
              role="alert"
              className="pointer-events-auto flex max-w-full flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 shadow-sm"
            >
              <IconAlertTriangle className="h-4 w-4 shrink-0" />
              Kartgrunnlaget kunne ikke lastes.
              <button
                type="button"
                onClick={() => mapController.current?.reloadBasemap()}
                className={secondaryButtonSmallClass}
              >
                Prøv igjen
              </button>
            </div>
          ) : null}
        </div>

        {narrow ? null : card}
      </div>

      <KartDock
        ref={dockRef}
        tab={tab}
        onTabChange={(next) => {
          setTab(next);
          // An earlier "bring this row into view" does not apply to a list opened by hand.
          setReveal(null);
        }}
        machines={machineList}
        zones={zoneList}
        hasAgreements={model.hasAgreements}
        hasZones={model.zones.length > 0}
        hasSeveralCustomers={model.hasSeveralCustomers}
        layout={dockLayout}
        defaultBodyHeight={kartDockBodyHeight(rootSize.height)}
        // Some map is always left above the list.
        maxBodyHeight={Math.max(160, rootSize.height - 220)}
        onLayoutChange={setDockLayout}
        onDraggingChange={onDraggingChange}
        onRetry={onRetry}
        onMachineClick={onMachineRowClick}
        onZoneClick={onZoneRowClick}
        onZoneChipClick={onZoneChipClick}
        onOpenAgreement={openAgreementOf}
        sheet={narrow ? card : null}
      />
    </div>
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
