// What the Kart tab draws on top of the basemap, described as data: the sources
// and layers for machines, zones and a machine's track, as a function of what
// the page is showing. Two things are done with that description:
//
//   - composeStyle() puts it into a basemap style, every time a style is loaded
//     (the first one, and again whenever another basemap is chosen).
//     Our layers are part of the style from its first frame, so nothing has to
//     be re-added afterwards.
//   - syncOverlay() applies it to the running map and changes only what differs
//     from last time: new data, a hidden layer, a new selection.
//
// Only types are imported from the map library, so this file can be tested
// without a browser.

import type { FeatureCollection, Point } from "geojson";
import type {
  FilterSpecification,
  GeoJSONSource,
  GeoJSONSourceSpecification,
  LayerSpecification,
  Map as MapLibreMap,
  StyleSpecification,
} from "maplibre-gl";
import type { MapTheme } from "@/lib/map-style";
import type { HistoryTrack, MachinePoints, SitePoints, ZoneAreas, ZoneLabels } from "./kart-data";

export const SOURCE = {
  machines: "kart-machines",
  zones: "kart-zones",
  zoneLabels: "kart-zone-labels",
  sites: "kart-sites",
  selection: "kart-selection",
  history: "kart-history",
} as const;

export const LAYER = {
  zoneFill: "kart-zone-fill",
  zoneLine: "kart-zone-line",
  site: "kart-site",
  historyLine: "kart-history-line",
  clusters: "kart-clusters",
  machine: "kart-machine",
  selection: "kart-selection",
  historyPoint: "kart-history-point",
  historySelected: "kart-history-selected",
  historySelectedDot: "kart-history-selected-dot",
  zoneLabel: "kart-zone-label",
  siteLabel: "kart-site-label",
  clusterCount: "kart-cluster-count",
  machineLabel: "kart-machine-label",
} as const;

/** What the overlay is built from. */
export type OverlayState = {
  theme: MapTheme;
  showMachines: boolean;
  showZones: boolean;
  machines: MachinePoints;
  zones: ZoneAreas;
  zoneLabels: ZoneLabels;
  /** One marker per project, standing in for its zones while they are too small to see. */
  sites: SitePoints;
  selection: FeatureCollection<Point, { id: string }>;
  history: HistoryTrack;
  /** The colour of the track: the machine's own colour. */
  historyColor: string;
  /** The font of the basemap's labels; ours use the same one. */
  textFont: string[] | undefined;
};

export type Overlay = {
  sources: Record<string, GeoJSONSourceSpecification>;
  layers: LayerSpecification[];
};

const SELECTED_GREEN = "#22c55e";
const SELECTION_BLUE = "#1d4ed8";
/** The circle for 25 machines or more, in pixels. */
const LARGEST_CLUSTER_RADIUS = 24;
/** A project's marker reaches this far outside the largest cluster. */
const SITE_RADIUS = LARGEST_CLUSTER_RADIUS + 7;
const SITE_LABEL_SIZE = 11;

