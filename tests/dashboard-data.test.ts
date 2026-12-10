import { describe, expect, it } from "vitest";
import {
  MAX_POINTS,
  MIN_POINTS,
  axisUnitOf,
  buildAnalysis,
  buildBuckets,
  changeOf,
  dayNumberOf,
  exampleDay,
  exampleProfile,
  formatChange,
  formatCo2,
  formatEnergy,
  formatHours,
  formatShare,
  formatTick,
  granularityChoices,
  labelledPoints,
  linePath,
  nearestPoint,
  niceTicks,
  pointX,
  rangeLabel,
  resolveGranularity,
  weekNumberOf,
  type Granularity,
  type PeriodKey,
} from "@/app/(main)/maskiner/dashboard-data";

// The dashboard shows made-up figures for the viewer's machines. These tests
// are about the calendar behind it and the sums, not about the figures themselves.

// A Thursday.
const TODAY = "2026-12-10";
const day = (text: string) => {
  const number = dayNumberOf(text);
  if (number === null) throw new Error(`Not a day: ${text}`);
  return number;
};

/** The no-break spaces of Norwegian numbers, written as ordinary ones. */
const plain = (text: string | null) => (text ?? "").replace(/\s/g, " ");

describe("the periods of the dashboard", () => {
  it("shows days up to and including yesterday", () => {
    const buckets = buildBuckets("2w", "day", TODAY);
    expect(buckets).toHaveLength(14);
    expect(buckets[0]).toMatchObject({ first: day("2026-11-26"), last: day("2026-11-26") });
    expect(buckets[13]).toEqual({
      key: `d${day("2026-12-09")}`,
      first: day("2026-12-09"),
      last: day("2026-12-09"),
      label: "ons. 9. des. 2026",
      shortLabel: "9. des.",
    });
  });

  it("shows whole weeks, Monday to Sunday, up to last Sunday", () => {
    const buckets = buildBuckets("4w", "week", TODAY);
    expect(buckets.map((bucket) => bucket.shortLabel)).toEqual(["Uke 46", "Uke 47", "Uke 48", "Uke 49"]);
    expect(buckets[3]).toMatchObject({
      first: day("2026-11-30"),
      last: day("2026-12-06"),
      label: "Uke 49 · 30. nov.–6. des. 2026",
    });
    // On a Monday the week that has just ended is the last one.
    const onMonday = buildBuckets("4w", "week", "2026-12-07");
    expect(onMonday[3]).toMatchObject({ first: day("2026-11-30"), last: day("2026-12-06") });
    // On a Sunday the week is not over yet.
    const onSunday = buildBuckets("4w", "week", "2026-12-06");
    expect(onSunday[3]).toMatchObject({ first: day("2026-11-23"), last: day("2026-11-29") });
  });

  it("shows whole calendar months, up to the end of last month", () => {
    const buckets = buildBuckets("12m", "month", TODAY);
    expect(buckets).toHaveLength(12);
    expect(buckets[0]).toMatchObject({ first: day("2025-12-01"), last: day("2025-12-31"), label: "desember 2025", shortLabel: "des." });
    expect(buckets[2]).toMatchObject({ first: day("2026-02-01"), last: day("2026-02-28"), label: "februar 2026" });
    expect(buckets[11]).toMatchObject({ first: day("2026-11-01"), last: day("2026-11-30"), label: "november 2026", shortLabel: "nov." });
    // In January the last whole month is in the year before.
    expect(buildBuckets("12m", "month", "2027-01-15")[11]).toMatchObject({ first: day("2026-12-01"), last: day("2026-12-31") });
  });

  it("gives the period just before, of the same length, for comparing with", () => {
    for (const [period, granularity] of [
      ["2w", "day"],
      ["12w", "week"],
      ["12m", "month"],
    ] as Array<[PeriodKey, Granularity]>) {
      const current = buildBuckets(period, granularity, TODAY);
      const before = buildBuckets(period, granularity, TODAY, 1);
      expect(before).toHaveLength(current.length);
      expect(before[before.length - 1].last + 1).toBe(current[0].first);
      // Each bucket starts where the one before it ended.
      for (let index = 1; index < current.length; index += 1) {
        expect(current[index].first).toBe(current[index - 1].last + 1);
      }
    }
  });

  it("has nothing to show for a day it cannot read, or a period without points", () => {
    expect(buildBuckets("2w", "day", "i dag")).toEqual([]);
    expect(buildBuckets("2w", "month", TODAY)).toEqual([]);
  });

  it("counts weeks as they are counted in Norway", () => {
    expect(weekNumberOf(day("2026-01-01"))).toBe(1);
    expect(weekNumberOf(day("2026-12-10"))).toBe(50);
    // 2026 has 53 weeks, and the first days of 2027 belong to the last of them.
    expect(weekNumberOf(day("2026-12-28"))).toBe(53);
    expect(weekNumberOf(day("2027-01-03"))).toBe(53);
    expect(weekNumberOf(day("2027-01-04"))).toBe(1);
    expect(weekNumberOf(day("2024-12-30"))).toBe(1);
  });

  it("writes the span of a period, with both years when it crosses New Year", () => {
    expect(rangeLabel(buildBuckets("2w", "day", TODAY))).toBe("26.11.–09.12.2026");
    expect(rangeLabel(buildBuckets("12m", "month", TODAY))).toBe("01.12.2025–30.11.2026");
    expect(rangeLabel([])).toBe("");
  });

  it("offers per day, week or month only where it gives a readable number of points", () => {
    const allowed = (period: PeriodKey) =>
      granularityChoices(period)
        .filter((choice) => !choice.disabled)
        .map((choice) => choice.value);
    expect(allowed("2w")).toEqual(["day"]);
    expect(allowed("4w")).toEqual(["day", "week"]);
    expect(allowed("12w")).toEqual(["day", "week"]);
    expect(allowed("12m")).toEqual(["week", "month"]);

    expect(granularityChoices("2w")[1]).toMatchObject({ value: "week", disabled: true, title: "Gir for få punkter for denne perioden" });
    expect(granularityChoices("12m")[0]).toMatchObject({ value: "day", disabled: true, title: "Gir for mange punkter for denne perioden" });

    for (const period of ["2w", "4w", "12w", "12m"] as PeriodKey[]) {
      for (const granularity of allowed(period)) {
        const points = buildBuckets(period, granularity, TODAY).length;
        expect(points).toBeGreaterThanOrEqual(MIN_POINTS);
        expect(points).toBeLessThanOrEqual(MAX_POINTS);
      }
    }
  });

  it("shows a period at its own granularity unless another one is asked for and fits", () => {
    expect(resolveGranularity("4w", null)).toBe("day");
    expect(resolveGranularity("12w", null)).toBe("week");
    expect(resolveGranularity("12m", null)).toBe("month");
    expect(resolveGranularity("12w", "day")).toBe("day");
    expect(resolveGranularity("12m", "week")).toBe("week");
    expect(resolveGranularity("12m", "day")).toBe("month");
    expect(resolveGranularity("2w", "month")).toBe("day");
  });
});

