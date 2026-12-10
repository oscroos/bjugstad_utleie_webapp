import { describe, expect, it } from "vitest";
import {
  ACTIVITY_DAYS,
  EMPTY_SCOPE,
  NO_PROJECT,
  buildActivity,
  buildOverviewModel,
  figuresOf,
  formatAgo,
  formatDay,
  formatDayTime,
  formatIdle,
  formatKm,
  formatPlainDay,
  inScope,
  isRegistered,
  isScoped,
  machineOptions,
  newestAgreementPerMachine,
  osloDay,
  overviewCsv,
  pickedRows,
  scopeOptions,
  shiftDay,
  spanKm,
  statusCounts,
  statusRank,
  trackingStatusOf,
  type ActivityDayRow,
  type MachineOverviewPayload,
} from "@/app/(main)/maskiner/machines-data";

// Made-up data throughout. The list is fetched on 10 December 2026 at 10:00 in
// Norway, so the 30 days of movement run from 11 November to 10 December.
const FETCHED_AT = "2026-12-10T09:00:00.000Z";
const FIRST_DAY = "2026-11-11";
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const nowMs = new Date(FETCHED_AT).getTime();

/** A box of positions around a point in Oslo, `metres` tall. */
const box = (metres: number) => ({ latMin: 59.9, latMax: 59.9 + metres / 111_320, lngMin: 10.75, lngMax: 10.75 });

/** The group separator of Norwegian numbers is a no-break space; the tests write an ordinary one. */
const plain = (text: string) => text.replace(/\s/g, " ");

describe("days of movement from a machine's positions", () => {
  const rows: ActivityDayRow[] = [
    { machineId: "1", day: "2026-12-10", km: 4.237, ...box(900) },
    // The odometer hardly moved: the machine was at work on the spot.
    { machineId: "1", day: "2026-12-08", km: 0.03, ...box(40) },
    // The day before the period.
    { machineId: "1", day: "2026-11-10", km: 9, ...box(2000) },
    // No odometer: the day's positions lie 220 m apart one day, 30 m the next.
    { machineId: "2", day: "2026-12-09", km: null, ...box(220) },
    { machineId: "2", day: "2026-12-10", km: null, ...box(30) },
  ];
  const activity = buildActivity(rows, FIRST_DAY);

  it("lays the days out from the first day of the period, oldest first", () => {
    expect(activity.firstDay).toBe(FIRST_DAY);
    expect(activity.byMachine["1"].days).toHaveLength(ACTIVITY_DAYS);
    expect(activity.byMachine["1"].days).toBe(`${"-".repeat(27)}0-1`);
    expect(activity.byMachine["1"].km?.slice(-3)).toEqual([0.03, 0, 4.24]);
  });

  it("drops days outside the period", () => {
    expect(activity.byMachine["1"].km?.reduce((sum, km) => sum + km, 0)).toBeCloseTo(4.27);
  });

  it("goes by how far apart the positions lie when there is no odometer, and gives no km", () => {
    expect(activity.byMachine["2"]).toEqual({ days: `${"-".repeat(28)}10` });
  });

  it("knows nothing about a machine that reported no position", () => {
    expect(activity.byMachine["3"]).toBeUndefined();
    expect(buildActivity([], FIRST_DAY)).toEqual({ firstDay: FIRST_DAY, byMachine: {} });
  });

  it("measures the span of a box of positions in km", () => {
    expect(spanKm(59.9, 59.9, 10.75, 10.75)).toBe(0);
    expect(spanKm(59.9, 59.909, 10.75, 10.75)).toBeCloseTo(1.0, 1);
    // A degree east is about half as long as a degree north this far north.
    expect(spanKm(59.9, 59.9, 10.75, 10.768)).toBeCloseTo(1.0, 1);
  });
});

describe("the agreement a machine is on", () => {
  it("is the one that started last, and of two that started together the one that ends last", () => {
    const chosen = newestAgreementPerMachine([
      { id: "A-old", startDate: "2026-01-01", endDate: "2027-01-01", machines: [{ id: "201" }, { id: 202 }] },
      { id: "A-new", startDate: "2026-06-01", endDate: "2026-12-31", machines: [{ id: "201" }] },
      { id: "A-long", startDate: "2026-06-01", endDate: "2027-06-30", machines: [{ id: " 201 " }, {}] },
    ]);
    expect(chosen.get("201")?.id).toBe("A-long");
    expect(chosen.get("202")?.id).toBe("A-old");
    expect(chosen.size).toBe(2);
  });
});

