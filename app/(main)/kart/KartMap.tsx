"use client";

import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import maplibregl from "maplibre-gl";
import type { GeoJSONSource, MapGeoJSONFeature, PointLike, StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import type { LngLat, LngLatBox } from "@/lib/geo";
import { foldMapAttribution, mapLabelFont, NORWAY_OVERVIEW, type MapTheme } from "@/lib/map-style";
import type { MachinePositionHistoryEntry } from "@/types/machines";
import {
  EMPTY_FEATURES,
  historyTrack,
  machinePoints,
  selectionPoint,
  sitePoints,
  zoneAreas,
  zoneLabels,
  type KartMachine,
  type KartSite,
  type KartZone,
} from "./kart-data";
import {
  basemapSwitches,
  basemapTextFont,
  buildOverlay,
  classifyBasemap,
  composeStyle,
  LAYER,
  SOURCE,
  syncBasemap,
  syncOverlay,
  type BasemapLayer,
  type BasemapOptions,
  type Overlay,
  type OverlayState,
} from "./kart-style";

// The map itself. React decides what is shown (which machines and zones, what
// is selected, which basemap); this component keeps the map library in line
// with that, and reports clicks back.

export type KartMapController = {
  /**
   * Shows the whole box in the part of the map that the list and the info card
   * leave free. `leftInset` says how much the card covers, for a move to
   * something whose card is only just being opened; without it, what the card
   * covers right now counts.
   */
  fit: (box: LngLatBox, options?: { maxZoom?: number; animate?: boolean; leftInset?: number }) => void;
  /** Moves to a point, zooming in to `minZoom` (13 unless given) when the map is further out. */
  focus: (point: LngLat, options?: { minZoom?: number; leftInset?: number }) => void;
  /** Tries to load the basemap again after it failed. */
  reloadBasemap: () => void;
};

/** A machine's track as the map draws it. */
export type KartMapHistory = {
  entries: MachinePositionHistoryEntry[];
  selectedId: string | null;
  /** The newest position, drawn filled. */
  currentId: string | null;
  color: string;
};

type KartMapHandlers = {
  onMachineClick: (machineId: string) => void;
  onZoneClick: (zoneId: string) => void;
  /** A click on a project's marker, shown while its zones are too small to see. */
  onSiteClick: (projectId: string) => void;
  onHistoryPointClick: (historyId: string) => void;
  /** A click on the map where there is nothing of ours. */
  onBackgroundClick: () => void;
  /** Whether the basemap could be loaded. */
  onBasemapError: (failed: boolean) => void;
  /** Which of the switches for place names, roads and borders the loaded basemap has something for. */
  onBasemapSwitches: (available: BasemapOptions) => void;
};

type KartMapProps = KartMapHandlers & {
  /** The address of the basemap's style. */
  styleUrl: string;
  /** Whether that basemap is light or dark. */
  theme: MapTheme;
  /** The basemap's place names, roads and borders, on or off. */
  basemap: BasemapOptions;
  showMachines: boolean;
  showZones: boolean;
  machines: KartMachine[];
  zones: KartZone[];
  /** The zones grouped by project. */
  sites: KartSite[];
  selectedMachine: KartMachine | null;
  selectedZoneId: string | null;
  history: KartMapHistory | null;
  /** How much of the map's bottom the list covers, in pixels. */
  bottomInset: number;
  /** How much of the map's left side the info card covers, in pixels. */
  leftInset: number;
  /** How far down from the map's top the buttons on it reach, in pixels. */
  topInset: number;
  controllerRef: MutableRefObject<KartMapController | null>;
};

type OverlayInputs = Omit<OverlayState, "textFont">;

type Latest = KartMapHandlers & {
  overlay: OverlayInputs;
  basemap: BasemapOptions;
  styleUrl: string;
  bottomInset: number;
  leftInset: number;
  topInset: number;
};

/** What lives as long as the component and is not React state: the map and what it has been told. */
type Runtime = {
  map: maplibregl.Map | null;
  /**
   * Whether a basemap with our layers in it is in place. The map library
   * refuses changes to its layers and sources before that.
   */
  styleReady: boolean;
  /**
   * Whether a basemap has been handed to the map library and its verdict is
   * awaited: it reports the style as loaded, or it objects, which means it has
   * turned the whole style down and shows nothing of it.
   */
  styleChecking: boolean;
  /** The request for the basemap that was asked for last, while it is under way. */
  styleRequest: AbortController | null;
  /** The address of the basemap that was asked for last. */
  styleUrl: string | null;
  /** The overlay the map was last brought in line with. Null: unknown. */
  applied: Overlay | null;
  basemapLayers: BasemapLayer[];
  textFont: string[] | undefined;
  /** A camera move that was asked for before the map existed. */
  pendingCamera: ((map: maplibregl.Map) => void) | null;
  /** The last camera move the page asked for, and when. */
  lastMove: { run: (map: maplibregl.Map) => void; at: number } | null;
  /** How far down the buttons reached when the camera was last looked after. */
  topInset: number;
  /** The props of the latest render, for the handlers that outlive a render. */
  latest: Latest;
};

const MAP_TEXTS = {
  "Map.Title": "Kart",
  "NavigationControl.ZoomIn": "Zoom inn",
  "NavigationControl.ZoomOut": "Zoom ut",
  "GeolocateControl.FindMyLocation": "Finn min posisjon",
  "GeolocateControl.LocationNotAvailable": "Posisjonen er ikke tilgjengelig",
  "AttributionControl.ToggleAttribution": "Vis eller skjul kildehenvisning",
};

/** Layers that react to a click, the one drawn on top first. */
const CLICKABLE_LAYERS = [
  LAYER.historyPoint,
  LAYER.machine,
  LAYER.clusters,
  LAYER.site,
  LAYER.siteLabel,
  LAYER.zoneFill,
];

/** How long a camera move asked for by the page takes, in milliseconds. */
const CAMERA_MOVE_MS = 500;

export default function KartMap({
  styleUrl,
  theme,
  basemap,
  showMachines,
  showZones,
  machines,
  zones,
  sites,
  selectedMachine,
  selectedZoneId,
  history,
  bottomInset,
  leftInset,
  topInset,
  controllerRef,
  onMachineClick,
  onZoneClick,
  onSiteClick,
  onHistoryPointClick,
  onBackgroundClick,
  onBasemapError,
  onBasemapSwitches,
}: KartMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  // Each piece of map data is rebuilt only when what it shows has changed; the
  // map is then handed just the pieces that are new.
  const machineFeatures = useMemo(() => machinePoints(machines), [machines]);
  const zoneFeatures = useMemo(() => zoneAreas(zones, selectedZoneId), [zones, selectedZoneId]);
  const zoneLabelFeatures = useMemo(() => zoneLabels(sites), [sites]);
  const siteFeatures = useMemo(() => sitePoints(sites), [sites]);
  const selectionFeatures = useMemo(() => selectionPoint(selectedMachine), [selectedMachine]);
  const historyFeatures = useMemo(
    () => (history ? historyTrack(history.entries, history.selectedId, history.currentId) : EMPTY_FEATURES),
    [history],
  );
  const historyColor = history?.color ?? "#0f172a";

  const overlay = useMemo<OverlayInputs>(
    () => ({
      theme,
      showMachines,
      showZones,
      machines: machineFeatures,
      zones: zoneFeatures,
      zoneLabels: zoneLabelFeatures,
      sites: siteFeatures,
      selection: selectionFeatures,
      history: historyFeatures,
      historyColor,
    }),
    [
      theme,
      showMachines,
      showZones,
      machineFeatures,
      zoneFeatures,
      zoneLabelFeatures,
      siteFeatures,
      selectionFeatures,
      historyFeatures,
      historyColor,
    ],
  );

  const latest: Latest = {
    overlay,
    basemap,
    styleUrl,
    bottomInset,
    leftInset,
    topInset,
    onMachineClick,
    onZoneClick,
    onSiteClick,
    onHistoryPointClick,
    onBackgroundClick,
    onBasemapError,
    onBasemapSwitches,
  };
  const runtimeRef = useRef<Runtime | null>(null);
  if (!runtimeRef.current) {
    runtimeRef.current = {
      map: null,
      styleReady: false,
      styleChecking: false,
      styleRequest: null,
      styleUrl: null,
      applied: null,
      basemapLayers: [],
      textFont: undefined,
      pendingCamera: null,
      lastMove: null,
      topInset,
      latest,
    };
  }
  const runtime = runtimeRef.current;
  runtime.latest = latest;

  // ---- the map, created once ----
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let map: maplibregl.Map | null = null;
    let stopFoldingAttribution = () => {};
    let hoverFrame = 0;

    const hitsAt = (target: maplibregl.Map, at: PointLike | [PointLike, PointLike], layerIds: string[]) => {
      const layers = layerIds.filter((id) => target.getLayer(id));
      return layers.length ? target.queryRenderedFeatures(at, { layers }) : [];
    };

    const create = () => {
      const created = new maplibregl.Map({
        container,
        center: NORWAY_OVERVIEW.center,
        zoom: NORWAY_OVERVIEW.zoom,
        attributionControl: { compact: true },
        // The map is always seen from straight above, north up.
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        locale: MAP_TEXTS,
      });
      created.touchZoomRotate.disableRotation();
      created.keyboard.disableRotation();
      created.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
      created.addControl(
        new maplibregl.GeolocateControl({
          positionOptions: { enableHighAccuracy: true },
          trackUserLocation: false,
          showAccuracyCircle: false,
        }),
        "top-right",
      );
      created.addControl(new maplibregl.ScaleControl({ maxWidth: 120, unit: "metric" }), "bottom-left");
      // The attribution starts folded into its (i) button, as on a project's Anleggskart.
      stopFoldingAttribution = foldMapAttribution(created);

      map = created;
      runtime.map = created;
      created.setPadding({ top: 0, right: 0, bottom: runtime.latest.bottomInset, left: 0 });
      loadBasemap(runtime);

      created.on("click", (event) => {
        const { x, y } = event.point;
        // A few pixels of slack, so a small dot is easy to hit.
        const near: [PointLike, PointLike] = [
          [x - 5, y - 5],
          [x + 5, y + 5],
        ];
        const handlers = runtime.latest;

        const historyPoint = hitsAt(created, near, [LAYER.historyPoint])[0];
        if (historyPoint) return handlers.onHistoryPointClick(String(historyPoint.properties.historyId));

        const machine = hitsAt(created, near, [LAYER.machine])[0];
        if (machine) return handlers.onMachineClick(String(machine.properties.id));

        // A circle with a count is large enough to hit without the slack, and with
        // it the ring of a project's marker around one would be out of reach.
        const cluster = hitsAt(created, event.point, [LAYER.clusters])[0];
        if (cluster) return void zoomIntoCluster(created, cluster);

        const site = hitsAt(created, event.point, [LAYER.site, LAYER.siteLabel])[0];
        if (site) return handlers.onSiteClick(String(site.properties.projectId));

        const zone = hitsAt(created, event.point, [LAYER.zoneFill])[0];
        if (zone) return handlers.onZoneClick(String(zone.properties.id));

        handlers.onBackgroundClick();
      });

      // A hand over whatever can be clicked. Looked up at most once per frame.
      created.on("mousemove", (event) => {
        if (hoverFrame) return;
        hoverFrame = requestAnimationFrame(() => {
          hoverFrame = 0;
          const clickable = hitsAt(created, event.point, CLICKABLE_LAYERS).length > 0;
          created.getCanvas().style.cursor = clickable ? "pointer" : "";
        });
      });

      // The map library has taken the basemap that loadBasemap handed it.
      created.on("style.load", () => {
        if (!runtime.styleChecking) return;
        runtime.styleChecking = false;
        runtime.styleReady = true;
        runtime.latest.onBasemapError(false);
        // What changed on the page while the basemap was on its way in.
        applyOverlay(runtime);
      });

      created.on("error", (event) => {
        if (runtime.styleChecking) {
          // The map library turned the basemap down with our layers in it, and
          // shows nothing of it.
          runtime.styleChecking = false;
          runtime.applied = null;
          runtime.latest.onBasemapError(true);
          console.warn("Kart: kartgrunnlaget ble avvist:", event.error?.message ?? "ukjent feil");
          return;
        }
        // Mostly a map tile that could not be fetched; the map carries on without it.
        console.warn("Kart:", event.error?.message ?? "ukjent kartfeil");
      });

      const pending = runtime.pendingCamera;
      runtime.pendingCamera = null;
      if (pending) {
        runtime.lastMove = { run: pending, at: performance.now() };
        pending(created);
      }
    };

    // The map is created when its box first has a size. While another tab is
    // being opened the page is kept in the document without one, and a map
    // created then would start out with the wrong dimensions.
    const observer = new ResizeObserver(() => {
      if (map || container.clientWidth === 0 || container.clientHeight === 0) return;
      observer.disconnect();
      create();
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      cancelAnimationFrame(hoverFrame);
      stopFoldingAttribution();
      map?.remove();
      runtime.map = null;
      runtime.styleReady = false;
      runtime.styleChecking = false;
      runtime.styleRequest?.abort();
      runtime.styleRequest = null;
      runtime.styleUrl = null;
      runtime.applied = null;
    };
  }, [runtime]);

  // ---- another basemap ----
  useEffect(() => {
    if (runtime.map && runtime.styleUrl !== styleUrl) loadBasemap(runtime);
  }, [runtime, styleUrl]);

  // ---- everything we draw, and the basemap's switches ----
  useEffect(() => {
    applyOverlay(runtime);
  }, [runtime, overlay, basemap]);

  // ---- the list or the buttons cover more or less of the map ----
  useEffect(() => {
    const topChanged = runtime.topInset !== topInset;
    runtime.topInset = topInset;
    const map = runtime.map;
    if (!map) return;
    const bottomChanged = moveBottomInset(map, bottomInset);
    if (!bottomChanged && !topChanged) return;
    // Telling the map stops a move that is under way. If the page asked for one
    // just now (a selection that also changed what covers the map), it is made
    // again, this time with the right room.
    const last = runtime.lastMove;
    if (last && performance.now() - last.at < CAMERA_MOVE_MS + 300) last.run(map);
  }, [runtime, bottomInset, topInset]);

  // ---- camera moves asked for by the page ----
  useEffect(() => {
    const move = (action: (map: maplibregl.Map) => void) => {
      if (!runtime.map) {
        runtime.pendingCamera = action;
        return;
      }
      runtime.lastMove = { run: action, at: performance.now() };
      action(runtime.map);
    };
    controllerRef.current = {
      fit: (box, options) =>
        move((map) => {
          map.fitBounds(box, {
            padding: fitPaddingOf(map, options?.leftInset ?? runtime.latest.leftInset, runtime.latest.topInset),
            maxZoom: options?.maxZoom ?? 15,
            // Before the map has drawn anything there is nothing to animate from.
            duration: options?.animate === false || !map.loaded() ? 0 : CAMERA_MOVE_MS,
          });
        }),
      focus: (point, options) =>
        move((map) => {
          const wide = map.getContainer().clientWidth > NARROW_MAP_WIDTH;
          const leftInset = options?.leftInset ?? runtime.latest.leftInset;
          map.easeTo({
            center: point,
            zoom: Math.max(map.getZoom(), options?.minZoom ?? 13),
            // Land in the middle of what the info card leaves free.
            offset: [wide ? leftInset / 2 : 0, 0],
            duration: CAMERA_MOVE_MS,
          });
        }),
      reloadBasemap: () => loadBasemap(runtime),
    };
    return () => {
      controllerRef.current = null;
    };
  }, [runtime, controllerRef]);

  return (
    // The map library gives its container a position of its own (relative), so
    // the box that fills the page is a separate one around it.
    <div className="absolute inset-0">
      <div ref={containerRef} className="kart-map app-map h-full w-full" />
    </div>
  );
}

