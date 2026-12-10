import { afterEach, describe, expect, it, vi } from "vitest";

// lib/map-style.ts reads the MapTiler key once, when it is first loaded, so
// each test loads it afresh with the key it wants.
async function loadMapStyle(key: string | undefined) {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_MAPTILER_KEY", key);
  return import("@/lib/map-style");
}

const styleOf = (id: string) => `https://api.maptiler.com/maps/${id}/style.json?key=test-key`;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the basemaps that are offered", () => {
  it("offers three kinds, each in a light and a dark version, under names of our own", async () => {
    const { MAP_BASEMAP_CHOICES } = await loadMapStyle("test-key");

    expect(MAP_BASEMAP_CHOICES.map((choice) => choice.label)).toEqual(["Klassisk", "Moderne", "Flyfoto"]);
    expect(MAP_BASEMAP_CHOICES.map((choice) => [choice.light, choice.dark])).toEqual([
      ["streets-v2", "streets-v2-dark"],
      ["streets-v4", "streets-v4-dark"],
      ["hybrid-v4", "hybrid-v4-dark"],
    ]);
    expect(new Set(MAP_BASEMAP_CHOICES.map((choice) => choice.id)).size).toBe(MAP_BASEMAP_CHOICES.length);
  });

  it("finds every offered basemap among the maps that were checked against the key", async () => {
    const { MAP_BASEMAP_CHOICES, MAPTILER_CATALOGUE } = await loadMapStyle("test-key");
    const known = new Set(MAPTILER_CATALOGUE.flatMap((group) => group.maps).map((map) => map.id));

    for (const choice of MAP_BASEMAP_CHOICES) {
      expect(known.has(choice.light), choice.light).toBe(true);
      expect(known.has(choice.dark), choice.dark).toBe(true);
    }
  });

  it("starts with the map the app has always had, in its light version", async () => {
    const { MAP_BASEMAP_CHOICES, MAP_DEFAULT_BASEMAP, getMapStyleUrl, resolveBasemap } = await loadMapStyle("test-key");

    expect(MAP_DEFAULT_BASEMAP).toEqual({ choiceId: MAP_BASEMAP_CHOICES[0].id, tone: "light" });
    expect(resolveBasemap(MAP_DEFAULT_BASEMAP.choiceId, MAP_DEFAULT_BASEMAP.tone)).toEqual({
      styleUrl: styleOf("streets-v2"),
      theme: "light",
    });
    // The maps without a choice of basemap use the same one.
    expect(getMapStyleUrl()).toBe(styleOf("streets-v2"));
  });

  it("gives each kind's light and dark version its own style", async () => {
    const { resolveBasemap } = await loadMapStyle("test-key");

    expect(resolveBasemap("classic", "dark")).toEqual({ styleUrl: styleOf("streets-v2-dark"), theme: "dark" });
    expect(resolveBasemap("modern", "light")).toEqual({ styleUrl: styleOf("streets-v4"), theme: "light" });
    expect(resolveBasemap("modern", "dark")).toEqual({ styleUrl: styleOf("streets-v4-dark"), theme: "dark" });
    // Aerial photos are dark to draw on in both versions.
    expect(resolveBasemap("aerial", "light")).toEqual({ styleUrl: styleOf("hybrid-v4"), theme: "dark" });
    expect(resolveBasemap("aerial", "dark")).toEqual({ styleUrl: styleOf("hybrid-v4-dark"), theme: "dark" });
  });

  it("treats a kind it does not know as the one a map starts with", async () => {
    const { resolveBasemap } = await loadMapStyle("test-key");

    expect(resolveBasemap("no-such-kind", "dark")).toEqual({ styleUrl: styleOf("streets-v2-dark"), theme: "dark" });
  });

  it("has only the demo map without a key", async () => {
    const { MAP_BASEMAP_CHOICES, getMapStyleUrl, resolveBasemap } = await loadMapStyle(undefined);

    expect(MAP_BASEMAP_CHOICES).toEqual([]);
    expect(resolveBasemap("aerial", "dark")).toEqual({ styleUrl: "https://demotiles.maplibre.org/style.json", theme: "light" });
    expect(getMapStyleUrl()).toBe("https://demotiles.maplibre.org/style.json");
  });
});

describe("the maps that are kept but not offered", () => {
  it("keeps every MapTiler map that was tried, each once and under a group", async () => {
    const { MAPTILER_CATALOGUE } = await loadMapStyle("test-key");
    const maps = MAPTILER_CATALOGUE.flatMap((group) => group.maps);
    const ids = maps.map((map) => map.id);

    expect(ids).toHaveLength(53);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(MAPTILER_CATALOGUE.map((group) => group.label)).size).toBe(MAPTILER_CATALOGUE.length);
    // An id is a part of an address.
    expect(ids.every((id) => /^[a-z0-9-]+$/.test(id))).toBe(true);
    expect(maps.every((map) => map.name.trim() === map.name && map.name.length > 0)).toBe(true);
    for (const map of maps.filter((entry) => /-dark$|darkmatter$/.test(entry.id))) {
      expect(map.theme, map.id).toBe("dark");
    }
  });

  it("offers none of them: six basemaps can be reached, and no more", async () => {
    const { MAP_BASEMAP_CHOICES, MAPTILER_CATALOGUE, resolveBasemap } = await loadMapStyle("test-key");
    const reachable = new Set(
      MAP_BASEMAP_CHOICES.flatMap((choice) => [resolveBasemap(choice.id, "light").styleUrl, resolveBasemap(choice.id, "dark").styleUrl]),
    );

    expect(reachable.size).toBe(6);
    const dropped = MAPTILER_CATALOGUE.flatMap((group) => group.maps).filter((map) => !reachable.has(styleOf(map.id)));
    expect(dropped).toHaveLength(47);
    expect(dropped.map((map) => map.id)).toContain("topo-v4");
  });
});

describe("the font of our text on a map", () => {
  it("is one and the same on every MapTiler map, and left to the caller on any other", async () => {
    const { mapLabelFont } = await loadMapStyle("test-key");

    const font = mapLabelFont("https://api.maptiler.com/fonts/{fontstack}/{range}.pbf?key=test-key");
    expect(font).toEqual(["Inter Semi Bold", "Noto Sans Semi Bold"]);
    // Upright: a name on the map is not written in italics.
    expect(font?.some((name) => /italic/i.test(name))).toBe(false);

    expect(mapLabelFont("https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf")).toBeUndefined();
    expect(mapLabelFont(undefined)).toBeUndefined();
  });
});
