import { describe, expect, it } from "vitest";
import {
  boundsOfKart,
  buildKartModel,
  formatDurationBetween,
  historyTrack,
  latestHistoryId,
  machinePoints,
  selectionPoint,
  shownHistory,
  sitePoints,
  sitesOf,
  thinHistory,
  zoneAreas,
  zoneLabels,
  zoomWhereBoxSpans,
  type KartHistory,
} from "@/app/(main)/kart/kart-data";
import type { ProjectZoneOnMap } from "@/lib/projects";
import type { MachinePositionHistoryEntry, MapMachinesPayload } from "@/types/machines";

// Made-up data: two projects in Oslo, one of them with two zones.
const bjorvika = { projectId: "p-1", projectNumber: "1042", projectName: "Bjørvika trinn 2", customerId: 7, customerName: "Anlegg AS" };
const zones: ProjectZoneOnMap[] = [
  {
    ...bjorvika,
    id: "z-rigg",
    name: "Riggområde",
    color: "#2563EB",
    coordinates: [
      [10.752, 59.905],
      [10.758, 59.905],
      [10.758, 59.908],
      [10.752, 59.908],
    ],
  },
  {
    ...bjorvika,
    id: "z-lager",
    name: "Lager",
    color: "#16A34A",
    coordinates: [
      [10.76, 59.905],
      [10.762, 59.905],
      [10.762, 59.906],
      [10.76, 59.906],
    ],
  },
  {
    id: "z-nydalen",
    name: "Byggegrop",
    color: "#DC2626",
    projectId: "p-2",
    projectNumber: "",
    projectName: "Nydalen",
    customerId: 9,
    customerName: null,
    coordinates: [
      [10.764, 59.948],
      [10.767, 59.948],
      [10.767, 59.95],
      [10.764, 59.95],
    ],
  },
];

const payload: MapMachinesPayload = {
  machines: [
    { id: "101", name: "Volvo EC220", oem: "Volvo", category: "Gravemaskin", lat: 59.9065, lng: 10.755, seenAt: "2026-11-30T08:00:00.000Z", agreementId: "A-1" },
    { id: "102", name: "CAT 320", oem: "CAT", lat: 59.9055, lng: 10.761, seenAt: "2026-11-29T08:00:00.000Z", agreementId: "A-1" },
    { id: "103", name: "Hydrema 912", lat: 60.39, lng: 5.32, seenAt: "ikke en dato" },
    { id: "104", name: "Maskin 104" },
  ],
  agreements: [{ id: "A-1", customerId: 7, customerName: " Anlegg AS " }],
};

describe("the Kart tab's model", () => {
  const model = buildKartModel(payload, zones);
  const [volvo, cat, hydrema, unplaced] = model.machines;

  it("puts each machine in the zone its last position lies in", () => {
    expect(volvo.zone?.id).toBe("z-rigg");
    expect(cat.zone?.id).toBe("z-lager");
    expect(hydrema.zone).toBeNull(); // in Bergen
    expect(unplaced.zone).toBeNull(); // has never reported a position

    expect(model.zoneById.get("z-rigg")?.machines.map((machine) => machine.id)).toEqual(["101"]);
    expect(model.zoneById.get("z-nydalen")?.machines).toEqual([]);
  });

  it("works out position, time, colour and renter per machine", () => {
    expect(volvo.position).toEqual([10.755, 59.9065]);
    expect(unplaced.position).toBeNull();
    expect(volvo.seenAtMs).toBe(Date.parse("2026-11-30T08:00:00.000Z"));
    expect(hydrema.seenAtMs).toBeNull(); // unreadable time
    expect(volvo.color).toBe("#0c3797");
    expect(hydrema.color).toBe("#898989"); // unknown manufacturer
    expect(volvo.agreement?.id).toBe("A-1");
    expect(volvo.renter).toBe("Anlegg AS");
    expect(hydrema.agreement).toBeNull();
    expect(hydrema.renter).toBeNull();
  });

  it("names a renter without a name by its customer number", () => {
    const anonymous = buildKartModel(
      { machines: [{ id: "1", name: "Maskin 1", agreementId: "A-2" }], agreements: [{ id: "A-2", customerId: 31 }] },
      [],
    );
    expect(anonymous.machines[0].renter).toBe("Kunde 31");
  });

  it("describes each zone", () => {
    const rigg = model.zoneById.get("z-rigg")!;
    expect(rigg.projectLabel).toBe("1042 · Bjørvika trinn 2");
    expect(model.zoneById.get("z-nydalen")!.projectLabel).toBe("Nydalen"); // no project number
    expect(rigg.bounds).toEqual([
      [10.752, 59.905],
      [10.758, 59.908],
    ]);
    expect(rigg.center[0]).toBeCloseTo(10.755, 6);
    // About 335 m by 334 m.
    expect(rigg.areaSquareMeters).toBeGreaterThan(105_000);
    expect(rigg.areaSquareMeters).toBeLessThan(118_000);
  });

  it("groups the zones by project", () => {
    expect(model.sites.map((site) => [site.projectId, site.zones.length, site.color])).toEqual([
      ["p-1", 2, "#2563EB"],
      ["p-2", 1, "#DC2626"],
    ]);
    // The box around both of the project's zones.
    expect(model.sites[0].bounds).toEqual([
      [10.752, 59.905],
      [10.762, 59.908],
    ]);
  });

  it("tells which columns have something in them", () => {
    expect(model.hasAgreements).toBe(true);
    expect(model.hasSeveralCustomers).toBe(true);

    const plain = buildKartModel({ machines: [{ id: "1", name: "Maskin 1" }], agreements: [] }, zones.slice(0, 2));
    expect(plain.hasAgreements).toBe(false);
    expect(plain.hasSeveralCustomers).toBe(false);
  });

  it("is empty until the data has arrived", () => {
    const empty = buildKartModel(null, null);
    expect(empty.machines).toEqual([]);
    expect(empty.zones).toEqual([]);
    expect(empty.sites).toEqual([]);
    expect(boundsOfKart(empty.machines, empty.zones)).toBeNull();
  });

  it("skips a zone without usable corners", () => {
    const broken = buildKartModel(null, [{ ...zones[0], id: "z-broken", coordinates: [] }]);
    expect(broken.zones).toEqual([]);
  });
});

