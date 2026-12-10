import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  fetchAgreementsForUser: vi.fn(),
  findZones: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ query: mocks.query }));
vi.mock("@/lib/prisma", () => ({ prisma: { projectZone: { findMany: mocks.findZones } } }));
vi.mock("@/lib/agreements", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/agreements")>()),
  fetchAgreementsForUser: mocks.fetchAgreementsForUser,
}));

import { getMachineLocationHistoryById, getMapMachinesForUser, MACHINE_HISTORY_LIMIT } from "@/lib/machines";
import { listProjectZonesForUser } from "@/lib/projects";

beforeEach(() => {
  mocks.query.mockReset();
  mocks.fetchAgreementsForUser.mockReset();
  mocks.findZones.mockReset();
});

describe("the machines sent to the Kart tab", () => {
  it("sends nothing to someone who is not signed in", async () => {
    expect(await getMapMachinesForUser(null)).toEqual({ machines: [], agreements: [] });
    expect(mocks.query).not.toHaveBeenCalled();
    expect(mocks.fetchAgreementsForUser).not.toHaveBeenCalled();
  });

  it("gives a super admin the whole register, without looking up rentals", async () => {
    mocks.query.mockResolvedValue({
      rows: [
        { id: 101, name: "Volvo EC220", oem_name: "Volvo", category: "Gravemaskin", last_pos_reported_at: "2026-11-30T08:00:00Z", lat: "59.9", lng: "10.75" },
        { id: 102, name: null, oem_name: null, category: null, last_pos_reported_at: null, lat: null, lng: null },
        // A time without a position is of no use on a map.
        { id: 103, name: "  ", oem_name: "N/A", category: "", last_pos_reported_at: "2026-11-30T08:00:00Z", lat: 59.9, lng: null },
      ],
    });

    const payload = await getMapMachinesForUser({ id: "admin-1", role: "super_admin" });

    expect(payload).toEqual({
      machines: [
        { id: "101", name: "Volvo EC220", oem: "Volvo", category: "Gravemaskin", lat: 59.9, lng: 10.75, seenAt: "2026-11-30T08:00:00.000Z" },
        { id: "102", name: "Maskin 102" },
        { id: "103", name: "Maskin 103" },
      ],
      agreements: [],
    });
    expect(mocks.fetchAgreementsForUser).not.toHaveBeenCalled();
  });

  it("gives a customer the machines on running agreements, and each agreement once", async () => {
    mocks.fetchAgreementsForUser.mockResolvedValue([
      {
        id: "A-1",
        customerId: 7,
        customerName: "Anlegg AS",
        endDate: null,
        machines: [
          { id: "201", name: "CAT 320", make: "CAT" },
          { id: "202", name: "Hydrema 912", make: "Hydrema" },
        ],
      },
      { id: "A-0", customerId: 7, customerName: "Anlegg AS", endDate: "2020-01-01", machines: [{ id: "999", name: "Levert tilbake" }] },
    ]);
    // Only one of the two is in the machine register.
    mocks.query.mockResolvedValue({
      rows: [{ id: "201", name: "CAT 320 GC", oem_name: null, category: "Gravemaskin", last_pos_reported_at: "2026-11-30T08:00:00Z", lat: 59.9, lng: 10.75 }],
    });

    const payload = await getMapMachinesForUser({ id: "user-1", role: "customer" });

    expect(mocks.fetchAgreementsForUser).toHaveBeenCalledWith("user-1", "customer");
    expect(mocks.query.mock.calls[0][1]).toEqual([["201", "202"]]);
    expect(payload.machines).toEqual([
      { id: "201", name: "CAT 320 GC", oem: "CAT", category: "Gravemaskin", lat: 59.9, lng: 10.75, seenAt: "2026-11-30T08:00:00.000Z", agreementId: "A-1" },
      { id: "202", name: "Hydrema 912", oem: "Hydrema", agreementId: "A-1" },
    ]);
    expect(payload.agreements).toHaveLength(1);
    expect(payload.agreements[0]).toMatchObject({ id: "A-1", customerId: 7, customerName: "Anlegg AS" });
  });
});