// Machines as the dashboard is handed them: an id and a name, both made up here.
type TestMachine = { id: string; name: string };
const MACHINES: TestMachine[] = [
  { id: "2101", name: "CAT - 320 (2022)" },
  { id: "2104", name: "Volvo - ECR25 Electric (2023)" },
  { id: "2107", name: "Volvo - EC300E Hybrid (2022)" },
  { id: "2110", name: "Hydrema - MX20 Rail (2021)" },
  { id: "2113", name: "Liebherr - A 922 Rail (2022)" },
  { id: "2116", name: "Volvo - L120 (2019)" },
  { id: "unknown-48200-3", name: "Tiltrotator" },
];
const profileOf = (machine: TestMachine) => exampleProfile(machine.id, machine.name);

describe("what is made up about a machine", () => {
  it("is the same every time for the same machine, and differs between machines", () => {
    expect(exampleProfile("2101", "CAT - 320 (2022)")).toEqual(exampleProfile("2101", "CAT - 320 (2022)"));
    expect(new Set(MACHINES.map((machine) => profileOf(machine).seed)).size).toBe(MACHINES.length);
    expect(new Set(MACHINES.map((machine) => profileOf(machine).dailyHours)).size).toBe(MACHINES.length);
  });

  it("takes a machine that is named as electric or a hybrid at its word", () => {
    expect(exampleProfile("2104", "Volvo - ECR25 Electric (2023)").powertrain).toBe("electric");
    expect(exampleProfile("2104", "Wacker Neuson - Elektrisk dumper").powertrain).toBe("electric");
    expect(exampleProfile("2107", "Volvo - EC300E Hybrid (2022)").powertrain).toBe("hybrid");
    // Without a name the id alone decides.
    expect(exampleProfile("2104").powertrain).toBe(exampleProfile("2104", "Volvo - ECR25").powertrain);
  });

  it("keeps the workload within what a machine can have", () => {
    for (let index = 0; index < 500; index += 1) {
      const profile = exampleProfile(String(2100 + index * 3));
      expect(profile.dailyHours).toBeGreaterThanOrEqual(3.5);
      expect(profile.dailyHours).toBeLessThanOrEqual(7);
      expect(profile.kwhPerHour).toBeGreaterThan(10);
      expect(profile.kwhPerHour).toBeLessThanOrEqual(140);
      expect(profile.idleShare).toBeGreaterThanOrEqual(0.04);
      expect(profile.idleShare).toBeLessThanOrEqual(0.28);
    }
  });

  it("spreads the machines over the drivetrains, most of them on diesel", () => {
    const counts = { diesel: 0, hybrid: 0, electric: 0 };
    for (let index = 0; index < 500; index += 1) counts[exampleProfile(String(2100 + index * 3)).powertrain] += 1;
    expect(counts.electric).toBeGreaterThan(40);
    expect(counts.hybrid).toBeGreaterThan(10);
    expect(counts.diesel).toBeGreaterThan(300);
    // The same machine needs less energy per hour as electric than as a hybrid.
    expect(exampleProfile("2104", "Volvo - ECR25 Electric").kwhPerHour).toBeLessThan(exampleProfile("2104", "Volvo - ECR25 Hybrid").kwhPerHour);
  });
});

