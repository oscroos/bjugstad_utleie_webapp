// lib/map-style.ts
// What every map in the app shares (the machines map and the project zones map):
// the basemap styles, and an attribution that starts folded.
import type { Map as MapLibreMap } from "maplibre-gl";

const MAPTILER_KEY = process.env.NEXT_PUBLIC_MAPTILER_KEY;

export type MapTheme = "light" | "dark";

/** Without a MapTiler key the maps fall back to MapLibre's demo tiles. */
const DEMO_STYLE_URL = "https://demotiles.maplibre.org/style.json";

const maptilerStyleUrl = (id: string) => `https://api.maptiler.com/maps/${id}/style.json?key=${MAPTILER_KEY}`;

// ---------------------------------------------------------------------------
// MapTiler's maps
// ---------------------------------------------------------------------------

/** One of MapTiler's ready-made maps. */
export type Basemap = {
  /** MapTiler's id of the map: the part of its style's address that names it. */
  id: string;
  /** MapTiler's own name for it. */
  name: string;
  /** Whether the map is light or dark. What we draw on top is coloured to be readable on it. */
  theme: MapTheme;
};

export type BasemapGroup = { label: string; maps: Basemap[] };

const light = (id: string, name: string): Basemap => ({ id, name, theme: "light" });
const dark = (id: string, name: string): Basemap => ({ id, name, theme: "dark" });

/**
 * Every ready-made map of MapTiler's that the app's key can load: each kind in
 * its newest generation, plus the whole of the generation the app started with
 * (streets-v2). Every id was checked against the key on 2026-12-09.
 *
 * Only the ones named in MAPTILER_CHOICES below are offered to the user. The
 * rest were tried in the Kart tab and dropped (2026-12-09). They stay here,
 * connected to nothing, so that one can be offered again by naming it there.
 *
 * Aerial photos count as dark: light text with a dark edge is what reads on them.
 */
export const MAPTILER_CATALOGUE: BasemapGroup[] = [
  {
    label: "Gater",
    maps: [
      light("streets-v2", "Streets"),
      dark("streets-v2-dark", "Streets Dark"),
      light("streets-v2-light", "Streets Light"),
      light("streets-v2-pastel", "Streets Pastel"),
      light("streets-v4", "Streets"),
      dark("streets-v4-dark", "Streets Dark"),
      light("streets-v4-pastel", "Streets Pastel"),
    ],
  },
  {
    label: "Flyfoto",
    maps: [
      dark("satellite-v4", "Satellite Plain"),
      dark("satellite-v4-dark", "Satellite Plain Dark"),
      dark("hybrid-v4", "Satellite Hybrid"),
      dark("hybrid-v4-dark", "Satellite Hybrid Dark"),
    ],
  },
  {
    label: "Terreng og friluft",
    maps: [
      light("topo-v4", "Topo"),
      dark("topo-v4-dark", "Topo Dark"),
      light("topo-v4-pastel", "Topo Pastel"),
      light("topo-v4-topographique", "Topo Topographique"),
      light("topo-v2-shiny", "Topo Shiny"),
      light("outdoor-v4", "Outdoor"),
      dark("outdoor-v4-dark", "Outdoor Dark"),
      light("winter-v4", "Winter"),
      dark("winter-v4-dark", "Winter Dark"),
      light("landscape-v4", "Landscape"),
      dark("landscape-v4-dark", "Landscape Dark"),
      light("landscape-v4-vivid", "Landscape Vivid"),
      light("ocean-v4", "Ocean"),
      dark("ocean-v4-dark", "Ocean Dark"),
    ],
  },
  {
    label: "Rolige bakgrunner",
    maps: [
      light("base-v4", "Base"),
      dark("base-v4-dark", "Base Dark"),
      light("base-v4-light", "Base Light"),
      light("backdrop-v4", "Backdrop"),
      dark("backdrop-v4-dark", "Backdrop Dark"),
      light("backdrop-v4-light", "Backdrop Light"),
      light("dataviz-v4", "Dataviz"),
      dark("dataviz-v4-dark", "Dataviz Dark"),
      light("dataviz-v4-light", "Dataviz Light"),
      light("basic-v2", "Basic"),
      dark("basic-v2-dark", "Basic Dark"),
      light("basic-v2-light", "Basic Light"),
      light("bright-v2", "Bright"),
      dark("bright-v2-dark", "Bright Dark"),
      light("bright-v2-light", "Bright Light"),
      light("bright-v2-pastel", "Bright Pastel"),
    ],
  },
  {
    label: "Andre",
    maps: [
      light("openstreetmap", "OpenStreetMap"),
      light("voyager-v2", "Voyager"),
      dark("voyager-v2-darkmatter", "Voyager Darkmatter"),
      light("voyager-v2-positron", "Voyager Positron"),
      light("voyager-v2-vintage", "Voyager Vintage"),
      light("toner-v2", "Toner"),
      light("toner-v2-lite", "Toner Lite"),
      light("toner-v2-background", "Toner Background"),
      light("toner-v2-lines", "Toner Lines"),
      light("aquarelle-v4", "Aquarelle"),
      dark("aquarelle-v4-dark", "Aquarelle Dark"),
      light("aquarelle-v4-vivid", "Aquarelle Vivid"),
    ],
  },
];

