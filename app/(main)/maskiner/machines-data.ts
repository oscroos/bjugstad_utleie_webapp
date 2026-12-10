// What the Maskiner tab works with, and the calculations on it that need neither
// the database nor React: how a machine's positions are summed up to days of
// movement, which state its tracking is in, how the list is narrowed down, and
// what the key figures above it show.
//
// Movement comes from the tracking unit on the machine: its positions and, where
// the supplier sends one, its odometer. Operating hours, fuel and emissions are
// not received from any supplier, and nothing here stands in for them.

import { getAgreementDurationDays, getAgreementTiming, type AgreementTiming } from "@/lib/agreement-status";
import type { MachineAgreementSummary } from "@/types/machines";

// ---------------------------------------------------------------------------
// What the server sends
// ---------------------------------------------------------------------------

/** How many days back movement is shown for, today included. */
export const ACTIVITY_DAYS = 30;
/**
 * A machine that moved within this many days is "in movement"; one that has not
 * reported a position for as long is "not reporting".
 */
export const RECENT_DAYS = 7;
/** A machine that has stood still for this many days or more is counted as standing for long. */
export const LONG_STILL_DAYS = 14;
/** How far the odometer has to move in a day, in km, for the day to count as a day of movement. */
export const MOVED_KM = 0.05;
/**
 * For a machine without an odometer: how far apart the day's positions have to
 * lie, in km. The positions of a machine at rest scatter less than this.
 */
export const MOVED_SPAN_KM = 0.1;

const DAY_MS = 24 * 60 * 60 * 1000;

/** A machine as the Maskiner tab receives it. Empty fields are left out, so the page stays small with a couple of thousand machines. */
export type OverviewMachine = {
  id: string;
  name: string;
  /** The manufacturer, when known. */
  oem?: string;
  category?: string;
  registrationNumber?: string;
  /** True when the machine has reported a position at some time. */
  tracked?: true;
  /** When its last known position was reported, as an ISO time. */
  seenAt?: string;
  /** The control date registered on the machine, as a day: "2026-03-12". */
  controlDate?: string;
  /** The rental agreement the machine is on now: an id in MachineOverviewPayload.agreements. */
  agreementId?: string;
};

/** A project in the portal, for putting a name on the project numbers written on the agreements. */
export type OverviewProject = { id: string; customerId: number; projectNumber: string; name: string };

/** One machine's movement over the days of the period, oldest day first. */
export type MachineActivity = {
  /**
   * One character per day: "1" the machine moved, "0" it reported positions but
   * stayed where it was, "-" it reported nothing.
   */
  days: string;
  /** Km per day from the machine's odometer. Left out when its supplier sends no odometer. */
  km?: number[];
};

export type OverviewActivity = {
  /** The first day of the period: "2026-11-11". The last one is the day the list was fetched. */
  firstDay: string;
  /** The machines that reported a position in the period, by id. */
  byMachine: Record<string, MachineActivity>;
};

export type MachineOverviewPayload = {
  machines: OverviewMachine[];
  /** The rental agreements the machines point to, each one once. */
  agreements: MachineAgreementSummary[];
  /** The projects in the portal that the viewer may open. */
  projects: OverviewProject[];
  /** Null when the movement could not be fetched; the rest of the list stands. */
  activity: OverviewActivity | null;
  /** True when the rental agreements could not be fetched for a viewer who sees machines without them. */
  agreementsMissing: boolean;
  /** When the list was put together, as an ISO time. Ages in the list are counted from here. */
  fetchedAt: string;
};

// ---------------------------------------------------------------------------
// From positions to days of movement (runs on the server)
// ---------------------------------------------------------------------------

/** One machine on one day, as the database sums up its positions. */
export type ActivityDayRow = {
  machineId: string;
  /** "2026-12-03", the day in Norwegian time. */
  day: string;
  /** How far the odometer moved that day, in km. Null when no position that day carried an odometer value. */
  km: number | null;
  /** The box around the day's positions. */
  latMin: number;
  latMax: number;
  lngMin: number;
  lngMax: number;
};