describe("what a machine's tracking says", () => {
  it("tells the five states apart", () => {
    expect(trackingStatusOf(false, null, true, null, nowMs)).toBe("untracked");
    expect(trackingStatusOf(true, null, true, 0, nowMs)).toBe("silent");
    expect(trackingStatusOf(true, nowMs - 8 * DAY, true, 0, nowMs)).toBe("silent");
    expect(trackingStatusOf(true, nowMs - HOUR, false, null, nowMs)).toBe("reporting");
    expect(trackingStatusOf(true, nowMs - HOUR, true, 6, nowMs)).toBe("moving");
    expect(trackingStatusOf(true, nowMs - HOUR, true, 7, nowMs)).toBe("still");
    expect(trackingStatusOf(true, nowMs - HOUR, true, null, nowMs)).toBe("still");
  });
});

const zeros = (count: number) => Array<number>(count).fill(0);

const payload: MachineOverviewPayload = {
  fetchedAt: FETCHED_AT,
  machines: [
    { id: "101", name: "Volvo - EC220 (2021)", oem: "Volvo", category: "Gravemaskin", registrationNumber: "AB 12345", tracked: true, seenAt: "2026-12-10T08:30:00.000Z", controlDate: "2026-03-12", agreementId: "A-1" },
    { id: "102", name: "CAT - 320 (2022)", oem: "CAT", category: "Gravemaskin", tracked: true, seenAt: "2026-12-09T15:00:00.000Z", agreementId: "A-1" },
    { id: "103", name: "Hydrema - MX20 (2020)", oem: "Hydrema", category: "Jernbanegraver", tracked: true, seenAt: "2026-12-10T07:00:00.000Z", agreementId: "A-2" },
    { id: "104", name: "Volvo - L120 (2019)", oem: "Volvo", category: "Hjullaster", tracked: true, seenAt: "2026-11-20T10:00:00.000Z", agreementId: "A-3" },
    { id: "unknown-A-3-1", name: "=Tilhenger; 2 aksler", agreementId: "A-3" },
    { id: "106", name: "Liebherr - A 922 (2022)", oem: "Liebherr", category: "Jernbanegraver", tracked: true, seenAt: "2026-12-10T08:00:00.000Z" },
  ],
  agreements: [
    { id: "A-1", customerId: 7, customerName: "Anlegg AS", projectNumber: " 1042 ", startDate: "2026-10-01T00:00:00.000Z", endDate: "2027-01-31T00:00:00.000Z" },
    { id: "A-2", customerId: 7, customerName: "Anlegg AS", projectNumber: "P-77", startDate: "2026-11-01T00:00:00.000Z", endDate: null },
    { id: "A-3", customerId: 9, customerName: "Bane Bygg AS", projectNumber: null, startDate: "2026-09-01T00:00:00.000Z", endDate: "2026-12-20T00:00:00.000Z" },
  ],
  projects: [
    { id: "p-1", customerId: 7, projectNumber: "1042", name: "Bjørvika trinn 2" },
    { id: "p-2", customerId: 7, projectNumber: "2000", name: "Uten maskiner" },
    { id: "p-3", customerId: 9, projectNumber: "1042", name: "Samme nummer hos en annen kunde" },
  ],
  activity: {
    firstDay: FIRST_DAY,
    byMachine: {
      // Drove yesterday and today.
      "101": { days: `${"-".repeat(27)}011`, km: [...zeros(28), 3.5, 12.25] },
      // No odometer. Moved nine days ago, and has reported from the same spot since.
      "102": { days: `${"-".repeat(20)}1${"0".repeat(9)}` },
      // Reported every day, and never moved.
      "103": { days: "0".repeat(30), km: zeros(30) },
    },
  },
  agreementsMissing: false,
};

const model = buildOverviewModel(payload);
const row = (id: string) => {
  const found = model.rows.find((entry) => entry.machine.id === id);
  if (!found) throw new Error(`No row for machine ${id}`);
  return found;
};

