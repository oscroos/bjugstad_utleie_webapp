import { describe, expect, it, vi } from "vitest";
import type { Map as MapLibreMap, StyleSpecification } from "maplibre-gl";
import { EMPTY_FEATURES, type MachinePoints } from "@/app/(main)/kart/kart-data";
import {
  basemapSwitches,
  basemapTextFont,
  buildOverlay,
  classifyBasemap,
  composeStyle,
  isBasemapLayerVisible,
  LAYER,
  SOURCE,
  syncBasemap,
  syncOverlay,
  type OverlayState,
} from "@/app/(main)/kart/kart-style";

// A basemap cut down to one layer of each kind that matters.
const basemapStyle: StyleSpecification = {
  version: 8,
  glyphs: "https://example.test/{fontstack}/{range}.pbf",
  sources: { tiles: { type: "vector", url: "https://example.test/tiles.json" } },
  layers: [
    { id: "background", type: "background" },
    { id: "water", type: "fill", source: "tiles", "source-layer": "water" },
    { id: "road-minor", type: "line", source: "tiles", "source-layer": "transportation" },
    { id: "boundary-country", type: "line", source: "tiles", "source-layer": "boundary" },
    {
      id: "road-name",
      type: "symbol",
      source: "tiles",
      "source-layer": "transportation_name",
      layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"] },
    },
    {
      id: "place-city",
      type: "symbol",
      source: "tiles",
      "source-layer": "place",
      layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Bold"] },
    },
    {
      id: "poi-hidden",
      type: "symbol",
      source: "tiles",
      "source-layer": "poi",
      layout: { "text-field": ["get", "name"], visibility: "none" },
    },
  ],
};

const allOn = { labels: true, roads: true, borders: true };

function overlayState(changes: Partial<OverlayState> = {}): OverlayState {
  return {
    theme: "light",
    showMachines: true,
    showZones: true,
    machines: EMPTY_FEATURES,
    zones: EMPTY_FEATURES,
    zoneLabels: EMPTY_FEATURES,
    sites: EMPTY_FEATURES,
    selection: EMPTY_FEATURES,
    history: EMPTY_FEATURES,
    historyColor: "#0c3797",
    textFont: ["Noto Sans Regular"],
    ...changes,
  };
}

describe("the basemap's switches", () => {
  const layers = classifyBasemap(basemapStyle);
  const byId = Object.fromEntries(layers.map((layer) => [layer.id, layer]));

  it("finds the text, road and border layers and leaves the rest alone", () => {
    expect(layers.map((layer) => layer.id)).toEqual([
      "road-minor",
      "boundary-country",
      "road-name",
      "place-city",
      "poi-hidden",
    ]);
    expect(byId["road-name"]).toMatchObject({ label: true, road: true, border: false });
    expect(byId["place-city"]).toMatchObject({ label: true, road: false, border: false });
    expect(byId["boundary-country"]).toMatchObject({ label: false, road: false, border: true });
  });

  it("keeps a road name hidden while either roads or place names are off", () => {
    expect(isBasemapLayerVisible(byId["road-name"], allOn)).toBe(true);
    expect(isBasemapLayerVisible(byId["road-name"], { ...allOn, roads: false })).toBe(false);
    expect(isBasemapLayerVisible(byId["road-name"], { ...allOn, labels: false })).toBe(false);
    // Turning the borders off does not bring anything else back or take it away.
    expect(isBasemapLayerVisible(byId["road-name"], { ...allOn, borders: false })).toBe(true);
    expect(isBasemapLayerVisible(byId["place-city"], { ...allOn, roads: false })).toBe(true);
    expect(isBasemapLayerVisible(byId["road-minor"], { ...allOn, labels: false })).toBe(true);
  });

  it("never shows a layer the basemap itself hides", () => {
    expect(isBasemapLayerVisible(byId["poi-hidden"], allOn)).toBe(false);
  });

  it("knows which switches a basemap has something for", () => {
    expect(basemapSwitches(layers)).toEqual({ labels: true, roads: true, borders: true });

    // An aerial photo: a picture, and names that the style itself keeps hidden.
    const photo = classifyBasemap({
      version: 8,
      sources: { photo: { type: "raster", url: "https://example.test/photo.json" } },
      layers: [
        { id: "photo", type: "raster", source: "photo" },
        { id: "place", type: "symbol", source: "photo", layout: { "text-field": "x", visibility: "none" } },
      ],
    });
    expect(basemapSwitches(photo)).toEqual({ labels: false, roads: false, borders: false });

    // Names only: the other two have nothing to act on.
    expect(basemapSwitches(layers.filter((layer) => layer.id === "place-city"))).toEqual({
      labels: true,
      roads: false,
      borders: false,
    });
  });

  it("borrows the basemap's own font for our labels", () => {
    expect(basemapTextFont(basemapStyle)).toEqual(["Noto Sans Regular"]);
    expect(basemapTextFont({ version: 8, sources: {}, layers: [{ id: "background", type: "background" }] })).toBeUndefined();
  });
});