describe("the made-up figures", () => {
  const profiles = MACHINES.map(profileOf);
  const diesel = profiles.find((profile) => profile.powertrain === "diesel")!;
  const electric = profiles.find((profile) => profile.powertrain === "electric")!;

  it("are the same every time for the same machine and day", () => {
    expect(exampleDay(diesel, day("2026-12-09"))).toEqual(exampleDay(diesel, day("2026-12-09")));
    expect(exampleDay(diesel, day("2026-12-09"))).not.toEqual(exampleDay(diesel, day("2026-12-08")));
  });

  it("stay within what a day can hold", () => {
    for (const profile of profiles) {
      for (let number = day("2025-12-01"); number <= day("2026-12-09"); number += 1) {
        const values = exampleDay(profile, number);
        expect(values.hours).toBeGreaterThanOrEqual(0);
        expect(values.hours).toBeLessThanOrEqual(14);
        expect(values.idleHours).toBeLessThanOrEqual(values.hours);
        expect(values.kwh).toBeGreaterThanOrEqual(0);
        expect(values.co2Kg).toBeLessThanOrEqual(values.dieselCo2Kg + 1e-9);
      }
    }
  });

  it("rest on Sundays and on the national day", () => {
    for (const profile of profiles) {
      expect(exampleDay(profile, day("2026-12-06")).hours).toBe(0);
      expect(exampleDay(profile, day("2026-05-17")).hours).toBe(0);
    }
  });

  it("count operating hours as electric only on electric machines", () => {
    // A Wednesday in September, so that both have worked unless they stood that day.
    const dieselDay = exampleDay(diesel, day("2026-09-16"));
    const electricDay = exampleDay(electric, day("2026-09-16"));
    expect(dieselDay.electricHours).toBe(0);
    expect(electricDay.electricHours).toBe(electricDay.hours);
    expect(dieselDay.dieselCo2Kg).toBeCloseTo(dieselDay.co2Kg);
  });
});