export function buildOverlay(state: OverlayState): Overlay {
  const dark = state.theme === "dark";
  const text = {
    "text-color": dark ? "#f8fafc" : "#0f172a",
    "text-halo-color": dark ? "rgba(2, 6, 23, 0.85)" : "#ffffff",
    "text-halo-width": dark ? 2 : 1.5,
  };
  const font = state.textFont ? { "text-font": state.textFont } : {};
  const machines = state.showMachines ? "visible" : "none";
  const zones = state.showZones ? "visible" : "none";
  // A project is drawn as one marker until the map is zoomed in far enough for
  // its zones to be seen; from then on the zones carry their own names. In a
  // filter the zoom level counts in whole steps, so the two swap at a whole level.
  const whileZonesAreSmall: FilterSpecification = [">", ["get", "switchZoom"], ["zoom"]];
  const onceZonesAreLarge: FilterSpecification = ["<=", ["get", "switchZoom"], ["zoom"]];

  return {
    sources: {
      [SOURCE.zones]: { type: "geojson", data: state.zones },
      [SOURCE.zoneLabels]: { type: "geojson", data: state.zoneLabels },
      [SOURCE.sites]: { type: "geojson", data: state.sites },
      [SOURCE.history]: { type: "geojson", data: state.history },
      // Machines close to each other are drawn as one circle with a count until the map is zoomed in.
      [SOURCE.machines]: {
        type: "geojson",
        data: state.machines,
        cluster: true,
        clusterRadius: 50,
        clusterMaxZoom: 12,
      },
      [SOURCE.selection]: { type: "geojson", data: state.selection },
    },
    // In drawing order: areas at the bottom, then lines and points, text on top.
    layers: [
      {
        id: LAYER.zoneFill,
        type: "fill",
        source: SOURCE.zones,
        layout: { visibility: zones },
        paint: {
          "fill-color": ["get", "color"],
          "fill-opacity": ["case", ["==", ["get", "selected"], true], 0.34, dark ? 0.26 : 0.18],
        },
      },
      {
        id: LAYER.zoneLine,
        type: "line",
        source: SOURCE.zones,
        layout: { visibility: zones, "line-join": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": ["case", ["==", ["get", "selected"], true], 3.5, 2],
        },
      },
      // The project marker: a bubble in the zone's colour. Machines stand where
      // the projects are, so it is larger than the largest cluster of machines
      // and shows as a ring around one that lies on top of it.
      {
        id: LAYER.site,
        type: "circle",
        source: SOURCE.sites,
        filter: whileZonesAreSmall,
        layout: { visibility: zones },
        paint: {
          "circle-radius": SITE_RADIUS,
          "circle-color": ["get", "color"],
          "circle-opacity": dark ? 0.28 : 0.18,
          "circle-stroke-color": ["get", "color"],
          "circle-stroke-width": 2,
        },
      },
      {
        id: LAYER.historyLine,
        type: "line",
        source: SOURCE.history,
        filter: ["==", ["get", "kind"], "line"],
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": state.historyColor, "line-width": 3, "line-opacity": 0.75 },
      },
      {
        id: LAYER.clusters,
        type: "circle",
        source: SOURCE.machines,
        filter: ["has", "point_count"],
        layout: { visibility: machines },
        paint: {
          "circle-color": ["step", ["get", "point_count"], "#e2e8f0", 10, "#94a3b8", 25, "#475569"],
          "circle-radius": ["step", ["get", "point_count"], 14, 10, 18, 25, LARGEST_CLUSTER_RADIUS],
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 1.5,
        },
      },
      {
        id: LAYER.machine,
        type: "circle",
        source: SOURCE.machines,
        filter: ["!", ["has", "point_count"]],
        layout: { visibility: machines },
        paint: {
          "circle-color": ["get", "color"],
          "circle-radius": 6,
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 1.5,
        },
      },
      {
        id: LAYER.selection,
        type: "circle",
        source: SOURCE.selection,
        layout: { visibility: machines },
        paint: {
          "circle-radius": 12,
          "circle-color": "rgba(29, 78, 216, 0.16)",
          "circle-stroke-color": SELECTION_BLUE,
          "circle-stroke-width": 2,
        },
      },
      {
        id: LAYER.historyPoint,
        type: "circle",
        source: SOURCE.history,
        filter: ["==", ["get", "kind"], "point"],
        paint: {
          // The newest position is filled; the earlier ones are rings.
          "circle-color": ["case", ["==", ["get", "current"], true], state.historyColor, "#ffffff"],
          "circle-radius": 4,
          "circle-stroke-color": state.historyColor,
          "circle-stroke-width": 2,
        },
      },
      {
        id: LAYER.historySelected,
        type: "circle",
        source: SOURCE.history,
        filter: ["all", ["==", ["get", "kind"], "point"], ["==", ["get", "selected"], true]],
        paint: {
          "circle-radius": 8,
          "circle-color": "rgba(34, 197, 94, 0.18)",
          "circle-stroke-color": SELECTED_GREEN,
          "circle-stroke-width": 2,
        },
      },
      {
        id: LAYER.historySelectedDot,
        type: "circle",
        source: SOURCE.history,
        filter: ["all", ["==", ["get", "kind"], "point"], ["==", ["get", "selected"], true]],
        paint: { "circle-radius": 2.5, "circle-color": SELECTED_GREEN },
      },
      {
        id: LAYER.zoneLabel,
        type: "symbol",
        source: SOURCE.zoneLabels,
        filter: onceZonesAreLarge,
        layout: {
          visibility: zones,
          "text-field": ["get", "name"],
          "text-size": 12,
          "text-max-width": 9,
          // The point is on the zone's top edge; the name stands just above it.
          "text-anchor": "bottom",
          "text-offset": [0, -0.4],
          ...font,
        },
        paint: text,
      },
      // The project's name sits above its bubble.
      {
        id: LAYER.siteLabel,
        type: "symbol",
        source: SOURCE.sites,
        filter: whileZonesAreSmall,
        layout: {
          visibility: zones,
          "text-field": ["get", "name"],
          "text-size": SITE_LABEL_SIZE,
          "text-transform": "uppercase",
          "text-letter-spacing": 0.06,
          "text-max-width": 10,
          "text-anchor": "bottom",
          // Clear of the bubble's edge; the offset is counted in text heights.
          "text-offset": [0, -(SITE_RADIUS + 5) / SITE_LABEL_SIZE],
          ...font,
        },
        paint: text,
      },
      {
        id: LAYER.clusterCount,
        type: "symbol",
        source: SOURCE.machines,
        filter: ["has", "point_count"],
        layout: {
          visibility: machines,
          "text-field": ["get", "point_count_abbreviated"],
          "text-size": 12,
          "text-allow-overlap": true,
          ...font,
        },
        // Dark on the two lighter circles, white on the darkest.
        paint: { "text-color": ["step", ["get", "point_count"], "#0f172a", 25, "#ffffff"] },
      },
      {
        id: LAYER.machineLabel,
        type: "symbol",
        source: SOURCE.machines,
        filter: ["!", ["has", "point_count"]],
        layout: {
          visibility: machines,
          "text-field": ["get", "name"],
          "text-size": 11,
          // Under the dot when there is room there; otherwise over or beside it.
          "text-variable-anchor": ["top", "bottom", "left", "right"],
          "text-radial-offset": 0.9,
          "text-justify": "auto",
          ...font,
        },
        paint: text,
      },
    ],
  };
}