describe("our layers on top of a basemap", () => {
  it("puts them last, in drawing order, with text on top", () => {
    const overlay = buildOverlay(overlayState());
    const composed = composeStyle(basemapStyle, overlay, classifyBasemap(basemapStyle), allOn);
    const ids = composed.layers.map((layer) => layer.id);

    expect(ids.slice(0, basemapStyle.layers.length)).toEqual(basemapStyle.layers.map((layer) => layer.id));
    expect(ids.slice(basemapStyle.layers.length)).toEqual(overlay.layers.map((layer) => layer.id));
    expect(ids.indexOf(LAYER.zoneFill)).toBeLessThan(ids.indexOf(LAYER.machine));
    expect(ids.indexOf(LAYER.site)).toBeLessThan(ids.indexOf(LAYER.clusters));
    expect(ids.indexOf(LAYER.machine)).toBeLessThan(ids.indexOf(LAYER.machineLabel));
    expect(Object.keys(composed.sources)).toEqual(expect.arrayContaining(["tiles", ...Object.values(SOURCE)]));
  });

  it("applies the switches to the basemap's layers", () => {
    const composed = composeStyle(basemapStyle, buildOverlay(overlayState()), classifyBasemap(basemapStyle), {
      labels: true,
      roads: false,
      borders: true,
    });
    const visibility = Object.fromEntries(composed.layers.map((layer) => [layer.id, layer.layout?.visibility]));
    expect(visibility["road-minor"]).toBe("none");
    expect(visibility["road-name"]).toBe("none");
    expect(visibility["place-city"]).toBe("visible");
    expect(visibility["boundary-country"]).toBe("visible");
    expect(visibility["poi-hidden"]).toBe("none");
    // A layer that no switch applies to is passed on untouched.
    expect(composed.layers.find((layer) => layer.id === "water")).toBe(basemapStyle.layers[1]);
  });

  it("does not add our layers twice to a style that already holds them", () => {
    const overlay = buildOverlay(overlayState());
    const once = composeStyle(basemapStyle, overlay, classifyBasemap(basemapStyle), allOn);
    const twice = composeStyle(once, overlay, classifyBasemap(once), allOn);
    expect(twice.layers.map((layer) => layer.id)).toEqual(once.layers.map((layer) => layer.id));
  });

  it("hides machines and zones with their own switch", () => {
    const overlay = buildOverlay(overlayState({ showMachines: false }));
    const visibility = Object.fromEntries(overlay.layers.map((layer) => [layer.id, layer.layout?.visibility]));
    expect(visibility[LAYER.machine]).toBe("none");
    expect(visibility[LAYER.clusters]).toBe("none");
    expect(visibility[LAYER.machineLabel]).toBe("none");
    expect(visibility[LAYER.selection]).toBe("none");
    expect(visibility[LAYER.zoneFill]).toBe("visible");
    expect(visibility[LAYER.site]).toBe("visible");
    // A machine's track stays: it is shown on request.
    expect(visibility[LAYER.historyLine]).toBeUndefined();
  });

  it("shows a project as one marker until its zones can be seen, then the zones' names", () => {
    const overlay = buildOverlay(overlayState());
    const filterOf = (id: string) => {
      const layer = overlay.layers.find((entry) => entry.id === id);
      return layer && "filter" in layer ? layer.filter : undefined;
    };
    expect(filterOf(LAYER.site)).toEqual([">", ["get", "switchZoom"], ["zoom"]]);
    expect(filterOf(LAYER.siteLabel)).toEqual([">", ["get", "switchZoom"], ["zoom"]]);
    expect(filterOf(LAYER.zoneLabel)).toEqual(["<=", ["get", "switchZoom"], ["zoom"]]);
  });

  it("draws a project's marker as a ring around the largest group of machines on top of it", () => {
    const overlay = buildOverlay(overlayState());
    const paintOf = (id: string) => overlay.layers.find((entry) => entry.id === id)?.paint as Record<string, unknown>;
    // ["step", count, radius, from, radius, from, radius]: the radii are every other value.
    const steps = paintOf(LAYER.clusters)["circle-radius"] as unknown[];
    const largestGroup = Math.max(...steps.slice(2).filter((_, index) => index % 2 === 0).map(Number));
    expect(largestGroup).toBe(24);
    expect(paintOf(LAYER.site)["circle-radius"]).toBeGreaterThan(largestGroup + 4);
  });

  it("puts a zone's name above the zone and lets a machine's name find room around its dot", () => {
    const overlay = buildOverlay(overlayState());
    const layoutOf = (id: string) => overlay.layers.find((entry) => entry.id === id)?.layout as Record<string, unknown>;
    // The name's point is on the zone's top edge (see zoneLabels): the text stands on it.
    expect(layoutOf(LAYER.zoneLabel)["text-anchor"]).toBe("bottom");
    expect(layoutOf(LAYER.machineLabel)["text-variable-anchor"]).toEqual(["top", "bottom", "left", "right"]);
    expect(layoutOf(LAYER.machineLabel)["text-anchor"]).toBeUndefined();
    // The project's name stands clear above its marker.
    const [, lift] = layoutOf(LAYER.siteLabel)["text-offset"] as number[];
    const size = Number(layoutOf(LAYER.siteLabel)["text-size"]);
    const radius = Number(
      (overlay.layers.find((entry) => entry.id === LAYER.site)?.paint as Record<string, unknown>)["circle-radius"],
    );
    expect(-lift * size).toBeGreaterThan(radius);
  });

  it("uses light text on the dark basemap", () => {
    const textColor = (theme: "light" | "dark") => {
      const layer = buildOverlay(overlayState({ theme })).layers.find((entry) => entry.id === LAYER.machineLabel);
      return (layer?.paint as Record<string, unknown>)["text-color"];
    };
    expect(textColor("light")).toBe("#0f172a");
    expect(textColor("dark")).toBe("#f8fafc");
  });
});