describe("the figures of a set of machines", () => {
  const analysis = buildAnalysis(MACHINES, profileOf, "4w", "week", TODAY);

  it("has a point per week and a row per machine", () => {
    expect(analysis.points.map((point) => point.shortLabel)).toEqual(["Uke 46", "Uke 47", "Uke 48", "Uke 49"]);
    // Each row carries the machine as it was handed in, and the profile its figures come from.
    expect(analysis.machines.map((summary) => summary.machine)).toEqual(MACHINES);
    expect(analysis.machines.map((summary) => summary.profile)).toEqual(MACHINES.map(profileOf));
    expect(analysis.range).toBe("09.11.–06.12.2026");
  });

  it("adds up to the same total over the weeks as over the machines", () => {
    const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
    for (const key of ["hours", "idleHours", "kwh", "co2Kg", "electricHours", "dieselCo2Kg"] as const) {
      expect(sum(analysis.points.map((point) => point[key]))).toBeCloseTo(analysis.total[key], 6);
      expect(sum(analysis.machines.map((summary) => summary[key]))).toBeCloseTo(analysis.total[key], 6);
    }
    expect(analysis.total.hours).toBeGreaterThan(0);
  });

  it("is the same whether the four weeks are shown per week or per day", () => {
    // Per day the period ends yesterday, so the days are not the same ones; over
    // the four whole weeks the two must agree.
    const perDay = MACHINES.flatMap((machine) =>
      Array.from({ length: 28 }, (_, index) => exampleDay(profileOf(machine), day("2026-11-09") + index).hours),
    ).reduce((total, hours) => total + hours, 0);
    expect(analysis.total.hours).toBeCloseTo(perDay, 6);
  });

  it("works out the shares from the totals", () => {
    expect(analysis.idleShare).toBeCloseTo(analysis.total.idleHours / analysis.total.hours);
    expect(analysis.electricShare).toBeCloseTo(analysis.total.electricHours / analysis.total.hours);
    expect(analysis.electricShare).toBeGreaterThan(0);
    expect(analysis.electricShare).toBeLessThan(1);
    expect(analysis.avoidedCo2Kg).toBeCloseTo(analysis.total.dieselCo2Kg - analysis.total.co2Kg);
    for (const summary of analysis.machines) {
      expect(summary.idleShare).toBeCloseTo(summary.hours > 0 ? summary.idleHours / summary.hours : 0);
    }
  });

  it("compares with the four weeks before", () => {
    const before = buildAnalysis(MACHINES, profileOf, "4w", "week", "2026-11-12");
    expect(before.range).toBe("12.10.–08.11.2026");
    expect(analysis.previous.hours).toBeCloseTo(before.total.hours, 6);
    expect(analysis.previous.co2Kg).toBeCloseTo(before.total.co2Kg, 6);
  });

  it("follows the choice of machines", () => {
    const diesel = MACHINES.filter((machine) => profileOf(machine).powertrain === "diesel");
    expect(diesel.length).toBeGreaterThan(0);
    const onlyDiesel = buildAnalysis(diesel, profileOf, "4w", "week", TODAY);
    expect(onlyDiesel.machines).toHaveLength(diesel.length);
    expect(onlyDiesel.electricShare).toBe(0);
    expect(onlyDiesel.avoidedCo2Kg).toBeCloseTo(0);
    expect(onlyDiesel.total.hours).toBeLessThan(analysis.total.hours);

    const none = buildAnalysis<TestMachine>([], profileOf, "4w", "week", TODAY);
    expect(none.points).toHaveLength(4);
    expect(none.total).toEqual({ hours: 0, idleHours: 0, kwh: 0, co2Kg: 0, electricHours: 0, dieselCo2Kg: 0 });
    expect(none).toMatchObject({ machines: [], idleShare: 0, electricShare: 0, avoidedCo2Kg: 0 });
  });

  it("says how much a figure has changed, when there is something to compare with", () => {
    expect(changeOf(104.2, 100)).toBeCloseTo(0.042);
    expect(changeOf(50, 100)).toBe(-0.5);
    expect(changeOf(50, 0)).toBeNull();
  });
});