// ---------------------------------------------------------------------------
// The map library, kept in line
// ---------------------------------------------------------------------------

/**
 * Loads the basemap that is chosen. Its style is fetched here, our layers are
 * put into it, and the map library is handed the result to build from nothing.
 * So our layers are there from the basemap's first frame, and the map keeps
 * the basemap it has until the new one has arrived (for good, if it never does).
 *
 * The map library can also fetch a style itself and work it into the one it
 * has. That goes wrong between two of MapTiler's maps that use one name for
 * different things: going from Topo Topographique (v4) to Topo Shiny (v2), the
 * terrain shading never finished loading.
 */
function loadBasemap(runtime: Runtime) {
  const map = runtime.map;
  if (!map) return;

  const url = runtime.latest.styleUrl;
  runtime.styleUrl = url;
  // Only the basemap that was asked for last is of interest.
  runtime.styleRequest?.abort();
  const request = new AbortController();
  runtime.styleRequest = request;

  fetchStyle(url, request.signal).then(
    (base) => {
      if (runtime.styleRequest !== request) return;
      runtime.styleRequest = null;

      const latest = runtime.latest;
      runtime.basemapLayers = classifyBasemap(base);
      runtime.textFont = mapLabelFont(base.glyphs) ?? basemapTextFont(base);
      const overlay = buildOverlay({ ...latest.overlay, textFont: runtime.textFont });
      runtime.applied = overlay;
      // The map library accepts no changes to the style until it reports it as loaded.
      runtime.styleReady = false;
      runtime.styleChecking = true;
      latest.onBasemapSwitches(basemapSwitches(runtime.basemapLayers));
      map.setStyle(composeStyle(base, overlay, runtime.basemapLayers, latest.basemap), { diff: false });
    },
    (error: unknown) => {
      if (runtime.styleRequest !== request) return;
      runtime.styleRequest = null;
      runtime.latest.onBasemapError(true);
      console.warn("Kart: kartgrunnlaget kunne ikke hentes:", error instanceof Error ? error.message : error);
    },
  );
}

