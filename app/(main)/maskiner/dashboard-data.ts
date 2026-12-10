// The figures behind the Maskiner tab's dashboard.
//
// None of them are measured. The machines are the viewer's own, but they do not
// send operating hours, energy or emissions yet, so every such number is made
// up in this file, and so is each machine's drivetrain. That lets the dashboard
// show what it will look like once the machines send such figures. The view
// says so on the page, and only administrators are shown it.
//
// Everything is worked out from a machine's id and a day, with no clock and no
// random numbers, so the same machine and day always give the same figures.

const DAY_MS = 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// What is made up about a machine
// ---------------------------------------------------------------------------

export type Powertrain = "electric" | "hybrid" | "diesel";

export const POWERTRAIN_LABELS: Record<Powertrain, string> = {
  electric: "Elektrisk",
  hybrid: "Hybrid",
  diesel: "Diesel",
};

/** What a machine's figures are worked out from. None of it is known about the real machine. */
export type ExampleProfile = {
  powertrain: Powertrain;
  /** Operating hours on an ordinary working day. */
  dailyHours: number;
  /** Energy per hour of work, in kWh: fuel for a diesel engine, electricity for a battery. */
  kwhPerHour: number;
  /** The share of the operating hours that goes to idling. */
  idleShare: number;
  /** Sets the machine's rhythm apart from the others'. */
  seed: number;
};

/** Kg CO2 per kWh: diesel burnt in the engine, or electricity from the grid. */
const CO2_PER_KWH: Record<Powertrain, number> = { diesel: 0.266, hybrid: 0.266, electric: 0.02 };
/** How much of its working draw a machine uses while it idles. */
const IDLE_LOAD: Record<Powertrain, number> = { diesel: 0.25, hybrid: 0.15, electric: 0.04 };
/** The energy a diesel machine would have used for the same work, as a multiple of what this one used. */
const DIESEL_FACTOR: Record<Powertrain, number> = { diesel: 1, hybrid: 1.3, electric: 3.2 };
/** The lowest and the highest share of its hours a machine idles, by drivetrain. */
const IDLE_RANGE: Record<Powertrain, [number, number]> = { diesel: [0.16, 0.28], hybrid: [0.1, 0.18], electric: [0.04, 0.08] };

/** A whole number from a text, the same every time. */
function hashOf(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * The made-up drivetrain and workload of a machine, from its id. A machine
 * whose name says that it is electric or a hybrid is taken at its word; the
 * rest are spread, most of them on diesel.
 */
export function exampleProfile(id: string, name = ""): ExampleProfile {
  const seed = hashOf(id);
  const roll = (purpose: number) => noise(seed, 0, purpose);
  const drawn = roll(11);
  const powertrain: Powertrain = /electric|elektrisk|batteri/i.test(name)
    ? "electric"
    : /hybrid/i.test(name)
      ? "hybrid"
      : drawn < 0.18
        ? "electric"
        : drawn < 0.26
          ? "hybrid"
          : "diesel";
  // What a diesel engine in a machine of its size draws; the others need less for the same work.
  const dieselKwh = 40 + 100 * roll(12);
  const [idleLow, idleHigh] = IDLE_RANGE[powertrain];
  return {
    powertrain,
    dailyHours: 3.5 + 3.5 * roll(13),
    kwhPerHour: dieselKwh / DIESEL_FACTOR[powertrain],
    idleShare: idleLow + (idleHigh - idleLow) * roll(14),
    seed,
  };
}

// ---------------------------------------------------------------------------
// Days
// ---------------------------------------------------------------------------

// A day is counted as a number of days since 1 January 1970, so days can be
// added and subtracted without a clock or a time zone coming into it.

/** A day written "2026-12-03" as a day number. */
export function dayNumberOf(day: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return null;
  return Math.round(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / DAY_MS);
}

function dateOf(day: number) {
  const date = new Date(day * DAY_MS);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth(), date: date.getUTCDate() };
}

/** 0 for Monday, 6 for Sunday. */
function weekdayOf(day: number) {
  // Day 0 was a Thursday.
  return (((day + 3) % 7) + 7) % 7;
}

