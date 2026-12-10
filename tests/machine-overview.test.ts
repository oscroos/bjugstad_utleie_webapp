import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  getMapMachinesForUser: vi.fn(),
  fetchAgreementsForUser: vi.fn(),
  listProjectsForUser: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ query: mocks.query }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/machines", () => ({ getMapMachinesForUser: mocks.getMapMachinesForUser }));
vi.mock("@/lib/projects", () => ({ listProjectsForUser: mocks.listProjectsForUser }));
vi.mock("@/lib/agreements", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/agreements")>()),
  fetchAgreementsForUser: mocks.fetchAgreementsForUser,
}));

import { getMachineOverviewForUser } from "@/lib/machine-overview";

// Made-up data. The page is fetched on 10 December 2026 at 10:00 in Norway.
const NOW = new Date("2026-12-10T09:00:00.000Z");
const FIRST_DAY = "2026-11-11";

const isActivity = (sql: string) => sql.includes("machine_position_history");

/** What the database answers: the facts of the register, and the positions summed up per day. */
function answer({ facts = [], activity = [] }: { facts?: unknown[]; activity?: unknown[] }) {
  mocks.query.mockImplementation(async (sql: string) => ({ rows: isActivity(sql) ? activity : facts }));
}

const callsFor = (activity: boolean) => mocks.query.mock.calls.filter(([sql]) => isActivity(String(sql)) === activity);

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.mockReset();
  mocks.listProjectsForUser.mockResolvedValue([]);
  answer({});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("what the Maskiner tab is sent", () => {
  it("sends nothing to someone who is not signed in", async () => {
    expect(await getMachineOverviewForUser(null, NOW)).toEqual({
      machines: [],
      agreements: [],
      projects: [],
      activity: null,
      agreementsMissing: false,
      fetchedAt: "2026-12-10T09:00:00.000Z",
    });
    expect(mocks.getMapMachinesForUser).not.toHaveBeenCalled();
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("adds facts and movement to the machines a customer may see, and nothing else", async () => {
    mocks.getMapMachinesForUser.mockResolvedValue({
      machines: [
        { id: "201", name: "CAT - 320 (2022)", oem: "CAT", category: "Gravemaskin", lat: 59.9, lng: 10.75, seenAt: "2026-12-10T08:30:00.000Z", agreementId: "A-1" },
        { id: "unknown-A-1-1", name: "Tilhenger", agreementId: "A-1" },
      ],
      agreements: [{ id: "A-1", customerId: 7, customerName: "Anlegg AS", projectNumber: "1042" }],
    });
    mocks.listProjectsForUser.mockResolvedValue([
      { id: "p-1", customerId: 7, customerName: "Anlegg AS", projectNumber: "1042", name: "Bjørvika trinn 2", status: "ACTIVE", deviationLevel: "GREEN" },
    ]);
    answer({
      facts: [
        { id: "201", registration_number: " AB 12345 ", control_day: "2026-03-12" },
        // In the register, but not among the machines the viewer may see.
        { id: "999", registration_number: "ZZ 99999", control_day: null },
      ],
      activity: [
        { machine_id: "201", day: "2026-12-10", km: "4.237", lat_min: "59.9", lat_max: "59.91", lng_min: "10.75", lng_max: "10.76" },
        { machine_id: "999", day: "2026-12-10", km: "80", lat_min: "60", lat_max: "60.5", lng_min: "11", lng_max: "11.5" },
      ],
    });

    const payload = await getMachineOverviewForUser({ id: "user-1", role: "customer" }, NOW);

    expect(mocks.getMapMachinesForUser).toHaveBeenCalledWith({ id: "user-1", role: "customer" });
    // The rentals are part of the list of machines already.
    expect(mocks.fetchAgreementsForUser).not.toHaveBeenCalled();
    expect(mocks.listProjectsForUser).toHaveBeenCalledWith("user-1", "customer");

    // Both lookups are limited to the machines in the list.
    expect(callsFor(false)).toHaveLength(1);
    expect(callsFor(false)[0][1]).toEqual([["201", "unknown-A-1-1"]]);
    expect(callsFor(true)).toHaveLength(1);
    expect(callsFor(true)[0][1]).toEqual([FIRST_DAY, ["201", "unknown-A-1-1"]]);

    expect(payload.machines).toEqual([
      // The position itself is not sent: only that there is one, and when it is from.
      { id: "201", name: "CAT - 320 (2022)", oem: "CAT", category: "Gravemaskin", tracked: true, seenAt: "2026-12-10T08:30:00.000Z", registrationNumber: "AB 12345", controlDate: "2026-03-12", agreementId: "A-1" },
      { id: "unknown-A-1-1", name: "Tilhenger", agreementId: "A-1" },
    ]);
    expect(payload.agreements).toEqual([{ id: "A-1", customerId: 7, customerName: "Anlegg AS", projectNumber: "1042" }]);
    expect(payload.projects).toEqual([{ id: "p-1", customerId: 7, projectNumber: "1042", name: "Bjørvika trinn 2" }]);
    expect(payload.activity?.firstDay).toBe(FIRST_DAY);
    expect(payload.activity?.byMachine["201"].days).toBe(`${"-".repeat(29)}1`);
    expect(payload.activity?.byMachine["201"].km?.[29]).toBe(4.24);
    expect(payload.agreementsMissing).toBe(false);
    expect(payload.fetchedAt).toBe("2026-12-10T09:00:00.000Z");
  });

  it("asks the database nothing when the viewer has no machines", async () => {
    mocks.getMapMachinesForUser.mockResolvedValue({ machines: [], agreements: [] });

    const payload = await getMachineOverviewForUser({ id: "user-1", role: "customer" }, NOW);

    expect(mocks.query).not.toHaveBeenCalled();
    expect(payload).toMatchObject({ machines: [], activity: { firstDay: FIRST_DAY, byMachine: {} }, agreementsMissing: false });
  });

  it("gives a super admin the whole register, with the rental each machine is on", async () => {
    mocks.getMapMachinesForUser.mockResolvedValue({
      machines: [
        { id: "101", name: "Volvo - EC220 (2021)", oem: "Volvo", lat: 59.9, lng: 10.75, seenAt: "2026-12-10T08:30:00.000Z" },
        { id: "102", name: "Volvo - L120 (2019)", oem: "Volvo" },
        { id: "103", name: "Hydrema - MX20 (2020)", oem: "Hydrema", lat: 59.7, lng: 10.2 },
      ],
      agreements: [],
    });
    mocks.fetchAgreementsForUser.mockResolvedValue([
      { id: "A-old", customerId: 7, customerName: "Anlegg AS", startDate: "2026-01-01", endDate: "2099-01-01", machines: [{ id: "101" }, { id: "102" }] },
      { id: "A-new", customerId: 9, customerName: "Bane Bygg AS", startDate: "2026-06-01", endDate: "2099-06-01", machines: [{ id: "101" }] },
      // Ended long ago: the machine is not on rent any more.
      { id: "A-ended", customerId: 9, customerName: "Bane Bygg AS", startDate: "2019-01-01", endDate: "2020-01-01", machines: [{ id: "103" }] },
    ]);
    answer({ facts: [{ id: 103, registration_number: null, control_day: "2025-09-30" }] });

    const payload = await getMachineOverviewForUser({ id: "admin-1", role: "super_admin" }, NOW);

    expect(mocks.fetchAgreementsForUser).toHaveBeenCalledWith("admin-1", "super_admin");
    // The whole register is read in one go, without a list of ids.
    expect(callsFor(false)[0][1]).toBeUndefined();
    expect(callsFor(true)[0][1]).toEqual([FIRST_DAY]);

    expect(payload.machines).toEqual([
      { id: "101", name: "Volvo - EC220 (2021)", oem: "Volvo", tracked: true, seenAt: "2026-12-10T08:30:00.000Z", agreementId: "A-new" },
      { id: "102", name: "Volvo - L120 (2019)", oem: "Volvo", agreementId: "A-old" },
      { id: "103", name: "Hydrema - MX20 (2020)", oem: "Hydrema", tracked: true, controlDate: "2025-09-30" },
    ]);
    // Each agreement that a machine points to, once.
    expect(payload.agreements.map((agreement) => agreement.id)).toEqual(["A-new", "A-old"]);
    expect(payload.agreementsMissing).toBe(false);
  });

  it("shows a super admin the machines without rentals when the rentals cannot be fetched", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getMapMachinesForUser.mockResolvedValue({ machines: [{ id: "101", name: "Volvo - EC220 (2021)" }], agreements: [] });
    mocks.fetchAgreementsForUser.mockRejectedValue(new Error("Failed to fetch agreements for admin"));

    const payload = await getMachineOverviewForUser({ id: "admin-1", role: "super_admin" }, NOW);

    expect(payload.machines).toEqual([{ id: "101", name: "Volvo - EC220 (2021)" }]);
    expect(payload.agreements).toEqual([]);
    expect(payload.agreementsMissing).toBe(true);
  });

  it("keeps the list when the movement, the facts or the projects cannot be fetched", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.getMapMachinesForUser.mockResolvedValue({
      machines: [{ id: "201", name: "CAT - 320 (2022)", lat: 59.9, lng: 10.75, agreementId: "A-1" }],
      agreements: [{ id: "A-1", customerId: 7 }],
    });
    mocks.listProjectsForUser.mockRejectedValue(new Error("Can't reach database server"));
    mocks.query.mockRejectedValue(new Error("Can't reach database server"));

    const payload = await getMachineOverviewForUser({ id: "user-1", role: "customer" }, NOW);

    expect(payload.machines).toEqual([{ id: "201", name: "CAT - 320 (2022)", tracked: true, agreementId: "A-1" }]);
    expect(payload.projects).toEqual([]);
    expect(payload.activity).toBeNull();
    expect(payload.agreementsMissing).toBe(false);
  });

  it("fails when the machines themselves cannot be fetched", async () => {
    mocks.getMapMachinesForUser.mockRejectedValue(new Error("Can't reach database server"));
    await expect(getMachineOverviewForUser({ id: "user-1", role: "customer" }, NOW)).rejects.toThrow("Can't reach database server");
  });

  it("counts the 30 days in Norwegian days", async () => {
    mocks.getMapMachinesForUser.mockResolvedValue({ machines: [{ id: "201", name: "CAT - 320 (2022)" }], agreements: [] });

    // Half past midnight in Norway on 10 December, while it is still the 9th in UTC.
    await getMachineOverviewForUser({ id: "user-1", role: "customer" }, new Date("2026-12-09T23:30:00.000Z"));
    expect(callsFor(true)[0][1]).toEqual([FIRST_DAY, ["201"]]);

    // The days are cut in Norwegian time in the database too, whatever time zone its session has.
    const sql = String(callsFor(true)[0][0]);
    expect(sql).toContain("AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Oslo'");
    expect(sql).toContain("AT TIME ZONE 'Europe/Oslo' AT TIME ZONE 'UTC'");
  });
});