describe("the list of machines", () => {
  it("has a row per machine, with its agreement and who rents it", () => {
    expect(model.rows.map((entry) => entry.machine.id)).toEqual(["101", "102", "103", "104", "unknown-A-3-1", "106"]);
    expect(row("101")).toMatchObject({ renter: "Anlegg AS", renterKey: "7", durationDays: 70 });
    expect(row("101").agreement?.id).toBe("A-1");
    expect(row("101").timing?.status).toBe("ACTIVE");
    expect(row("104").timing?.status).toBe("ENDING");
    expect(row("106")).toMatchObject({ agreement: null, renter: null, renterKey: null, project: null, timing: null, durationDays: null });
  });

  it("matches the agreement's project number to the customer's project in the portal", () => {
    expect(row("101").project).toEqual({
      key: "7|1042",
      number: "1042",
      portalId: "p-1",
      name: "Bjørvika trinn 2",
      label: "1042 · Bjørvika trinn 2",
      customerId: 7,
    });
    // A number that is not set up in the portal is shown as it is.
    expect(row("103").project).toEqual({ key: "7|p-77", number: "P-77", portalId: null, name: null, label: "P-77", customerId: 7 });
    expect(row("104").project).toBeNull();
  });

  it("works out each machine's status and how long it has stood", () => {
    expect(row("101")).toMatchObject({ status: "moving", idleDays: 0, movedDays: 2, km: 15.75 });
    expect(row("102")).toMatchObject({ status: "still", idleDays: 9, movedDays: 1, km: null });
    expect(row("103")).toMatchObject({ status: "still", idleDays: null, movedDays: 0, km: 0 });
    expect(row("104")).toMatchObject({ status: "silent", bars: null, days: null, km: null });
    expect(row("unknown-A-3-1")).toMatchObject({ status: "untracked", seenAtMs: null });
    // Seen an hour ago, but the days of movement hold nothing for it: whether it moves is not known.
    expect(row("106")).toMatchObject({ status: "reporting", idleDays: null, bars: null });
  });

  it("gives the bars a value per day: km, or 1 for a day of movement without an odometer", () => {
    expect(row("101").bars?.slice(-3)).toEqual([0, 3.5, 12.25]);
    expect(row("102").bars?.slice(19, 22)).toEqual([0, 1, 0]);
    expect(row("102").bars).toHaveLength(ACTIVITY_DAYS);
    expect(model.dayLabels[0]).toBe("11.11");
    expect(model.dayLabels[ACTIVITY_DAYS - 1]).toBe("10.12");
  });

  it("says what the viewer has in the list", () => {
    expect(model).toMatchObject({ hasActivity: true, hasAgreements: true, hasUnrented: true, hasSeveralRenters: true });
    expect(model.portalProjects.map((project) => project.key)).toEqual(["7|1042", "7|2000", "9|1042"]);
  });

  it("can be searched on name, id, registration number, agreement, renter and project", () => {
    expect(row("101").searchText).toContain("ab 12345");
    expect(row("101").searchText).toContain("anlegg as");
    expect(row("101").searchText).toContain("bjørvika trinn 2");
    expect(row("101").searchText).toContain("a-1");
  });

  it("calls every machine that reports 'reporting' when the movement could not be fetched", () => {
    const without = buildOverviewModel({ ...payload, activity: null });
    expect(without.hasActivity).toBe(false);
    expect(without.rows.map((entry) => entry.status)).toEqual(["reporting", "reporting", "reporting", "silent", "untracked", "reporting"]);
    expect(without.rows.every((entry) => entry.bars === null && entry.km === null)).toBe(true);
  });

  it("sorts the status column from the machine that moved last to the one that has been silent longest", () => {
    const ranked = [...model.rows].sort((a, b) => (statusRank(a, nowMs) ?? Infinity) - (statusRank(b, nowMs) ?? Infinity));
    expect(ranked.map((entry) => entry.machine.id)).toEqual(["101", "102", "103", "106", "104", "unknown-A-3-1"]);
    expect(statusRank(row("unknown-A-3-1"), nowMs)).toBeNull();
  });
});