describe("a project's marker", () => {
  it("gives way to the zones at the zoom level where they are large enough to see", () => {
    // A box one 512th of the world wide is 1 pixel wide at zoom 0, so 32 pixels at zoom 5.
    const sliver = 360 / 512;
    expect(
      zoomWhereBoxSpans(
        [
          [0, 0],
          [sliver, 0],
        ],
        32,
      ),
    ).toBeCloseTo(5, 6);
  });

  it("uses the longer side, and is later for a smaller project", () => {
    const [bjorvikaSite, nydalenSite] = sitesOf(buildKartModel(null, zones).zones);
    // Bjørvika is about 560 m wide, which is 36 pixels at about zoom 11.3.
    expect(bjorvikaSite.switchZoom).toBeGreaterThan(11);
    expect(bjorvikaSite.switchZoom).toBeLessThan(11.6);
    expect(nydalenSite.switchZoom).toBeGreaterThan(bjorvikaSite.switchZoom);
  });

  it("never gives way for a zone that is a single point", () => {
    expect(
      zoomWhereBoxSpans(
        [
          [10, 60],
          [10, 60],
        ],
        36,
      ),
    ).toBe(24);
  });
});

describe("what the map draws", () => {
  const model = buildKartModel(payload, zones);

  it("draws a dot for every machine with a position", () => {
    const points = machinePoints(model.machines);
    expect(points.features.map((feature) => feature.properties.id)).toEqual(["101", "102", "103"]);
    expect(points.features[0].geometry.coordinates).toEqual([10.755, 59.9065]);
    expect(points.features[0].properties).toEqual({ id: "101", name: "Volvo EC220", color: "#0c3797" });
  });

  it("draws each zone as a closed area and marks the selected one", () => {
    const areas = zoneAreas(model.zones, "z-lager");
    const ring = areas.features[0].geometry.coordinates[0];
    expect(ring).toHaveLength(5);
    expect(ring[4]).toEqual(ring[0]);
    expect(areas.features.map((feature) => feature.properties.selected)).toEqual([false, true, false]);
  });

  it("gives zone names and project markers the same switch level", () => {
    const labels = zoneLabels(model.sites);
    const markers = sitePoints(model.sites);
    expect(labels.features.map((feature) => feature.properties.name)).toEqual(["Riggområde", "Lager", "Byggegrop"]);
    expect(markers.features.map((feature) => feature.properties.name)).toEqual(["Bjørvika trinn 2", "Nydalen"]);
    expect(labels.features[0].properties.switchZoom).toBe(markers.features[0].properties.switchZoom);
    expect(labels.features[1].properties.switchZoom).toBe(markers.features[0].properties.switchZoom);
    expect(labels.features[2].properties.switchZoom).toBe(markers.features[1].properties.switchZoom);
  });

  it("puts a zone's name on the middle of its top edge, above the machines inside", () => {
    const labels = zoneLabels(model.sites);
    const expected = [
      [10.755, 59.908],
      [10.761, 59.906],
      [10.7655, 59.95],
    ];
    labels.features.forEach((label, index) => {
      const [lng, lat] = label.geometry.coordinates;
      expect(lng).toBeCloseTo(expected[index][0], 9);
      expect(lat).toBe(expected[index][1]);
      // As far north as the zone reaches.
      const corners = zones.find((zone) => zone.id === label.properties.id)?.coordinates ?? [];
      expect(lat).toBe(Math.max(...corners.map((corner) => corner[1])));
    });
  });

  it("rings the selected machine only when it has a position", () => {
    expect(selectionPoint(model.machines[0]).features).toHaveLength(1);
    expect(selectionPoint(model.machines[3]).features).toHaveLength(0);
    expect(selectionPoint(null).features).toHaveLength(0);
  });

  it("finds the box around everything", () => {
    expect(boundsOfKart(model.machines, model.zones)).toEqual([
      [5.32, 59.905],
      [10.767, 60.39],
    ]);
    // Machines only, and only those with a position.
    expect(boundsOfKart(model.machines.slice(0, 2), [])).toEqual([
      [10.755, 59.9055],
      [10.761, 59.9065],
    ]);
    expect(boundsOfKart(model.machines.slice(3), [])).toBeNull();
  });
});