/** The movement of every machine in the rows, laid out over the days from `firstDay`. Days outside the period are dropped. */
export function buildActivity(rows: ActivityDayRow[], firstDay: string, days: number = ACTIVITY_DAYS): OverviewActivity {
  const first = dayNumber(firstDay);
  const working = new Map<string, { days: string[]; km: number[]; hasOdometer: boolean }>();

  for (const row of rows) {
    const index = first === null ? -1 : (dayNumber(row.day) ?? Number.NaN) - first;
    if (!(index >= 0 && index < days)) continue;

    let entry = working.get(row.machineId);
    if (!entry) {
      entry = { days: Array<string>(days).fill("-"), km: Array<number>(days).fill(0), hasOdometer: false };
      working.set(row.machineId, entry);
    }

    const km = row.km !== null && Number.isFinite(row.km) ? Math.max(0, row.km) : null;
    let moved: boolean;
    if (km !== null) {
      entry.hasOdometer = true;
      entry.km[index] = Math.round(km * 100) / 100;
      moved = km >= MOVED_KM;
    } else {
      moved = spanKm(row.latMin, row.latMax, row.lngMin, row.lngMax) >= MOVED_SPAN_KM;
    }
    entry.days[index] = moved ? "1" : "0";
  }

  const byMachine: Record<string, MachineActivity> = {};
  for (const [machineId, entry] of working) {
    byMachine[machineId] = entry.hasOdometer ? { days: entry.days.join(""), km: entry.km } : { days: entry.days.join("") };
  }
  return { firstDay, byMachine };
}

/** The diagonal of a box of positions, in km. Exact enough over the few hundred metres it is used for. */
export function spanKm(latMin: number, latMax: number, lngMin: number, lngMax: number): number {
  const north = (latMax - latMin) * 111.32;
  const east = (lngMax - lngMin) * 111.32 * Math.cos((((latMin + latMax) / 2) * Math.PI) / 180);
  const span = Math.hypot(north, east);
  return Number.isFinite(span) ? span : 0;
}

/**
 * For a viewer who sees machines without rental agreements (a super admin): the
 * agreement each machine is on, by machine id. A machine on several running
 * agreements gets the one that started last, as in the list a customer sees.
 */
export function newestAgreementPerMachine<
  A extends { startDate?: string | null; endDate?: string | null; machines?: Array<{ id?: string | number }> | null },
>(agreements: A[]): Map<string, A> {
  const chosen = new Map<string, A>();
  for (const agreement of agreements) {
    for (const machine of agreement.machines ?? []) {
      const id = machine?.id === undefined || machine.id === null ? "" : String(machine.id).trim();
      if (!id) continue;
      const current = chosen.get(id);
      if (!current || startsLater(agreement, current)) chosen.set(id, agreement);
    }
  }
  return chosen;
}

function startsLater(a: { startDate?: string | null; endDate?: string | null }, b: { startDate?: string | null; endDate?: string | null }) {
  const byStart = (timeOf(a.startDate) ?? 0) - (timeOf(b.startDate) ?? 0);
  if (byStart !== 0) return byStart > 0;
  return (timeOf(a.endDate) ?? 0) > (timeOf(b.endDate) ?? 0);
}

// ---------------------------------------------------------------------------
// The list as the page shows it
// ---------------------------------------------------------------------------

/**
 * What is known about a machine from its tracking unit:
 * - moving: it moved within the last RECENT_DAYS days
 * - still: it reports positions, but has not moved in that time
 * - reporting: it reports positions, and nothing is known about its movement
 * - silent: it has reported positions before, but not within the last RECENT_DAYS days
 * - untracked: it has never reported a position
 */
export type TrackingStatus = "moving" | "still" | "reporting" | "silent" | "untracked";