describe("narrowing the list down", () => {
  it("starts with nothing narrowed", () => {
    expect(isScoped(EMPTY_SCOPE)).toBe(false);
    expect(isScoped({ ...EMPTY_SCOPE, rental: "rented" })).toBe(true);
    expect(model.rows.every((entry) => inScope(entry, EMPTY_SCOPE))).toBe(true);
  });

  it("keeps the rows that match every part of the scope", () => {
    const ids = (scope: Parameters<typeof inScope>[1]) => model.rows.filter((entry) => inScope(entry, scope)).map((entry) => entry.machine.id);
    expect(ids({ ...EMPTY_SCOPE, renter: "7" })).toEqual(["101", "102", "103"]);
    expect(ids({ ...EMPTY_SCOPE, project: "7|1042" })).toEqual(["101", "102"]);
    expect(ids({ ...EMPTY_SCOPE, project: NO_PROJECT })).toEqual(["104", "unknown-A-3-1", "106"]);
    expect(ids({ ...EMPTY_SCOPE, category: "Jernbanegraver" })).toEqual(["103", "106"]);
    expect(ids({ ...EMPTY_SCOPE, rental: "unrented" })).toEqual(["106"]);
    expect(ids({ ...EMPTY_SCOPE, renter: "7", category: "Jernbanegraver" })).toEqual(["103"]);
  });

  it("offers every choice with the count it would give", () => {
    const options = scopeOptions(model, EMPTY_SCOPE);
    expect(options.renters).toEqual([
      { value: "7", label: "Anlegg AS", count: 3 },
      { value: "9", label: "Bane Bygg AS", count: 2 },
    ]);
    // With several customers in the list, each project says whose it is.
    expect(options.projects).toEqual([
      { value: "7|1042", label: "1042 · Bjørvika trinn 2", count: 2, hint: "Anlegg AS" },
      { value: "9|1042", label: "1042 · Samme nummer hos en annen kunde", count: 0 },
      { value: "7|2000", label: "2000 · Uten maskiner", count: 0 },
      { value: "7|p-77", label: "P-77", count: 1, hint: "Anlegg AS" },
      { value: NO_PROJECT, label: "Uten prosjekt", count: 3 },
    ]);
    expect(options.categories.map((option) => [option.label, option.count])).toEqual([
      ["Gravemaskin", 2],
      ["Hjullaster", 1],
      ["Jernbanegraver", 2],
    ]);
    expect(options.rental).toEqual({ all: 6, rented: 5, unrented: 1 });
  });

  it("counts a filter's choices with the other filters as they are", () => {
    const options = scopeOptions(model, { ...EMPTY_SCOPE, renter: "7", category: "Gravemaskin" });
    // The customer filter is not narrowed by itself, only by the category.
    expect(options.renters).toEqual([{ value: "7", label: "Anlegg AS", count: 2 }]);
    // The other customer's project is not offered, and no customer has to be named.
    expect(options.projects).toEqual([
      { value: "7|1042", label: "1042 · Bjørvika trinn 2", count: 2 },
      { value: "7|2000", label: "2000 · Uten maskiner", count: 0 },
    ]);
    expect(options.categories.map((option) => [option.label, option.count])).toEqual([
      ["Gravemaskin", 2],
      ["Jernbanegraver", 1],
    ]);
    expect(options.rental).toEqual({ all: 2, rented: 2, unrented: 0 });
  });

  it("lists the machines to pick among by name, with the id to tell them apart", () => {
    expect(machineOptions(model.rows)).toEqual([
      // A machine that is not in the register has an id that says nothing, so none is shown.
      { value: "unknown-A-3-1", label: "=Tilhenger; 2 aksler" },
      { value: "102", label: "CAT - 320 (2022)", hint: "102" },
      { value: "103", label: "Hydrema - MX20 (2020)", hint: "103" },
      { value: "106", label: "Liebherr - A 922 (2022)", hint: "106" },
      { value: "101", label: "Volvo - EC220 (2021)", hint: "101" },
      { value: "104", label: "Volvo - L120 (2019)", hint: "104" },
    ]);
    expect(isRegistered(row("101"))).toBe(true);
    expect(isRegistered(row("unknown-A-3-1"))).toBe(false);
    // Two machines of the same model are listed by id.
    const twins = [row("104"), row("101")].map((entry) => ({ ...entry, machine: { ...entry.machine, name: "Volvo - L120 (2019)" } }));
    expect(machineOptions(twins).map((option) => option.value)).toEqual(["101", "104"]);
  });

  it("keeps the machines that are picked by hand, in the order of the list", () => {
    expect(pickedRows(model.rows, null)).toBe(model.rows);
    expect(pickedRows(model.rows, ["106", "101", "999"]).map((entry) => entry.machine.id)).toEqual(["101", "106"]);
    expect(pickedRows(model.rows, [])).toEqual([]);
  });

  it("counts the machines of each status, and the key figures", () => {
    expect(statusCounts(model.rows)).toEqual({ all: 6, moving: 1, still: 2, reporting: 1, silent: 1, untracked: 1 });
    expect(figuresOf(model.rows)).toEqual({
      machines: 6,
      rented: 5,
      agreements: 3,
      moving: 1,
      still: 2,
      // 102 has stood for 9 days, 103 for the whole period.
      stillLong: 1,
      km: 15.8,
      withOdometer: 2,
    });
    expect(figuresOf([])).toMatchObject({ machines: 0, km: 0, withOdometer: 0 });
  });
});