/** Fetches a basemap's style. */
async function fetchStyle(url: string, signal: AbortSignal): Promise<StyleSpecification> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as StyleSpecification;
}

/** Brings the running map in line with the latest render. */
function applyOverlay(runtime: Runtime) {
  const { map, latest } = runtime;
  if (!map || !runtime.styleReady) return;

  const next = buildOverlay({ ...latest.overlay, textFont: runtime.textFont });
  try {
    syncOverlay(map, runtime.applied, next);
    syncBasemap(map, runtime.basemapLayers, latest.basemap);
    runtime.applied = next;
  } catch (error) {
    // Not expected while a basemap is in place. The next basemap is composed
    // from the latest render, so nothing is lost.
    runtime.applied = null;
    console.warn("Kart: kunne ikke oppdatere kartlagene", error);
  }
}

/**
 * Tells the map how much of its bottom is covered, without moving the picture:
 * the point that will be in the middle of the free part becomes the centre.
 * Returns whether anything changed.
 */
function moveBottomInset(map: maplibregl.Map, inset: number) {
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  if ((map.getPadding().bottom ?? 0) === inset) return false;

  const padding = { top: 0, right: 0, bottom: inset, left: 0 };
  // Without a size (the page is hidden) there is no picture to keep still.
  if (!width || !height) map.setPadding(padding);
  else map.jumpTo({ center: map.unproject([width / 2, (height - inset) / 2]), padding });
  return true;
}