/** The first day of a month, where months are counted from year 0: year * 12 + month. */
function monthStart(monthIndex: number) {
  return Math.round(Date.UTC(Math.floor(monthIndex / 12), ((monthIndex % 12) + 12) % 12, 1) / DAY_MS);
}

/** The week number as it is counted in Norway: the week with the year's first Thursday is week 1. */
export function weekNumberOf(day: number): number {
  const thursday = day - weekdayOf(day) + 3;
  const yearStart = Math.round(Date.UTC(dateOf(thursday).year, 0, 1) / DAY_MS);
  return Math.floor((thursday - yearStart) / 7) + 1;
}

const WEEKDAYS = ["man.", "tir.", "ons.", "tor.", "fre.", "lør.", "søn."];
const MONTHS_SHORT = ["jan.", "feb.", "mars", "apr.", "mai", "juni", "juli", "aug.", "sep.", "okt.", "nov.", "des."];
const MONTHS_LONG = [
  "januar",
  "februar",
  "mars",
  "april",
  "mai",
  "juni",
  "juli",
  "august",
  "september",
  "oktober",
  "november",
  "desember",
];

const two = (value: number) => String(value).padStart(2, "0");

// ---------------------------------------------------------------------------
// Periods
// ---------------------------------------------------------------------------

export type PeriodKey = "2w" | "4w" | "12w" | "12m";
export type Granularity = "day" | "week" | "month";

export const PERIODS: Array<{ value: PeriodKey; label: string }> = [
  { value: "2w", label: "2 uker" },
  { value: "4w", label: "4 uker" },
  { value: "12w", label: "12 uker" },
  { value: "12m", label: "12 mnd" },
];

const GRANULARITIES: Array<{ value: Granularity; label: string }> = [
  { value: "day", label: "Dag" },
  { value: "week", label: "Uke" },
  { value: "month", label: "Måned" },
];

/** "per dag", for a heading. */
export const GRANULARITY_UNITS: Record<Granularity, string> = { day: "per dag", week: "per uke", month: "per måned" };

/** How many points a period gives when it is shown per day, week or month. */
const POINTS: Record<PeriodKey, Record<Granularity, number>> = {
  "2w": { day: 14, week: 2, month: 0 },
  "4w": { day: 28, week: 4, month: 1 },
  "12w": { day: 84, week: 12, month: 3 },
  "12m": { day: 365, week: 52, month: 12 },
};

const DEFAULT_GRANULARITY: Record<PeriodKey, Granularity> = { "2w": "day", "4w": "day", "12w": "week", "12m": "month" };

/** Fewer points than this is no trend, and more than MAX_POINTS do not fit in a small chart. */
export const MIN_POINTS = 4;
export const MAX_POINTS = 92;

function fits(period: PeriodKey, granularity: Granularity) {
  const points = POINTS[period][granularity];
  return points >= MIN_POINTS && points <= MAX_POINTS;
}

/** The choices of "Vis per" for a period. One that gives too few or too many points cannot be made, and says why. */
export function granularityChoices(
  period: PeriodKey,
): Array<{ value: Granularity; label: string; disabled?: boolean; title?: string }> {
  return GRANULARITIES.map((choice) => {
    if (fits(period, choice.value)) return choice;
    const tooFew = POINTS[period][choice.value] < MIN_POINTS;
    return {
      ...choice,
      disabled: true,
      title: tooFew ? "Gir for få punkter for denne perioden" : "Gir for mange punkter for denne perioden",
    };
  });
}

/** The granularity to show a period at: the one that is asked for when the period allows it, otherwise the period's own. */
export function resolveGranularity(period: PeriodKey, wanted: Granularity | null): Granularity {
  return wanted !== null && fits(period, wanted) ? wanted : DEFAULT_GRANULARITY[period];
}

/** A day, a week or a month of the period. */
export type Bucket = {
  key: string;
  /** Its first and last day, as day numbers. */
  first: number;
  last: number;
  /** "tir. 8. des. 2026", "Uke 49 · 30. nov.–6. des. 2026", "november 2026" */
  label: string;
  /** For the axis: "8. des.", "Uke 49", "nov." */
  shortLabel: string;
};

