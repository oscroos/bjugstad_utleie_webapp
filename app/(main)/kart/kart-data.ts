// What the Kart tab works with, and the calculations on it that need neither the
// map nor React: which machines lie in which zone, what goes into the map's
// sources, and how a machine's position history is thinned out.

import type { Feature, FeatureCollection, LineString, Point, Polygon } from "geojson";
import type { AppError } from "@/lib/errors";
import {
  boundsOfPoints,
  centerOfBounds,
  isPointInBounds,
  isPointInRing,
  mergeBounds,
  polygonAreaSquareMeters,
  type LngLat,
  type LngLatBox,
} from "@/lib/geo";
import { getOemColor } from "@/lib/oem-colors";
import type { ProjectZoneOnMap } from "@/lib/projects";
import type {
  MachineAgreementSummary,
  MachinePositionHistoryEntry,
  MapMachine,
  MapMachinesPayload,
} from "@/types/machines";

/** One part of the page as the server sends it: the data, or why it could not be fetched. */
export type KartLoad<T> = { ok: true; data: T } | { ok: false; error: AppError };

/** A machine on the Kart tab: what the server sent, plus what is worked out here. */
export type KartMachine = MapMachine & {
  position: LngLat | null;
  /** The colour of the machine's dot on the map, by manufacturer. */
  color: string;
  agreement: MachineAgreementSummary | null;
  /** Who rents the machine, from the agreement. */
  renter: string | null;
  /** The first zone the last known position lies in. */
  zone: KartZone | null;
  /** The time of the last known position, for sorting. */
  seenAtMs: number | null;
};

export type KartZone = ProjectZoneOnMap & {
  /** "1042 · Bjørvika trinn 2", as the project is named elsewhere in the app. */
  projectLabel: string;
  bounds: LngLatBox;
  center: LngLat;
  areaSquareMeters: number;
  /** Machines whose last known position lies in the zone. */
  machines: KartMachine[];
};

/** A project that has zones: where a marker stands in for them while they are too small to see. */
export type KartSite = {
  projectId: string;
  projectLabel: string;
  projectName: string;
  /** The colour of the marker: that of the project's first zone. */
  color: string;
  bounds: LngLatBox;
  center: LngLat;
  /**
   * The zoom level from which the project's zones are large enough to be seen
   * and named one by one. Below it, the marker stands in for them.
   */
  switchZoom: number;
  zones: KartZone[];
};

export type KartModel = {
  machines: KartMachine[];
  zones: KartZone[];
  sites: KartSite[];
  machineById: Map<string, KartMachine>;
  zoneById: Map<string, KartZone>;
  /** Whether any machine carries a rental agreement. Super admins see machines without. */
  hasAgreements: boolean;
  /** Whether the zones belong to more than one company. */
  hasSeveralCustomers: boolean;
};

export function buildKartModel(
  payload: MapMachinesPayload | null,
  zoneRows: ProjectZoneOnMap[] | null,
): KartModel {
  const zones: KartZone[] = [];
  for (const row of zoneRows ?? []) {
    const bounds = boundsOfPoints(row.coordinates);
    if (!bounds) continue;
    zones.push({
      ...row,
      projectLabel: [row.projectNumber, row.projectName].filter(Boolean).join(" · "),
      bounds,
      center: centerOfBounds(bounds),
      areaSquareMeters: polygonAreaSquareMeters(row.coordinates),
      machines: [],
    });
  }

  const agreements = new Map((payload?.agreements ?? []).map((agreement) => [agreement.id, agreement]));
  const machines = (payload?.machines ?? []).map((machine): KartMachine => {
    const position: LngLat | null =
      machine.lng != null && machine.lat != null ? [machine.lng, machine.lat] : null;
    const agreement = machine.agreementId ? (agreements.get(machine.agreementId) ?? null) : null;
    const seenAtMs = machine.seenAt ? new Date(machine.seenAt).getTime() : NaN;

    const entry: KartMachine = {
      ...machine,
      position,
      color: getOemColor(machine.oem),
      agreement,
      renter: renterOf(agreement),
      zone: null,
      seenAtMs: Number.isNaN(seenAtMs) ? null : seenAtMs,
    };

    if (position) {
      for (const zone of zones) {
        // The box is a cheap first test; most machines are nowhere near most zones.
        if (!isPointInBounds(position, zone.bounds) || !isPointInRing(position, zone.coordinates)) continue;
        zone.machines.push(entry);
        entry.zone ??= zone;
      }
    }
    return entry;
  });

  return {
    machines,
    zones,
    sites: sitesOf(zones),
    machineById: new Map(machines.map((machine) => [machine.id, machine])),
    zoneById: new Map(zones.map((zone) => [zone.id, zone])),
    hasAgreements: machines.some((machine) => machine.agreement),
    hasSeveralCustomers: new Set(zones.map((zone) => zone.customerId)).size > 1,
  };
}