/** Up to this width the info card is not beside what is shown on the map but under it, as a sheet. */
export const NARROW_MAP_WIDTH = 760;

/**
 * Air around what is fitted in view: clear of the buttons at the top, of the
 * scale at the bottom and, on a wide map, of the info card. With little of the
 * map left free, what is fitted may go under the buttons and the scale; that
 * is better than making it tiny.
 */
function fitPaddingOf(map: maplibregl.Map, leftInset: number, topInset: number) {
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  const freeHeight = height - (map.getPadding().bottom ?? 0);
  const side = width > 480 ? 56 : 24;
  const top = freeHeight - topInset > 200 ? topInset + 20 : 20;
  return {
    top,
    right: side,
    bottom: freeHeight - top > 240 ? 40 : 20,
    left: width > NARROW_MAP_WIDTH ? side + leftInset : side,
  };
}

/** A click on a circle with a count zooms in until the machines in it come apart. */
async function zoomIntoCluster(map: maplibregl.Map, cluster: MapGeoJSONFeature) {
  const source = map.getSource(SOURCE.machines) as GeoJSONSource | undefined;
  const clusterId = Number(cluster.properties.cluster_id);
  if (!source || !Number.isFinite(clusterId) || cluster.geometry.type !== "Point") return;
  try {
    const zoom = await source.getClusterExpansionZoom(clusterId);
    map.easeTo({ center: cluster.geometry.coordinates as [number, number], zoom, duration: 400 });
  } catch {
    // The cluster was regrouped in the meantime.
  }
}