/**
 * The days, weeks or months of a period, oldest first.
 *
 * Only whole ones are included, so the last point is never a part of a day or
 * a week that looks like a fall: days run to and including yesterday, weeks to
 * last Sunday, months to the end of last month. `shift` 1 gives the period of
 * the same length just before, for comparing with.
 */
export function buildBuckets(period: PeriodKey, granularity: Granularity, today: string, shift = 0): Bucket[] {
  const todayNumber = dayNumberOf(today);
  const count = POINTS[period][granularity];
  if (todayNumber === null || count <= 0) return [];
  const steps = Array.from({ length: count }, (_, index) => count - 1 - index + shift * count);

  if (granularity === "day") {
    return steps.map((back) => dayBucket(todayNumber - 1 - back));
  }
  if (granularity === "week") {
    const lastMonday = todayNumber - weekdayOf(todayNumber) - 7;
    return steps.map((back) => weekBucket(lastMonday - 7 * back));
  }
  const { year, month } = dateOf(todayNumber);
  const lastMonth = year * 12 + month - 1;
  return steps.map((back) => monthBucket(lastMonth - back));
}

function dayBucket(day: number): Bucket {
  const { year, month, date } = dateOf(day);
  return {
    key: `d${day}`,
    first: day,
    last: day,
    label: `${WEEKDAYS[weekdayOf(day)]} ${date}. ${MONTHS_SHORT[month]} ${year}`,
    shortLabel: `${date}. ${MONTHS_SHORT[month]}`,
  };
}

function weekBucket(monday: number): Bucket {
  const sunday = monday + 6;
  const from = dateOf(monday);
  const to = dateOf(sunday);
  const week = weekNumberOf(monday);
  return {
    key: `w${monday}`,
    first: monday,
    last: sunday,
    label: `Uke ${week} · ${from.date}. ${MONTHS_SHORT[from.month]}–${to.date}. ${MONTHS_SHORT[to.month]} ${to.year}`,
    shortLabel: `Uke ${week}`,
  };
}

function monthBucket(monthIndex: number): Bucket {
  const first = monthStart(monthIndex);
  const { year, month } = dateOf(first);
  return {
    key: `m${monthIndex}`,
    first,
    last: monthStart(monthIndex + 1) - 1,
    label: `${MONTHS_LONG[month]} ${year}`,
    shortLabel: MONTHS_SHORT[month],
  };
}

/** The days a list of buckets spans: "26.11.–09.12.2026", with the year on both when they differ. */
export function rangeLabel(buckets: Bucket[]): string {
  if (buckets.length === 0) return "";
  const from = dateOf(buckets[0].first);
  const to = dateOf(buckets[buckets.length - 1].last);
  const start = `${two(from.date)}.${two(from.month + 1)}.${from.year === to.year ? "" : from.year}`;
  return `${start}–${two(to.date)}.${two(to.month + 1)}.${to.year}`;
}

// ---------------------------------------------------------------------------
// The made-up figures
// ---------------------------------------------------------------------------

export type Totals = {
  /** Operating hours, idling included. */
  hours: number;
  idleHours: number;
  /** Energy used, in kWh. */
  kwh: number;
  co2Kg: number;
  /** The operating hours that were run by electric machines. */
  electricHours: number;
  /** What the same work would have let out on diesel, in kg CO2. */
  dieselCo2Kg: number;
};

// While they are added up, the six figures are kept as six numbers in a row,
// in the order of Totals. A year for a couple of thousand machines is then
// summed without a new object for every machine and day.
const FIGURES = 6;

/** The six sums that start at `at`, as Totals. */
function totalsAt(sums: Float64Array, at = 0): Totals {
  return {
    hours: sums[at],
    idleHours: sums[at + 1],
    kwh: sums[at + 2],
    co2Kg: sums[at + 3],
    electricHours: sums[at + 4],
    dieselCo2Kg: sums[at + 5],
  };
}