/** How wide or tall a project's zones must be on screen, in pixels, before they are shown instead of its marker. */
const SITE_MARKER_PIXELS = 36;

/** The zones grouped by project, in the order the projects first occur. */
export function sitesOf(zones: KartZone[]): KartSite[] {
  const sitesByProject = new Map<string, KartSite>();
  for (const zone of zones) {
    const site = sitesByProject.get(zone.projectId);
    if (site) {
      site.zones.push(zone);
      site.bounds = mergeBounds(site.bounds, zone.bounds) ?? site.bounds;
    } else {
      sitesByProject.set(zone.projectId, {
        projectId: zone.projectId,
        projectLabel: zone.projectLabel,
        projectName: zone.projectName,
        color: zone.color,
        bounds: zone.bounds,
        center: zone.center,
        switchZoom: 0,
        zones: [zone],
      });
    }
  }

  const sites = [...sitesByProject.values()];
  for (const site of sites) {
    site.center = centerOfBounds(site.bounds);
    site.switchZoom = zoomWhereBoxSpans(site.bounds, SITE_MARKER_PIXELS);
  }
  return sites;
}

const MAX_ZOOM = 24;

/**
 * The zoom level at which a box is `pixels` wide or tall on the map, whichever
 * comes first. The map is 512 pixels wide at zoom 0 and doubles for every level.
 */
export function zoomWhereBoxSpans(box: LngLatBox, pixels: number): number {
  const [[west, south], [east, north]] = box;
  const width = Math.abs(east - west) / 360;
  const height = Math.abs(mercatorY(north) - mercatorY(south));
  const span = Math.max(width, height);
  // A single point never grows; the highest zoom level stands for "never".
  if (!(span > 0)) return MAX_ZOOM;
  return Math.min(MAX_ZOOM, Math.max(0, Math.log2(pixels / (512 * span))));
}

/** Where a latitude falls on the map's height, from 0 at the top to 1 at the bottom. */
function mercatorY(latitude: number) {
  const sine = Math.sin((Math.max(-85, Math.min(85, latitude)) * Math.PI) / 180);
  return 0.5 - Math.log((1 + sine) / (1 - sine)) / (4 * Math.PI);
}

function renterOf(agreement: MachineAgreementSummary | null) {
  if (!agreement) return null;
  const name = agreement.customerName?.trim();
  if (name) return name;
  return agreement.customerId != null ? `Kunde ${agreement.customerId}` : null;
}

// ---------------------------------------------------------------------------
// What the map draws
// ---------------------------------------------------------------------------

export type MachinePointProps = { id: string; name: string; color: string };
export type ZoneAreaProps = { id: string; name: string; color: string; projectId: string; selected: boolean };
export type ZoneLabelProps = { id: string; name: string; projectId: string; switchZoom: number };
export type SitePointProps = { projectId: string; name: string; color: string; switchZoom: number };
export type HistoryProps = { kind: "point" | "line"; historyId?: string; selected?: boolean; current?: boolean };