// ---------------------------------------------------------------------------
// The basemaps that are offered
// ---------------------------------------------------------------------------

/** A kind of basemap the user can choose, in a light and a dark version. */
export type BasemapChoice = {
  /** Our own name for the kind. Not shown. */
  id: string;
  /** What the user sees. */
  label: string;
  /** The id, in MAPTILER_CATALOGUE, of its light version. */
  light: string;
  /** The id of its dark version. */
  dark: string;
};

/** The first one is what a map starts with. */
const MAPTILER_CHOICES: BasemapChoice[] = [
  // The map the app has had from the start.
  { id: "classic", label: "Klassisk", light: "streets-v2", dark: "streets-v2-dark" },
  // The same kind of map in MapTiler's newest generation.
  { id: "modern", label: "Moderne", light: "streets-v4", dark: "streets-v4-dark" },
  // Aerial photos with place names and roads drawn on them.
  { id: "aerial", label: "Flyfoto", light: "hybrid-v4", dark: "hybrid-v4-dark" },
];

/** The kinds of basemap there are to choose from. None without a MapTiler key: the demo tiles are the only map then. */
export const MAP_BASEMAP_CHOICES: BasemapChoice[] = MAPTILER_KEY ? MAPTILER_CHOICES : [];

/** The basemap a map starts with: the first kind, in its light version. */
export const MAP_DEFAULT_BASEMAP: { choiceId: string; tone: MapTheme } = {
  choiceId: MAPTILER_CHOICES[0].id,
  tone: "light",
};

const CATALOGUE_BY_ID = new Map(MAPTILER_CATALOGUE.flatMap((group) => group.maps).map((map) => [map.id, map]));

/**
 * Where the style of a kind of basemap is, in its light or its dark version,
 * and whether what we draw on top is to be coloured for a light or for a dark
 * map. The two are not the same thing: both versions of the aerial photos are
 * dark to draw on. An unknown kind counts as the one a map starts with.
 */
export function resolveBasemap(choiceId: string, tone: MapTheme): { styleUrl: string; theme: MapTheme } {
  const choice = MAP_BASEMAP_CHOICES.find((entry) => entry.id === choiceId) ?? MAP_BASEMAP_CHOICES[0];
  const map = choice ? CATALOGUE_BY_ID.get(choice[tone]) : undefined;
  if (!map) return { styleUrl: DEMO_STYLE_URL, theme: "light" };
  return { styleUrl: maptilerStyleUrl(map.id), theme: map.theme };
}

/** The address of the style of the basemap a map starts with, for the maps that offer no choice. */
export function getMapStyleUrl() {
  return resolveBasemap(MAP_DEFAULT_BASEMAP.choiceId, MAP_DEFAULT_BASEMAP.tone).styleUrl;
}

// ---------------------------------------------------------------------------
// The font of what we write on a map
// ---------------------------------------------------------------------------

/** Where every MapTiler map fetches its fonts from. */
const MAPTILER_FONTS_URL = "https://api.maptiler.com/fonts/";

/**
 * Upright and a little heavy, so a name stays readable on a busy map. Inter is
 * the closest MapTiler has to the app's own font; Noto Sans fills in the
 * characters Inter lacks. MapTiler answers an unknown font name with Noto Sans
 * Regular instead of failing, so a misspelling here changes the look only.
 */
const MAPTILER_LABEL_FONT = ["Inter Semi Bold", "Noto Sans Semi Bold"];

/**
 * The font for our own text on a basemap, given where that basemap's style
 * says its fonts come from (its `glyphs`). All MapTiler maps share one font
 * server, so one font works on all of them and our text looks the same
 * whichever map is chosen. Undefined for any other map: the caller then has to
 * use a font that map is known to have.
 */
export function mapLabelFont(glyphs: unknown): string[] | undefined {
  return typeof glyphs === "string" && glyphs.startsWith(MAPTILER_FONTS_URL) ? MAPTILER_LABEL_FONT : undefined;
}

// Norway overview used when a map has nothing better to centre on.
export const NORWAY_OVERVIEW = { center: [13.0, 64.5] as [number, number], zoom: 4 };

/**
 * Makes the attribution ("© MapTiler © OpenStreetMap contributors") start folded
 * into its (i) button; a click on the button opens it. The map library opens it
 * as soon as the map style has loaded, so it is folded once, at that moment, and
 * left alone afterwards. Call this right after creating the map, with
 * `attributionControl: { compact: true }`.
 *
 * Product decision (2026-12-05). Note that the OpenStreetMap attribution
 * guidelines ask for the text to be visible for five seconds, or until the user
 * interacts with the map, before it is collapsed.
 *
 * Returns a function that stops the watching; call it when the map is removed.
 */
export function foldMapAttribution(map: MapLibreMap): () => void {
  const attribution = map.getContainer().querySelector(".maplibregl-ctrl-attrib");
  if (!attribution) return () => {};

  const fold = () => {
    if (!attribution.classList.contains("maplibregl-compact-show")) return false;
    attribution.classList.remove("maplibregl-compact-show");
    return true;
  };
  if (fold()) return () => {};

  const observer = new MutationObserver(() => {
    if (fold()) observer.disconnect();
  });
  observer.observe(attribution, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}