describe("a machine's position history", () => {
  const row = (id: number, minute: number) => ({
    id,
    source: "oem",
    reported_at: new Date(Date.UTC(2026, 10, 30, 8, minute)),
    received_at: new Date(Date.UTC(2026, 10, 30, 8, minute, 30)),
    lat: "59.9",
    lng: "10.75",
    altitude: null,
    speed: "4.5",
    heading: null,
    km: null,
  });

  it("returns the newest positions, oldest first, and says when older ones were left out", async () => {
    // The database answers newest first, with one row more than the limit.
    mocks.query.mockResolvedValue({ rows: [row(4, 15), row(3, 10), row(2, 5), row(1, 0)] });

    const { history, truncated } = await getMachineLocationHistoryById("7", 3);

    expect(mocks.query.mock.calls[0][1]).toEqual(["7", 4]);
    expect(truncated).toBe(true);
    expect(history.map((entry) => entry.id)).toEqual(["2", "3", "4"]);
    expect(history[0]).toMatchObject({ reported_at: "2026-11-30T08:05:00.000Z", lat: 59.9, lng: 10.75, speed: 4.5, altitude: null });
  });

  it("is complete when the machine has no more than the limit", async () => {
    mocks.query.mockResolvedValue({ rows: [row(2, 5), row(1, 0)] });

    const { history, truncated } = await getMachineLocationHistoryById(7);

    expect(mocks.query.mock.calls[0][1]).toEqual(["7", MACHINE_HISTORY_LIMIT + 1]);
    expect(truncated).toBe(false);
    expect(history.map((entry) => entry.id)).toEqual(["1", "2"]);
  });

  it("does not ask the database about a machine without an id", async () => {
    expect(await getMachineLocationHistoryById("  ")).toEqual({ history: [], truncated: false });
    expect(mocks.query).not.toHaveBeenCalled();
  });
});

describe("the zones sent to the Kart tab", () => {
  const project = { id: "p-1", projectNumber: "1042", name: "Bjørvika trinn 2", customerId: 7, customer: { name: "Anlegg AS" } };
  const square = [
    [10.752, 59.905],
    [10.758, 59.905],
    [10.758, 59.908],
    [10.752, 59.908],
  ];

  it("gives a super admin the zones of every project that is not archived", async () => {
    mocks.findZones.mockResolvedValue([]);
    await listProjectZonesForUser("admin-1", "super_admin");
    expect(mocks.findZones.mock.calls[0][0].where).toEqual({ project: { status: { not: "ARCHIVED" } } });
  });

  it("gives everyone else the projects they take part in, or all of a company they administer", async () => {
    mocks.findZones.mockResolvedValue([]);
    await listProjectZonesForUser("user-1", "customer");
    expect(mocks.findZones.mock.calls[0][0].where).toEqual({
      project: {
        status: { not: "ARCHIVED" },
        OR: [
          { customer: { accesses: { some: { userId: "user-1", role: "admin" } } } },
          // Taking part is not enough once the access to the company is gone.
          { participants: { some: { userId: "user-1" } }, customer: { accesses: { some: { userId: "user-1" } } } },
        ],
      },
    });
  });

  it("names each zone's project and skips a zone it cannot draw", async () => {
    mocks.findZones.mockResolvedValue([
      // Stored closed, as GeoJSON has it.
      { id: "z-1", name: "Riggområde", color: "#2563EB", geometry: { type: "Polygon", coordinates: [[...square, square[0]]] }, project },
      { id: "z-2", name: "Uten form", color: "#2563EB", geometry: null, project },
      { id: "z-3", name: "En linje", color: "#2563EB", geometry: { type: "Polygon", coordinates: [square.slice(0, 2)] }, project },
      { id: "z-4", name: "Feil type", color: "#2563EB", geometry: { type: "LineString", coordinates: square }, project },
    ]);

    expect(await listProjectZonesForUser("user-1", "customer")).toEqual([
      {
        id: "z-1",
        name: "Riggområde",
        color: "#2563EB",
        coordinates: square,
        projectId: "p-1",
        projectNumber: "1042",
        projectName: "Bjørvika trinn 2",
        customerId: 7,
        customerName: "Anlegg AS",
      },
    ]);
  });
});