/** The project an agreement is marked with. */
export type ProjectRef = {
  /** Customer and project number together: the same number at two customers is two projects. */
  key: string;
  /** The number as it is written on the agreement, or in the portal. */
  number: string;
  /** The project in the portal with that number at that customer, when there is one. */
  portalId: string | null;
  name: string | null;
  /** "1042 · Bjørvika trinn 2", or just the number. */
  label: string;
  customerId: number | null;
};

export type MachineRow = {
  machine: OverviewMachine;
  agreement: MachineAgreementSummary | null;
  /** Who rents the machine, from the agreement. */
  renter: string | null;
  /** The renter as the filter knows it: the customer's id. */
  renterKey: string | null;
  project: ProjectRef | null;
  /** Where the agreement is in its life. Null without an agreement. */
  timing: AgreementTiming | null;
  /** Whole days the agreement has run. */
  durationDays: number | null;
  status: TrackingStatus;
  seenAtMs: number | null;
  /** Whole days since the machine last moved, 0 for today. Null when it did not move in the period, or nothing is known. */
  idleDays: number | null;
  /** The days in the period on which the machine moved. */
  movedDays: number;
  /** Km over the period. Null without an odometer. */
  km: number | null;
  /**
   * One value per day of the period, oldest first: km that day, or where there
   * is no odometer 1 for a day of movement. Null when the machine reported
   * nothing in the period.
   */
  bars: number[] | null;
  /** MachineActivity.days: what is known of each day. Null like `bars`. */
  days: string | null;
  controlMs: number | null;
  /** Everything the search field looks in, lower case. */
  searchText: string;
};

export type OverviewModel = {
  rows: MachineRow[];
  /** The days of the period as they are named on the bars, oldest first: "03.12". */
  dayLabels: string[];
  /** False when the movement could not be fetched. */
  hasActivity: boolean;
  /** Whether any machine is on a rental agreement. */
  hasAgreements: boolean;
  /** Whether any machine is not: only a viewer of the whole register sees those. */
  hasUnrented: boolean;
  hasSeveralRenters: boolean;
  /** The viewer's projects in the portal. */
  portalProjects: ProjectRef[];
};

export function buildOverviewModel(payload: MachineOverviewPayload, now: Date = new Date(payload.fetchedAt)): OverviewModel {
  const nowMs = now.getTime();
  const agreements = new Map(payload.agreements.map((agreement) => [agreement.id, agreement]));

  const portalProjects = payload.projects.map((project): ProjectRef => {
    const number = project.projectNumber.trim();
    return {
      key: projectKey(project.customerId, number),
      number,
      portalId: project.id,
      name: project.name,
      label: [number, project.name.trim()].filter(Boolean).join(" · "),
      customerId: project.customerId,
    };
  });
  const portalByKey = new Map(portalProjects.map((project) => [project.key, project]));

  const rows = payload.machines.map((machine): MachineRow => {
    const agreement = machine.agreementId ? (agreements.get(machine.agreementId) ?? null) : null;
    const renter = renterOf(agreement);
    const project = projectOf(agreement, portalByKey);
    const activity = payload.activity?.byMachine[machine.id] ?? null;
    const seenAtMs = timeOf(machine.seenAt);

    const lastMoved = activity ? activity.days.lastIndexOf("1") : -1;
    const idleDays = activity && lastMoved >= 0 ? activity.days.length - 1 - lastMoved : null;
    const km = activity?.km ? Math.round(activity.km.reduce((sum, value) => sum + value, 0) * 100) / 100 : null;

    return {
      machine,
      agreement,
      renter,
      renterKey: agreement?.customerId != null ? String(agreement.customerId) : renter,
      project,
      timing: agreement ? getAgreementTiming(agreement.startDate, agreement.endDate, now) : null,
      durationDays: agreement ? getAgreementDurationDays(agreement.startDate, agreement.endDate, now) : null,
      status: trackingStatusOf(Boolean(machine.tracked), seenAtMs, activity !== null, idleDays, nowMs),
      seenAtMs,
      idleDays,
      movedDays: activity ? countOf(activity.days, "1") : 0,
      km,
      bars: activity ? (activity.km ?? [...activity.days].map((day) => (day === "1" ? 1 : 0))) : null,
      days: activity?.days ?? null,
      controlMs: timeOf(machine.controlDate),
      searchText: [
        machine.name,
        machine.id,
        machine.oem,
        machine.category,
        machine.registrationNumber,
        agreement?.id,
        renter,
        project?.label,
        agreement?.location,
      ]
        .filter((part) => part !== null && part !== undefined && part !== "")
        .join(" ")
        .toLowerCase(),
    };
  });

  const renters = new Set(rows.map((row) => row.renterKey).filter((key): key is string => key !== null));

  return {
    rows,
    dayLabels: dayLabelsFrom(payload.activity?.firstDay ?? null, ACTIVITY_DAYS),
    hasActivity: payload.activity !== null,
    hasAgreements: rows.some((row) => row.agreement),
    hasUnrented: rows.some((row) => !row.agreement),
    hasSeveralRenters: renters.size > 1,
    portalProjects,
  };
}