export type MachinePoints = FeatureCollection<Point, MachinePointProps>;
export type ZoneAreas = FeatureCollection<Polygon, ZoneAreaProps>;
export type ZoneLabels = FeatureCollection<Point, ZoneLabelProps>;
export type SitePoints = FeatureCollection<Point, SitePointProps>;
export type HistoryTrack = FeatureCollection<Point | LineString, HistoryProps>;

export const EMPTY_FEATURES = { type: "FeatureCollection" as const, features: [] as never[] };

/** One point per machine that has a position. */
export function machinePoints(machines: KartMachine[]): MachinePoints {
  const features: Array<Feature<Point, MachinePointProps>> = [];
  for (const machine of machines) {
    if (!machine.position) continue;
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: machine.position },
      properties: { id: machine.id, name: machine.name, color: machine.color },
    });
  }
  return { type: "FeatureCollection", features };
}

/** The zones as filled areas. The selected one is marked, so it can be drawn stronger. */
export function zoneAreas(zones: KartZone[], selectedZoneId: string | null): ZoneAreas {
  return {
    type: "FeatureCollection",
    features: zones.map((zone) => ({
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [[...zone.coordinates, zone.coordinates[0]]] },
      properties: {
        id: zone.id,
        name: zone.name,
        color: zone.color,
        projectId: zone.projectId,
        selected: zone.id === selectedZoneId,
      },
    })),
  };
}

/**
 * One point per zone, where its name goes: the middle of its top edge, so the
 * name stands above the zone like a heading and leaves the inside to the
 * machines. Each carries its project's `switchZoom`: the name is shown from
 * that zoom level on.
 */
export function zoneLabels(sites: KartSite[]): ZoneLabels {
  return {
    type: "FeatureCollection",
    features: sites.flatMap((site) =>
      site.zones.map((zone) => ({
        type: "Feature" as const,
        geometry: { type: "Point" as const, coordinates: [zone.center[0], zone.bounds[1][1]] },
        properties: { id: zone.id, name: zone.name, projectId: zone.projectId, switchZoom: site.switchZoom },
      })),
    ),
  };
}

/** One point per project: its marker, shown below the project's `switchZoom`. */
export function sitePoints(sites: KartSite[]): SitePoints {
  return {
    type: "FeatureCollection",
    features: sites.map((site) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: site.center },
      properties: {
        projectId: site.projectId,
        name: site.projectName || site.projectLabel,
        color: site.color,
        switchZoom: site.switchZoom,
      },
    })),
  };
}

/** The ring around the selected machine. */
export function selectionPoint(machine: KartMachine | null): FeatureCollection<Point, { id: string }> {
  if (!machine?.position) return EMPTY_FEATURES;
  return {
    type: "FeatureCollection",
    features: [
      { type: "Feature", geometry: { type: "Point", coordinates: machine.position }, properties: { id: machine.id } },
    ],
  };
}

/** Everything the map may have to fit in view: the machines' positions and the zones' corners. */
export function boundsOfKart(machines: KartMachine[], zones: KartZone[]): LngLatBox | null {
  let bounds = boundsOfPoints(
    machines.flatMap((machine) => (machine.position ? [machine.position] : [])),
  );
  for (const zone of zones) bounds = mergeBounds(bounds, zone.bounds);
  return bounds;
}

// ---------------------------------------------------------------------------
// Position history ("Siste bevegelser")
// ---------------------------------------------------------------------------

/** How far apart in time the positions shown are at least. 0 shows every position. */
export const HISTORY_INTERVALS = [
  { label: "Alle", valueMs: 0 },
  { label: "15 min", valueMs: 15 * 60 * 1000 },
  { label: "1 t", valueMs: 60 * 60 * 1000 },
  { label: "3 t", valueMs: 3 * 60 * 60 * 1000 },
  { label: "6 t", valueMs: 6 * 60 * 60 * 1000 },
  { label: "12 t", valueMs: 12 * 60 * 60 * 1000 },
  { label: "24 t", valueMs: 24 * 60 * 60 * 1000 },
  { label: "3 d", valueMs: 3 * 24 * 60 * 60 * 1000 },
] as const;

export const DEFAULT_HISTORY_INTERVAL_MS = 15 * 60 * 1000;