/** A number from 0 up to 1 that looks random, and is the same every time for the same machine, day and purpose. */
function noise(seed: number, day: number, purpose: number): number {
  let x = (Math.imul(seed, 0x9e3779b1) ^ Math.imul(day, 0x85ebca6b) ^ Math.imul(purpose, 0xc2b2ae35)) >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/** How much of a normal day is worked on a day: nothing on public holidays, little over Christmas and in the summer holiday. */
function holidayShare(day: number) {
  const { month, date } = dateOf(day);
  if (month === 4 && (date === 1 || date === 17)) return 0;
  if ((month === 11 && date >= 22) || (month === 0 && date <= 2)) return 0.1;
  if (month === 6 && date >= 10) return 0.5;
  return 1;
}

/** What every machine has in common on a day: which weekday it is, and how much of a normal day is worked. */
type DayShape = { weekday: number; load: number };

// Worked out once per day and kept: a year for a couple of thousand machines asks for each day that many times.
const dayShapes = new Map<number, DayShape>();

function dayShapeOf(day: number): DayShape {
  let shape = dayShapes.get(day);
  if (!shape) {
    // Less is done in winter than in summer.
    const season = 0.82 + 0.18 * Math.cos((2 * Math.PI * (day - 196)) / 365.25);
    shape = { weekday: weekdayOf(day), load: season * holidayShare(day) };
    dayShapes.set(day, shape);
  }
  return shape;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Adds what a machine with this made-up profile did on one day to the six sums that start at `at`. */
function addDay(profile: ExampleProfile, day: number, sums: Float64Array, at: number) {
  const { weekday, load } = dayShapeOf(day);
  const { seed, powertrain } = profile;
  // Whole days Monday to Thursday, a shorter Friday, a short shift on some Saturdays, rest on Sunday.
  const rhythm = weekday < 4 ? 1 : weekday === 4 ? 0.85 : weekday === 5 && noise(seed, day, 1) < 0.35 ? 0.4 : 0;
  // Now and then a machine stands for a day: a service, or waiting for the next job.
  if (rhythm === 0 || load === 0 || noise(seed, day, 3) < 0.05) return;

  // The seed is a large number; a small one out of it sets the machine's waves apart from the others'.
  const phase = seed % 1000;
  // Each machine's job has its own slow swell, and no two days are alike.
  const swell = 1 + 0.12 * Math.sin(day / 19 + phase * 1.7);
  const scatter = 0.82 + 0.36 * noise(seed, day, 2);

  const hours = Math.min(14, profile.dailyHours * rhythm * load * swell * scatter);
  const idleHours = hours * clamp(profile.idleShare + 0.05 * Math.sin(day / 9 + phase), 0.02, 0.45);
  const kwh = (hours - idleHours + idleHours * IDLE_LOAD[powertrain]) * profile.kwhPerHour;

  sums[at] += hours;
  sums[at + 1] += idleHours;
  sums[at + 2] += kwh;
  sums[at + 3] += kwh * CO2_PER_KWH[powertrain];
  if (powertrain === "electric") sums[at + 4] += hours;
  sums[at + 5] += kwh * DIESEL_FACTOR[powertrain] * CO2_PER_KWH.diesel;
}

/** What a machine with this made-up profile did on one day. */
export function exampleDay(profile: ExampleProfile, day: number): Totals {
  const sums = new Float64Array(FIGURES);
  addDay(profile, day, sums, 0);
  return totalsAt(sums);
}

// ---------------------------------------------------------------------------
// The analysis
// ---------------------------------------------------------------------------

/** All the chosen machines together in one day, week or month. */
export type AnalysisPoint = Totals & Pick<Bucket, "key" | "label" | "shortLabel">;

/** One machine over the whole period. */
export type MachineSummary<T> = Totals & {
  machine: T;
  profile: ExampleProfile;
  /** The share of its operating hours that went to idling. */
  idleShare: number;
};

export type Analysis<T> = {
  points: AnalysisPoint[];
  total: Totals;
  /** The period of the same length just before this one. */
  previous: Totals;
  machines: MachineSummary<T>[];
  /** The days the period spans: "26.11.–09.12.2026". */
  range: string;
  /** The share of the operating hours that went to idling. */
  idleShare: number;
  /** The share of the operating hours that were run by electric machines. */
  electricShare: number;
  /** Kg CO2 less than the same work would have let out on diesel. */
  avoidedCo2Kg: number;
};

/**
 * The made-up figures of a set of machines over a period. `profileOf` gives
 * the profile that a machine's figures are worked out from.
 */
export function buildAnalysis<T>(
  machines: T[],
  profileOf: (machine: T) => ExampleProfile,
  period: PeriodKey,
  granularity: Granularity,
  today: string,
): Analysis<T> {
  const buckets = buildBuckets(period, granularity, today);
  const profiles = machines.map(profileOf);
  const width = buckets.length * FIGURES;
  const pointSums = new Float64Array(width);
  const totalSums = new Float64Array(FIGURES);
  // One machine's figures, bucket by bucket. Used again for the next machine.
  const machineSums = new Float64Array(width);

  const summaries = machines.map((machine, at): MachineSummary<T> => {
    const profile = profiles[at];
    machineSums.fill(0);
    for (let index = 0; index < buckets.length; index += 1) {
      const { first, last } = buckets[index];
      for (let day = first; day <= last; day += 1) addDay(profile, day, machineSums, index * FIGURES);
    }

    const sums = new Float64Array(FIGURES);
    for (let offset = 0; offset < width; offset += 1) {
      pointSums[offset] += machineSums[offset];
      sums[offset % FIGURES] += machineSums[offset];
    }
    for (let figure = 0; figure < FIGURES; figure += 1) totalSums[figure] += sums[figure];

    const summary = totalsAt(sums);
    return { ...summary, machine, profile, idleShare: shareOf(summary.idleHours, summary.hours) };
  });

  const previousSums = new Float64Array(FIGURES);
  for (const bucket of buildBuckets(period, granularity, today, 1)) {
    for (const profile of profiles) {
      for (let day = bucket.first; day <= bucket.last; day += 1) addDay(profile, day, previousSums, 0);
    }
  }

  const points = buckets.map(
    (bucket, index): AnalysisPoint => ({
      ...totalsAt(pointSums, index * FIGURES),
      key: bucket.key,
      label: bucket.label,
      shortLabel: bucket.shortLabel,
    }),
  );
  const total = totalsAt(totalSums);
  const previous = totalsAt(previousSums);

  return {
    points,
    total,
    previous,
    machines: summaries,
    range: rangeLabel(buckets),
    idleShare: shareOf(total.idleHours, total.hours),
    electricShare: shareOf(total.electricHours, total.hours),
    avoidedCo2Kg: Math.max(0, total.dieselCo2Kg - total.co2Kg),
  };
}

function shareOf(part: number, whole: number) {
  return whole > 0 ? part / whole : 0;
}

/** How much a figure has changed from the period before, as a fraction: 0.042 is 4.2 % up. Null when there is nothing to compare with. */
export function changeOf(current: number, previous: number): number | null {
  return previous > 0 ? (current - previous) / previous : null;
}

// ---------------------------------------------------------------------------
// How the figures are written
// ---------------------------------------------------------------------------

const whole = new Intl.NumberFormat("nb-NO", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("nb-NO", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const twoDecimals = new Intl.NumberFormat("nb-NO", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** One decimal below a hundred, none from there, and a plain zero. */
function compact(value: number) {
  if (value < 0.05) return "0";
  return value < 100 ? oneDecimal.format(value) : whole.format(value);
}

/** "0 t", "91,7 t", "1 284 t" */
export function formatHours(hours: number): string {
  return `${compact(hours)} t`;
}

/** "812 kWh", and from a thousand kWh "12,4 MWh". */
export function formatEnergy(kwh: number): string {
  return kwh < 1000 ? `${whole.format(kwh)} kWh` : `${compact(kwh / 1000)} MWh`;
}

/** "812 kg", and from a thousand kg "3,1 tonn". */
export function formatCo2(kg: number): string {
  return kg < 1000 ? `${whole.format(kg)} kg` : `${compact(kg / 1000)} tonn`;
}

/** A fraction as a percentage: "18 %". */
export function formatShare(fraction: number): string {
  return `${whole.format(fraction * 100)} %`;
}

/** A change as a signed percentage: "+4,2 %", "−2,0 %". Null when there is nothing to compare with. */
export function formatChange(change: number | null): string | null {
  if (change === null || !Number.isFinite(change)) return null;
  const percent = Math.round(change * 1000) / 10;
  const sign = percent > 0 ? "+" : percent < 0 ? "−" : "";
  return `${sign}${oneDecimal.format(Math.abs(percent))} %`;
}

// ---------------------------------------------------------------------------
// The charts
// ---------------------------------------------------------------------------

export type MetricKey = "hours" | "kwh" | "co2Kg";

export const METRICS: Array<{ key: MetricKey; title: string; format: (value: number) => string }> = [
  { key: "hours", title: "Driftstimer", format: formatHours },
  { key: "kwh", title: "Energibruk", format: formatEnergy },
  { key: "co2Kg", title: "CO2-utslipp", format: formatCo2 },
];

/** The unit an axis counts in, and how many of the figure's own unit go to one of it. */
export type AxisUnit = { unit: string; divisor: number };

/** An axis that reaches a thousand kWh or kg counts in MWh or tonnes, as the figures read off it are written from there. */
export function axisUnitOf(metric: MetricKey, max: number): AxisUnit {
  if (metric === "hours") return { unit: "timer", divisor: 1 };
  if (metric === "kwh") return max >= 1000 ? { unit: "MWh", divisor: 1000 } : { unit: "kWh", divisor: 1 };
  return max >= 1000 ? { unit: "tonn", divisor: 1000 } : { unit: "kg", divisor: 1 };
}

/**
 * Round numbers for an axis from 0 to at least `max`: three or four of them,
 * a step of 1, 2, 2.5 or 5 times a power of ten apart.
 */
export function niceTicks(max: number, target = 3): number[] {
  if (!(max > 0) || !Number.isFinite(max)) return [0, 1];
  const rough = max / target;
  const power = 10 ** Math.floor(Math.log10(rough));
  const unit = rough / power;
  const step = (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 2.5 ? 2.5 : unit <= 5 ? 5 : 10) * power;
  const count = Math.ceil(max / step - 1e-9);
  // Rounded, so 3 * 0.1 is written 0.3.
  return Array.from({ length: count + 1 }, (_, index) => Math.round(index * step * 1e9) / 1e9);
}

/** A number on an axis, with the decimals its step needs: "0", "2,5", "1 500". */
export function formatTick(value: number, step: number): string {
  if (value === 0) return "0";
  if (step >= 1 && Number.isInteger(step)) return whole.format(value);
  return step >= 0.1 ? oneDecimal.format(value) : twoDecimals.format(value);
}

/** Where a point lies along a plot that is `width` wide: the first at its left edge, the last at its right. */
export function pointX(index: number, count: number, width: number): number {
  return count <= 1 ? width / 2 : (index / (count - 1)) * width;
}

/** The point that lies closest to `x`. */
export function nearestPoint(x: number, count: number, width: number): number {
  if (count <= 1 || !(width > 0)) return 0;
  return clamp(Math.round((x / width) * (count - 1)), 0, count - 1);
}

/**
 * The points that get a label under the axis: as many as fit side by side when
 * a label needs `labelWidth`, evenly spread, and always the last one.
 */
export function labelledPoints(count: number, width: number, labelWidth: number): number[] {
  if (count <= 0) return [];
  const room = Math.max(1, Math.floor(width / Math.max(1, labelWidth)));
  const step = Math.max(1, Math.ceil(count / room));
  const labelled: number[] = [];
  for (let index = count - 1; index >= 0; index -= step) labelled.unshift(index);
  return labelled;
}

/** The line through the points, as the path of an SVG. */
export function linePath(xs: number[], ys: number[]): string {
  return xs.map((x, index) => `${index === 0 ? "M" : "L"}${round1(x)},${round1(ys[index])}`).join("");
}

const round1 = (value: number) => Math.round(value * 10) / 10;