// ---------------------------------------------------------------------------
// The basemap: place names, roads and borders can be turned off
// ---------------------------------------------------------------------------

export type BasemapOptions = { labels: boolean; roads: boolean; borders: boolean };

/** A basemap layer that one or more of the switches apply to. */
export type BasemapLayer = {
  id: string;
  label: boolean;
  road: boolean;
  border: boolean;
  /** Hidden by the style itself; never shown by us. */
  hidden: boolean;
};

/** Finds the basemap's text, road and border layers. */
export function classifyBasemap(style: StyleSpecification): BasemapLayer[] {
  const layers: BasemapLayer[] = [];
  for (const layer of style.layers ?? []) {
    const sourceLayer = "source-layer" in layer ? String(layer["source-layer"] ?? "") : "";
    const label = layer.type === "symbol" && layer.layout?.["text-field"] !== undefined;
    const road = /road|transportation/i.test(layer.id) || /road|transportation/i.test(sourceLayer);
    const border = /boundary|border|admin/i.test(layer.id) || /boundary|border|admin/i.test(sourceLayer);
    if (!label && !road && !border) continue;
    layers.push({ id: layer.id, label, road, border, hidden: layer.layout?.visibility === "none" });
  }
  return layers;
}

/**
 * A layer shows only when every switch it falls under is on. A road name is both
 * text and road, so it stays hidden while either of the two is off.
 */
export function isBasemapLayerVisible(layer: BasemapLayer, options: BasemapOptions): boolean {
  return (
    !layer.hidden &&
    (!layer.label || options.labels) &&
    (!layer.road || options.roads) &&
    (!layer.border || options.borders)
  );
}

/** Which of the switches have something to act on in a basemap. An aerial photo has none. */
export function basemapSwitches(layers: BasemapLayer[]): BasemapOptions {
  const has = (kind: "label" | "road" | "border") => layers.some((layer) => layer[kind] && !layer.hidden);
  return { labels: has("label"), roads: has("road"), borders: has("border") };
}