function position(id: string, reportedAt: string, receivedAt = reportedAt): MachinePositionHistoryEntry {
  return {
    id,
    source: "test",
    reported_at: reportedAt,
    received_at: receivedAt,
    lat: 59.9 + Number(id) / 1000,
    lng: 10.7 + Number(id) / 1000,
    altitude: null,
    speed: null,
    heading: null,
    km: null,
  };
}

describe("a machine's recent movements", () => {
  // One position every five minutes from 08:00.
  const everyFive = Array.from({ length: 13 }, (_, index) =>
    position(String(index + 1), new Date(Date.UTC(2026, 10, 30, 8, index * 5)).toISOString()),
  );

  it("thins the positions out to the chosen frequency and keeps both ends", () => {
    const thinned = thinHistory(everyFive, 15 * 60 * 1000);
    expect(thinned.map((entry) => entry.id)).toEqual(["1", "4", "7", "10", "13"]);

    // The last position stays even when it comes too soon after the one before it.
    expect(thinHistory(everyFive.slice(0, 12), 15 * 60 * 1000).map((entry) => entry.id)).toEqual(["1", "4", "7", "10", "12"]);
  });

  it("shows every position when no frequency is chosen", () => {
    expect(thinHistory(everyFive, 0)).toBe(everyFive);
    expect(thinHistory(everyFive.slice(0, 2), 60 * 60 * 1000)).toHaveLength(2);
  });

  it("narrows down to the chosen time span before thinning", () => {
    const history: KartHistory = {
      machineId: "101",
      status: "ready",
      entries: everyFive,
      truncated: false,
      rangeStart: 3,
      rangeEnd: 9,
      gapMs: 15 * 60 * 1000,
      selectedId: null,
    };
    expect(shownHistory(history).map((entry) => entry.id)).toEqual(["4", "7", "10"]);
    expect(shownHistory({ ...history, status: "loading" })).toEqual([]);
  });

  it("finds the newest position, by report time and then by arrival", () => {
    expect(latestHistoryId(everyFive)).toBe("13");
    expect(latestHistoryId([...everyFive].reverse())).toBe("13");
    expect(
      latestHistoryId([
        position("1", "2026-11-30T08:00:00.000Z", "2026-11-30T08:00:05.000Z"),
        position("2", "2026-11-30T08:00:00.000Z", "2026-11-30T08:00:09.000Z"),
      ]),
    ).toBe("2");
    expect(latestHistoryId([])).toBeNull();
  });

  it("draws a point per position and a line through them", () => {
    const track = historyTrack(everyFive.slice(0, 3), "2", "3");
    expect(track.features.map((feature) => feature.geometry.type)).toEqual(["Point", "Point", "Point", "LineString"]);
    expect(track.features[1].properties).toEqual({ kind: "point", historyId: "2", selected: true, current: false });
    expect(track.features[2].properties).toMatchObject({ selected: false, current: true });
    expect(track.features[3].properties).toEqual({ kind: "line" });

    // A single position is a point without a line.
    expect(historyTrack(everyFive.slice(0, 1), null, null).features).toHaveLength(1);
  });

  it("writes the time between two positions", () => {
    expect(formatDurationBetween("2026-11-30T08:00:00Z", "2026-11-30T08:45:00Z")).toBe("45 min");
    expect(formatDurationBetween("2026-11-30T08:00:00Z", "2026-11-30T11:00:00Z")).toBe("3 t");
    expect(formatDurationBetween("2026-11-30T11:20:00Z", "2026-11-30T08:00:00Z")).toBe("3 t 20 min");
    expect(formatDurationBetween(undefined, "2026-11-30T08:00:00Z")).toBe("-");
  });
});