export function trackingStatusOf(
  tracked: boolean,
  seenAtMs: number | null,
  movementKnown: boolean,
  idleDays: number | null,
  nowMs: number,
): TrackingStatus {
  if (!tracked) return "untracked";
  if (seenAtMs === null || nowMs - seenAtMs > RECENT_DAYS * DAY_MS) return "silent";
  if (!movementKnown) return "reporting";
  return idleDays !== null && idleDays < RECENT_DAYS ? "moving" : "still";
}

/**
 * A number to sort the status column by: the machines that moved last come
 * first, then those that stand still by how long they have stood, then those
 * that only report, then the silent ones by how long they have been silent.
 * Machines without tracking have no number, and sort last either way.
 */
export function statusRank(row: MachineRow, nowMs: number): number | null {
  switch (row.status) {
    case "moving":
      return row.idleDays ?? 0;
    case "still":
      return row.idleDays ?? ACTIVITY_DAYS;
    case "reporting":
      return 100;
    case "silent":
      return 200 + (row.seenAtMs === null ? 100_000 : Math.floor((nowMs - row.seenAtMs) / DAY_MS));
    case "untracked":
      return null;
  }
}

function renterOf(agreement: MachineAgreementSummary | null) {
  if (!agreement) return null;
  const name = agreement.customerName?.trim();
  if (name) return name;
  return agreement.customerId != null ? `Kunde ${agreement.customerId}` : null;
}

function projectOf(agreement: MachineAgreementSummary | null, portalByKey: Map<string, ProjectRef>): ProjectRef | null {
  const number = agreement?.projectNumber?.trim();
  if (!agreement || !number) return null;
  const customerId = agreement.customerId ?? null;
  const key = projectKey(customerId, number);
  return portalByKey.get(key) ?? { key, number, portalId: null, name: null, label: number, customerId };
}

/** Project numbers are matched as on a project's own page: per customer, without regard to case or spaces around them. */
function projectKey(customerId: number | null, projectNumber: string) {
  return `${customerId ?? ""}|${projectNumber.trim().toLowerCase()}`;
}

// ---------------------------------------------------------------------------
// Narrowing the list down
// ---------------------------------------------------------------------------

/** Whether a machine is on a rental agreement now. */
export type RentalScope = "all" | "rented" | "unrented";

/** What the whole page is narrowed down to: the key figures and the list both follow it. */
export type OverviewScope = {
  /** A MachineRow.renterKey. */
  renter: string | null;
  /** A ProjectRef.key, or NO_PROJECT. */
  project: string | null;
  category: string | null;
  rental: RentalScope;
};

/** The project choice for machines whose agreement carries no project number, and machines without an agreement. */
export const NO_PROJECT = "none";

export const EMPTY_SCOPE: OverviewScope = { renter: null, project: null, category: null, rental: "all" };

export function isScoped(scope: OverviewScope) {
  return scope.renter !== null || scope.project !== null || scope.category !== null || scope.rental !== "all";
}