describe("how things are written", () => {
  it("writes km with a decimal below a hundred", () => {
    expect(formatKm(0.4)).toBe("0,4 km");
    expect(formatKm(28.74)).toBe("28,7 km");
    expect(plain(formatKm(1240.4))).toBe("1 240 km");
  });

  it("writes no distance as a plain zero", () => {
    expect(formatKm(0)).toBe("0 km");
    // Too little to show with one decimal.
    expect(formatKm(0.04)).toBe("0 km");
    expect(formatKm(0.05)).toBe("0,1 km");
  });

  it("writes how long ago something was, counted from when the list was fetched", () => {
    expect(formatAgo(nowMs - 20_000, nowMs)).toBe("nå");
    expect(formatAgo(nowMs - 12 * 60_000, nowMs)).toBe("12 min siden");
    expect(formatAgo(nowMs - 3 * HOUR, nowMs)).toBe("3 t siden");
    expect(formatAgo(nowMs - 5 * DAY, nowMs)).toBe("5 d siden");
    expect(formatAgo(nowMs - 45 * DAY, nowMs)).toBe("26.10.2026");
  });

  it("writes how long a machine has stood", () => {
    expect(formatIdle(8)).toBe("8 d");
    expect(formatIdle(null)).toBe("30+ d");
  });

  it("writes times in Norwegian time, summer and winter", () => {
    expect(formatDayTime("2026-12-03T13:05:00.000Z")).toBe("03.12.2026 kl. 14:05");
    expect(formatDayTime("2026-07-01T22:30:00.000Z")).toBe("02.07.2026 kl. 00:30");
    expect(formatDay("2026-12-31T23:30:00.000Z")).toBe("01.01.2027");
    expect(formatDay(null)).toBeNull();
    expect(formatDayTime("ikke en dato")).toBeNull();
  });

  it("writes a plain day without moving it", () => {
    expect(formatPlainDay("2026-03-12")).toBe("12.03.2026");
    expect(formatPlainDay("2026-03-12T00:00:00Z")).toBeNull();
    expect(formatPlainDay(undefined)).toBeNull();
  });

  it("knows which day it is in Norway, and counts days from it", () => {
    expect(osloDay(new Date("2026-12-09T22:59:00.000Z"))).toBe("2026-12-09");
    expect(osloDay(new Date("2026-12-09T23:00:00.000Z"))).toBe("2026-12-10");
    expect(shiftDay("2026-12-10", -(ACTIVITY_DAYS - 1))).toBe(FIRST_DAY);
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDay("2028-03-01", -1)).toBe("2028-02-29");
  });
});

describe("the list as a file", () => {
  const lines = overviewCsv(model.rows).split("\r\n");

  it("has a heading and a line per machine, with semicolons between the columns", () => {
    expect(lines).toHaveLength(7);
    expect(lines[0].split(";")).toHaveLength(16);
    expect(lines[0].startsWith("ID;Maskin;Merke;Kategori;Registreringsnummer;Status;Sist sett;")).toBe(true);
    expect(lines[1]).toBe(
      "101;Volvo - EC220 (2021);Volvo;Gravemaskin;AB 12345;I bevegelse;10.12.2026 kl. 09:30;15,75;2;A-1;Anlegg AS;1042;Bjørvika trinn 2;01.10.2026;31.01.2027;12.03.2026",
    );
  });

  it("leaves a field empty when nothing is known", () => {
    // No odometer: days of movement, but no km.
    expect(lines[2].split(";").slice(7, 9)).toEqual(["", "1"]);
    expect(lines[6]).toBe("106;Liebherr - A 922 (2022);Liebherr;Jernbanegraver;;Rapporterer;10.12.2026 kl. 09:00;;;;;;;;;");
  });

  it("quotes a text with a semicolon in it, and takes the sting out of one that starts like a formula", () => {
    expect(lines[5].startsWith('unknown-A-3-1;"\'=Tilhenger; 2 aksler";')).toBe(true);
  });
});