describe("how the figures are written", () => {
  it("writes hours, energy and emissions in a unit that keeps the number short", () => {
    expect(formatHours(91.74)).toBe("91,7 t");
    expect(formatHours(0)).toBe("0 t");
    expect(plain(formatHours(1284.2))).toBe("1 284 t");
    expect(formatEnergy(812.4)).toBe("812 kWh");
    expect(formatEnergy(12_440)).toBe("12,4 MWh");
    expect(formatEnergy(124_400)).toBe("124 MWh");
    expect(formatCo2(999.4)).toBe("999 kg");
    expect(formatCo2(3_120)).toBe("3,1 tonn");
  });

  it("writes shares and changes as percentages", () => {
    expect(plain(formatShare(0.184))).toBe("18 %");
    expect(plain(formatShare(1))).toBe("100 %");
    expect(plain(formatChange(0.0421))).toBe("+4,2 %");
    expect(plain(formatChange(-0.02))).toBe("−2,0 %");
    expect(plain(formatChange(0.0001))).toBe("0,0 %");
    expect(formatChange(null)).toBeNull();
    expect(formatChange(Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe("the geometry of the charts", () => {
  it("picks round numbers for the axis, from 0 to at least the highest value", () => {
    expect(niceTicks(9.9)).toEqual([0, 5, 10]);
    expect(niceTicks(7)).toEqual([0, 2.5, 5, 7.5]);
    expect(niceTicks(2.1)).toEqual([0, 1, 2, 3]);
    expect(niceTicks(142)).toEqual([0, 50, 100, 150]);
    expect(niceTicks(0.27)).toEqual([0, 0.1, 0.2, 0.3]);
    expect(niceTicks(3000)).toEqual([0, 1000, 2000, 3000]);
    expect(niceTicks(0)).toEqual([0, 1]);
    expect(niceTicks(Number.NaN)).toEqual([0, 1]);

    for (const max of [0.004, 0.83, 1, 6.2, 11, 48, 250, 999, 1001, 76_500]) {
      const ticks = niceTicks(max);
      expect(ticks[0]).toBe(0);
      expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(max);
      expect(ticks.length).toBeGreaterThanOrEqual(3);
      expect(ticks.length).toBeLessThanOrEqual(5);
    }
  });

  it("writes the numbers of an axis with the decimals its step needs", () => {
    expect(formatTick(0, 2.5)).toBe("0");
    expect(formatTick(2.5, 2.5)).toBe("2,5");
    expect(formatTick(5, 2.5)).toBe("5,0");
    expect(formatTick(0.2, 0.1)).toBe("0,2");
    expect(formatTick(0.05, 0.05)).toBe("0,05");
    expect(plain(formatTick(1500, 500))).toBe("1 500");
  });

  it("counts an axis in MWh or tonnes once it reaches a thousand, as the figures are written", () => {
    expect(axisUnitOf("hours", 50_000)).toEqual({ unit: "timer", divisor: 1 });
    expect(axisUnitOf("kwh", 999)).toEqual({ unit: "kWh", divisor: 1 });
    expect(axisUnitOf("kwh", 1000)).toEqual({ unit: "MWh", divisor: 1000 });
    expect(axisUnitOf("co2Kg", 400)).toEqual({ unit: "kg", divisor: 1 });
    expect(axisUnitOf("co2Kg", 4_500)).toEqual({ unit: "tonn", divisor: 1000 });
    // The same point at which a figure goes from kWh to MWh, and from kg to tonnes.
    expect(formatEnergy(999)).toBe("999 kWh");
    expect(formatEnergy(1000)).toBe("1,0 MWh");
    expect(formatCo2(1000)).toBe("1,0 tonn");
  });

  it("spreads the points from edge to edge, and finds the one nearest the pointer", () => {
    expect([0, 1, 2, 3, 4].map((index) => pointX(index, 5, 200))).toEqual([0, 50, 100, 150, 200]);
    expect(pointX(0, 1, 200)).toBe(100);

    expect(nearestPoint(-30, 5, 200)).toBe(0);
    expect(nearestPoint(24, 5, 200)).toBe(0);
    expect(nearestPoint(26, 5, 200)).toBe(1);
    expect(nearestPoint(500, 5, 200)).toBe(4);
    expect(nearestPoint(80, 1, 200)).toBe(0);
    expect(nearestPoint(80, 5, 0)).toBe(0);
  });

  it("labels as many points as fit, evenly spread, and always the last one", () => {
    expect(labelledPoints(4, 300, 60)).toEqual([0, 1, 2, 3]);
    expect(labelledPoints(28, 300, 60)).toEqual([3, 9, 15, 21, 27]);
    expect(labelledPoints(12, 300, 60)).toEqual([2, 5, 8, 11]);
    expect(labelledPoints(84, 100, 60)).toEqual([83]);
    expect(labelledPoints(0, 300, 60)).toEqual([]);

    // The labelled points never stand closer than a label is wide.
    for (const [count, width] of [[14, 320], [28, 240], [52, 410], [84, 300]]) {
      const labelled = labelledPoints(count, width, 58);
      for (let index = 1; index < labelled.length; index += 1) {
        expect(pointX(labelled[index], count, width) - pointX(labelled[index - 1], count, width)).toBeGreaterThanOrEqual(58);
      }
    }
  });

  it("draws the line through the points", () => {
    expect(linePath([0, 50, 100], [10, 4.26, 0])).toBe("M0,10L50,4.3L100,0");
    expect(linePath([], [])).toBe("");
  });
});