/** Whether a row is within the scope. With `except`, that one part of the scope is left out of the test. */
export function inScope(row: MachineRow, scope: OverviewScope, except?: keyof OverviewScope): boolean {
  if (except !== "renter" && scope.renter !== null && row.renterKey !== scope.renter) return false;
  if (except !== "project" && scope.project !== null) {
    if (scope.project === NO_PROJECT ? row.project !== null : row.project?.key !== scope.project) return false;
  }
  if (except !== "category" && scope.category !== null && row.machine.category !== scope.category) return false;
  if (except !== "rental" && scope.rental !== "all" && (scope.rental === "rented") !== (row.agreement !== null)) return false;
  return true;
}

export type ScopeOption = {
  value: string;
  label: string;
  /** How many machines the choice gives, with the rest of the scope as it is. */
  count: number;
  /** A word to tell two choices with the same label apart. */
  hint?: string;
};

export type ScopeOptions = {
  renters: ScopeOption[];
  projects: ScopeOption[];
  categories: ScopeOption[];
  rental: Record<RentalScope, number>;
};

const collator = new Intl.Collator("nb-NO", { numeric: true, sensitivity: "base" });

/**
 * The choices of each filter. A choice's count is what it would give with the
 * other filters as they are, so a filter never offers a count that it cannot keep.
 */
export function scopeOptions(model: OverviewModel, scope: OverviewScope): ScopeOptions {
  const renters = new Map<string, ScopeOption>();
  const projects = new Map<string, ScopeOption>();
  const categories = new Map<string, ScopeOption>();
  const rental: Record<RentalScope, number> = { all: 0, rented: 0, unrented: 0 };
  // The customer's name tells two projects with the same number apart.
  const nameCustomer = model.hasSeveralRenters && scope.renter === null;
  let withoutProject = 0;

  const bump = (options: Map<string, ScopeOption>, value: string, label: string, hint?: string) => {
    const option = options.get(value);
    if (option) option.count += 1;
    else options.set(value, hint ? { value, label, count: 1, hint } : { value, label, count: 1 });
  };

  for (const row of model.rows) {
    if (row.renterKey !== null && inScope(row, scope, "renter")) bump(renters, row.renterKey, row.renter ?? row.renterKey);
    if (inScope(row, scope, "project")) {
      if (row.project) bump(projects, row.project.key, row.project.label, nameCustomer ? (row.renter ?? undefined) : undefined);
      else withoutProject += 1;
    }
    if (row.machine.category && inScope(row, scope, "category")) bump(categories, row.machine.category, row.machine.category);
    if (inScope(row, scope, "rental")) {
      rental.all += 1;
      rental[row.agreement ? "rented" : "unrented"] += 1;
    }
  }

  // The viewer's projects in the portal are offered also when no machine is on
  // them, so that looking for a project gives an answer and not a missing choice.
  for (const project of model.portalProjects) {
    if (projects.has(project.key)) continue;
    if (scope.renter !== null && String(project.customerId) !== scope.renter) continue;
    projects.set(project.key, { value: project.key, label: project.label, count: 0 });
  }

  const sorted = (options: Map<string, ScopeOption>) => [...options.values()].sort((a, b) => collator.compare(a.label, b.label));
  const projectOptions = sorted(projects);
  // Only where it tells something apart: with no project numbers at all, the choice says nothing.
  if (withoutProject > 0 && projectOptions.length > 0) {
    projectOptions.push({ value: NO_PROJECT, label: "Uten prosjekt", count: withoutProject });
  }

  return { renters: sorted(renters), projects: projectOptions, categories: sorted(categories), rental };
}

/** A machine on an agreement that is not in the machine register has a made-up id, which says nothing. */
export function isRegistered(row: MachineRow) {
  return !row.machine.id.startsWith("unknown-");
}

/**
 * The machines to pick among by hand, by name. The id comes after the name: it
 * tells two machines of the same model apart, and can be searched for.
 */