/** A machine's position history as the page holds it, with what the user has narrowed it down to. */
export type KartHistory = {
  machineId: string;
  status: "loading" | "ready" | "empty" | "error";
  /** Every position that was fetched, oldest first. */
  entries: MachinePositionHistoryEntry[];
  /** True when the machine has more positions than the server returns; the oldest are left out. */
  truncated: boolean;
  /** The time span that is shown: the indexes in `entries` of its first and last position. */
  rangeStart: number;
  rangeEnd: number;
  /** The least time between two positions that are shown. */
  gapMs: number;
  /** The position that is marked on the map and in the list. */
  selectedId: string | null;
};

/** The positions that are shown: those in the chosen time span, thinned out to the chosen frequency. */
export function shownHistory(history: KartHistory): MachinePositionHistoryEntry[] {
  if (history.status !== "ready") return [];
  return thinHistory(history.entries.slice(history.rangeStart, history.rangeEnd + 1), history.gapMs);
}

/**
 * Drops positions that come sooner than `minimumGapMs` after the previous one
 * that was kept. The first and the last position always stay, so the track
 * starts and ends where the machine did.
 */
export function thinHistory(
  history: MachinePositionHistoryEntry[],
  minimumGapMs: number,
): MachinePositionHistoryEntry[] {
  if (history.length <= 2 || minimumGapMs <= 0) return history;

  const kept: MachinePositionHistoryEntry[] = [];
  let lastKeptMs: number | null = null;
  history.forEach((entry, index) => {
    const timeMs = timeOf(entry.reported_at);
    const isEnd = index === 0 || index === history.length - 1;
    if (isEnd || timeMs === null || lastKeptMs === null || timeMs - lastKeptMs >= minimumGapMs) {
      kept.push(entry);
      if (timeMs !== null) lastKeptMs = timeMs;
    }
  });
  return kept;
}

/** The id of the newest position: by report time, then by when it was received. */
export function latestHistoryId(history: MachinePositionHistoryEntry[]): string | null {
  let latest: MachinePositionHistoryEntry | null = null;
  for (const entry of history) {
    if (!latest) {
      latest = entry;
      continue;
    }
    const byReported = (timeOf(entry.reported_at) ?? 0) - (timeOf(latest.reported_at) ?? 0);
    if (byReported > 0 || (byReported === 0 && (timeOf(entry.received_at) ?? 0) > (timeOf(latest.received_at) ?? 0))) {
      latest = entry;
    }
  }
  return latest?.id ?? null;
}

/** The track as the map draws it: a point per position and, with two or more, a line through them. */
export function historyTrack(
  history: MachinePositionHistoryEntry[],
  selectedId: string | null,
  currentId: string | null,
): HistoryTrack {
  const features: HistoryTrack["features"] = history.map((entry) => ({
    type: "Feature",
    geometry: { type: "Point", coordinates: [entry.lng, entry.lat] },
    properties: {
      kind: "point",
      historyId: entry.id,
      selected: entry.id === selectedId,
      current: entry.id === currentId,
    },
  }));
  if (history.length > 1) {
    features.push({
      type: "Feature",
      geometry: { type: "LineString", coordinates: history.map((entry) => [entry.lng, entry.lat]) },
      properties: { kind: "line" },
    });
  }
  return { type: "FeatureCollection", features };
}

/** "45 min", "3 t", "3 t 20 min": the time between two positions. */
export function formatDurationBetween(from: string | undefined, to: string | undefined): string {
  const fromMs = timeOf(from);
  const toMs = timeOf(to);
  if (fromMs === null || toMs === null) return "-";

  const totalMinutes = Math.round(Math.abs(toMs - fromMs) / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours <= 0) return `${minutes} min`;
  if (minutes === 0) return `${hours} t`;
  return `${hours} t ${minutes} min`;
}

function timeOf(value: string | null | undefined): number | null {
  if (!value) return null;
  const timeMs = new Date(value).getTime();
  return Number.isNaN(timeMs) ? null : timeMs;
}