/** A stand-in for the map that remembers what it was told. */
function fakeMap(existing: { sources?: string[]; layers?: string[]; visibility?: Record<string, string> } = {}) {
  const calls: string[] = [];
  const sources = new Set(existing.sources ?? []);
  const layers = new Set(existing.layers ?? []);
  const visibility = { ...existing.visibility };
  const map = {
    getSource: (id: string) =>
      sources.has(id) ? { setData: () => calls.push(`setData ${id}`) } : undefined,
    addSource: vi.fn((id: string) => {
      sources.add(id);
      calls.push(`addSource ${id}`);
    }),
    getLayer: (id: string) => (layers.has(id) ? { id } : undefined),
    addLayer: vi.fn((layer: { id: string }) => {
      layers.add(layer.id);
      calls.push(`addLayer ${layer.id}`);
    }),
    setPaintProperty: (id: string, name: string) => calls.push(`paint ${id} ${name}`),
    setLayoutProperty: (id: string, name: string, value: string) => {
      if (name === "visibility") visibility[id] = value;
      calls.push(`layout ${id} ${name}=${value}`);
    },
    getLayoutProperty: (id: string, name: string) => (name === "visibility" ? visibility[id] : undefined),
    setFilter: (id: string) => calls.push(`filter ${id}`),
  };
  return { map: map as unknown as MapLibreMap, calls };
}