/**
 * The font used by the basemap's own labels. Our labels ask for the same one,
 * so they never request a font the style's server does not have. (For a
 * MapTiler map, whose font server has every font, see mapLabelFont.)
 */
export function basemapTextFont(style: StyleSpecification): string[] | undefined {
  for (const layer of style.layers ?? []) {
    if (layer.type !== "symbol") continue;
    const font: unknown = layer.layout?.["text-font"];
    if (!Array.isArray(font) || font.length === 0) continue;
    if (!font.every((name) => typeof name === "string")) continue;
    // ["get", "font"] and the like are expressions, not font names.
    if (/^[a-z-]+$/.test(font[0])) continue;
    return font;
  }
  return undefined;
}

/** A basemap style with our overlay on top and the switches applied. */
export function composeStyle(
  base: StyleSpecification,
  overlay: Overlay,
  basemap: BasemapLayer[],
  options: BasemapOptions,
): StyleSpecification {
  const visible = new Map(basemap.map((layer) => [layer.id, isBasemapLayerVisible(layer, options)]));
  const ours = new Set(overlay.layers.map((layer) => layer.id));
  const baseLayers = (base.layers ?? [])
    // A style loaded on top of a running map may already hold our layers.
    .filter((layer) => !ours.has(layer.id))
    .map((layer) =>
      visible.has(layer.id)
        ? ({
            ...layer,
            layout: { ...layer.layout, visibility: visible.get(layer.id) ? "visible" : "none" },
          } as LayerSpecification)
        : layer,
    );

  return {
    ...base,
    sources: { ...base.sources, ...overlay.sources },
    layers: [...baseLayers, ...overlay.layers],
  };
}

// ---------------------------------------------------------------------------
// The running map
// ---------------------------------------------------------------------------

/**
 * Brings the running map in line with `next`, touching only what differs from
 * `applied`, the overlay it was last brought in line with (null: unknown, so
 * everything is set again).
 */
export function syncOverlay(map: MapLibreMap, applied: Overlay | null, next: Overlay) {
  for (const [id, spec] of Object.entries(next.sources)) {
    const source = map.getSource(id) as GeoJSONSource | undefined;
    if (!source) {
      map.addSource(id, spec);
    } else if (applied?.sources[id]?.data !== spec.data && typeof spec.data !== "string") {
      source.setData(spec.data);
    }
  }

  for (const layer of next.layers) {
    if (!map.getLayer(layer.id)) {
      map.addLayer(layer);
      continue;
    }
    const before = applied?.layers.find((entry) => entry.id === layer.id);
    for (const [name, value] of changedProps(layer.paint, before?.paint)) {
      map.setPaintProperty(layer.id, name, value);
    }
    for (const [name, value] of changedProps(layer.layout, before?.layout)) {
      map.setLayoutProperty(layer.id, name, value);
    }
    const filter = filterOf(layer);
    if (!before || !sameValue(filter, filterOf(before))) map.setFilter(layer.id, filter ?? null);
  }
}

/** Shows and hides the basemap's text, road and border layers. */
export function syncBasemap(map: MapLibreMap, basemap: BasemapLayer[], options: BasemapOptions) {
  for (const layer of basemap) {
    if (!map.getLayer(layer.id)) continue;
    const wanted = isBasemapLayerVisible(layer, options) ? "visible" : "none";
    if ((map.getLayoutProperty(layer.id, "visibility") ?? "visible") !== wanted) {
      map.setLayoutProperty(layer.id, "visibility", wanted);
    }
  }
}

function filterOf(layer: LayerSpecification | undefined): FilterSpecification | undefined {
  return layer && "filter" in layer ? layer.filter : undefined;
}

function changedProps(next: object | undefined, before: object | undefined): Array<[string, unknown]> {
  const previous = (before ?? {}) as Record<string, unknown>;
  return Object.entries(next ?? {}).filter(([name, value]) => !before || !sameValue(value, previous[name]));
}

function sameValue(a: unknown, b: unknown) {
  return a === b || JSON.stringify(a) === JSON.stringify(b);
}