export function machineOptions(rows: MachineRow[]): Array<{ value: string; label: string; hint?: string }> {
  return rows
    .map((row) =>
      isRegistered(row)
        ? { value: row.machine.id, label: row.machine.name, hint: row.machine.id }
        : { value: row.machine.id, label: row.machine.name },
    )
    .sort((a, b) => collator.compare(a.label, b.label) || collator.compare(a.value, b.value));
}

/** The rows that are picked by hand, or all of them when none are (`picked` is null). */
export function pickedRows(rows: MachineRow[], picked: string[] | null): MachineRow[] {
  if (picked === null) return rows;
  const chosen = new Set(picked);
  return rows.filter((row) => chosen.has(row.machine.id));
}

/** The status filter above the list. */
export type StatusView = "all" | TrackingStatus;

export function statusCounts(rows: MachineRow[]): Record<StatusView, number> {
  const counts: Record<StatusView, number> = { all: rows.length, moving: 0, still: 0, reporting: 0, silent: 0, untracked: 0 };
  for (const row of rows) counts[row.status] += 1;
  return counts;
}

// ---------------------------------------------------------------------------
// Key figures
// ---------------------------------------------------------------------------

export type OverviewFigures = {
  machines: number;
  /** Machines on a rental agreement, and how many agreements they are spread over. */
  rented: number;
  agreements: number;
  moving: number;
  still: number;
  /** Of those standing still: the ones that have stood for LONG_STILL_DAYS days or more. */
  stillLong: number;
  /** Km over the period, all machines with an odometer together. */
  km: number;
  withOdometer: number;
};

export function figuresOf(rows: MachineRow[]): OverviewFigures {
  const figures: OverviewFigures = {
    machines: rows.length,
    rented: 0,
    agreements: 0,
    moving: 0,
    still: 0,
    stillLong: 0,
    km: 0,
    withOdometer: 0,
  };
  const agreements = new Set<string>();

  for (const row of rows) {
    if (row.agreement) {
      figures.rented += 1;
      agreements.add(row.agreement.id);
    }
    if (row.status === "moving") figures.moving += 1;
    if (row.status === "still") {
      figures.still += 1;
      if (row.idleDays === null || row.idleDays >= LONG_STILL_DAYS) figures.stillLong += 1;
    }
    if (row.km !== null) {
      figures.withOdometer += 1;
      figures.km += row.km;
    }
  }

  figures.agreements = agreements.size;
  figures.km = Math.round(figures.km * 10) / 10;
  return figures;
}

// ---------------------------------------------------------------------------
// How things are written
// ---------------------------------------------------------------------------