describe("keeping the running map in line", () => {
  const before = buildOverlay(overlayState());
  const loaded = { sources: Object.values(SOURCE), layers: Object.values(LAYER) };

  it("touches nothing when nothing has changed", () => {
    const { map, calls } = fakeMap(loaded);
    syncOverlay(map, before, buildOverlay(overlayState()));
    expect(calls).toEqual([]);
  });

  it("hands over only the data that is new", () => {
    const machines: MachinePoints = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: [10.75, 59.9] },
          properties: { id: "101", name: "Volvo EC220", color: "#0c3797" },
        },
      ],
    };
    const { map, calls } = fakeMap(loaded);
    syncOverlay(map, before, buildOverlay(overlayState({ machines })));
    expect(calls).toEqual([`setData ${SOURCE.machines}`]);
  });

  it("changes only the properties that differ", () => {
    const { map, calls } = fakeMap(loaded);
    syncOverlay(map, before, buildOverlay(overlayState({ showZones: false, historyColor: "#F59E0B" })));
    expect(calls.filter((call) => call.startsWith("layout")).sort()).toEqual(
      [LAYER.zoneFill, LAYER.zoneLine, LAYER.site, LAYER.zoneLabel, LAYER.siteLabel]
        .map((id) => `layout ${id} visibility=none`)
        .sort(),
    );
    expect(calls.filter((call) => call.startsWith("paint")).sort()).toEqual(
      [
        `paint ${LAYER.historyLine} line-color`,
        `paint ${LAYER.historyPoint} circle-color`,
        `paint ${LAYER.historyPoint} circle-stroke-color`,
      ].sort(),
    );
    expect(calls.some((call) => call.startsWith("setData") || call.startsWith("filter"))).toBe(false);
  });

  it("sets everything again when it is not known what the map holds", () => {
    const { map, calls } = fakeMap(loaded);
    const next = buildOverlay(overlayState());
    syncOverlay(map, null, next);
    expect(calls.filter((call) => call.startsWith("setData"))).toHaveLength(Object.keys(next.sources).length);
    expect(calls.filter((call) => call.startsWith("filter"))).toHaveLength(next.layers.length);
  });

  it("adds what the map is missing", () => {
    const { map, calls } = fakeMap();
    const next = buildOverlay(overlayState());
    syncOverlay(map, null, next);
    expect(calls.filter((call) => call.startsWith("addSource"))).toHaveLength(Object.keys(next.sources).length);
    expect(calls.filter((call) => call.startsWith("addLayer")).map((call) => call.slice("addLayer ".length))).toEqual(
      next.layers.map((layer) => layer.id),
    );
  });

  it("turns the basemap's layers on and off, and only those that are wrong", () => {
    const layers = classifyBasemap(basemapStyle);
    const { map, calls } = fakeMap({
      layers: layers.map((layer) => layer.id),
      visibility: { "poi-hidden": "none" },
    });

    syncBasemap(map, layers, { labels: false, roads: true, borders: true });
    expect(calls.sort()).toEqual(["layout place-city visibility=none", "layout road-name visibility=none"]);

    // Turning the roads off and the names on again: the road name stays hidden.
    calls.length = 0;
    syncBasemap(map, layers, { labels: true, roads: false, borders: true });
    expect(calls.sort()).toEqual(["layout place-city visibility=visible", "layout road-minor visibility=none"]);
  });
});