const wholeNumber = new Intl.NumberFormat("nb-NO", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("nb-NO", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** "0 km", "0,4 km", "28,7 km", "1 240 km": one decimal below a hundred km, none above, and a plain zero. */
export function formatKm(km: number): string {
  if (km < 0.05) return "0 km";
  return `${km < 100 ? oneDecimal.format(km) : wholeNumber.format(km)} km`;
}

/** How long ago something was, counted from `nowMs`: "nå", "12 min siden", "3 t siden", "5 d siden", and a date beyond a month. */
export function formatAgo(thenMs: number, nowMs: number): string {
  const minutes = Math.floor((nowMs - thenMs) / 60000);
  if (minutes < 1) return "nå";
  if (minutes < 60) return `${minutes} min siden`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} t siden`;
  const days = Math.floor(hours / 24);
  if (days <= 30) return `${days} d siden`;
  return formatDay(thenMs) ?? "-";
}

/** How long a machine has stood still: "8 d", or "30+ d" when it did not move in the period at all. */
export function formatIdle(idleDays: number | null, days: number = ACTIVITY_DAYS): string {
  return idleDays === null ? `${days}+ d` : `${idleDays} d`;
}

// Dates are written in Norwegian time whatever the clock of the computer is set
// to, so the server and the browser always write the same thing.
const osloParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Oslo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function partsOf(value: string | number | null | undefined) {
  if (value === null || value === undefined || value === "") return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const parts: Record<string, string> = {};
  for (const part of osloParts.formatToParts(date)) parts[part.type] = part.value;
  return parts;
}

/** "03.12.2026" */
export function formatDay(value: string | number | null | undefined): string | null {
  const parts = partsOf(value);
  return parts ? `${parts.day}.${parts.month}.${parts.year}` : null;
}

/** "03.12.2026 kl. 14:05" */
export function formatDayTime(value: string | number | null | undefined): string | null {
  const parts = partsOf(value);
  return parts ? `${parts.day}.${parts.month}.${parts.year} kl. ${parts.hour}:${parts.minute}` : null;
}

/** A day written "2026-03-12" as "12.03.2026". */
export function formatPlainDay(day: string | null | undefined): string | null {
  const match = day ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(day) : null;
  return match ? `${match[3]}.${match[2]}.${match[1]}` : null;
}

/** The day in Norwegian time: "2026-12-03". */
export function osloDay(date: Date): string {
  const parts = partsOf(date.getTime());
  return parts ? `${parts.year}-${parts.month}-${parts.day}` : "";
}

/** The day `count` days before or after a day written "2026-12-03". */
export function shiftDay(day: string, count: number): string {
  const number = dayNumber(day);
  return number === null ? day : new Date((number + count) * DAY_MS).toISOString().slice(0, 10);
}

/** "03.12" for each day of the period, oldest first. Empty labels when the period is not known. */
function dayLabelsFrom(firstDay: string | null, days: number): string[] {
  const first = firstDay ? dayNumber(firstDay) : null;
  return Array.from({ length: days }, (_, index) => {
    if (first === null) return "";
    const day = new Date((first + index) * DAY_MS).toISOString();
    return `${day.slice(8, 10)}.${day.slice(5, 7)}`;
  });
}

/** A day written "2026-12-03" as a count of days, so two days can be subtracted. */
function dayNumber(day: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  return Math.round(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / DAY_MS);
}

function timeOf(value: string | null | undefined): number | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

function countOf(text: string, character: string) {
  let count = 0;
  for (const each of text) if (each === character) count += 1;
  return count;
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

export const TRACKING_LABELS: Record<TrackingStatus, string> = {
  moving: "I bevegelse",
  still: "Står stille",
  reporting: "Rapporterer",
  silent: "Rapporterer ikke",
  untracked: "Uten sporing",
};

/**
 * The rows as a file for a spreadsheet: semicolons between the columns, as
 * Norwegian Excel expects, and a line per machine.
 */
export function overviewCsv(rows: MachineRow[]): string {
  const header = [
    "ID",
    "Maskin",
    "Merke",
    "Kategori",
    "Registreringsnummer",
    "Status",
    "Sist sett",
    `Kjørt siste ${ACTIVITY_DAYS} dager (km)`,
    `Dager med kjøring siste ${ACTIVITY_DAYS} dager`,
    "Avtale",
    "Leietaker",
    "Prosjektnummer",
    "Prosjekt",
    "Leiestart",
    "Leieslutt",
    "Kontrolldato",
  ];

  const lines = rows.map((row) => [
    row.machine.id,
    row.machine.name,
    row.machine.oem,
    row.machine.category,
    row.machine.registrationNumber,
    TRACKING_LABELS[row.status],
    formatDayTime(row.machine.seenAt),
    row.km === null ? null : row.km.toFixed(2).replace(".", ","),
    row.bars ? row.movedDays : null,
    row.agreement?.id,
    row.renter,
    row.project?.number,
    row.project?.name,
    formatDay(row.agreement?.startDate),
    formatDay(row.agreement?.endDate),
    formatPlainDay(row.machine.controlDate),
  ]);

  return [header, ...lines].map((line) => line.map(csvCell).join(";")).join("\r\n");
}

function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  // A cell that starts like a formula would be run by the spreadsheet; the apostrophe makes it plain text.
  if (/^[=+\-@\t\r]/.test(text) && typeof value !== "number") text = `'${text}`;
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
