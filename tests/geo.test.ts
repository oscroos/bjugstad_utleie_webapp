import { describe, expect, it } from "vitest";
import {
  boundsOfPoints,
  centerOfBounds,
  countPointsInRing,
  isPointInBounds,
  isPointInRing,
  mergeBounds,
  polygonAreaSquareMeters,
  type LngLat,
} from "@/lib/geo";

// The "Anleggsområde" test zone in Bjørvika, as [lng, lat].
const site: LngLat[] = [
  [10.7528, 59.9071],
  [10.7569, 59.9073],
  [10.7574, 59.9058],
  [10.7531, 59.9055],
];

describe("machines inside a site zone", () => {
  it("tells inside from outside", () => {
    expect(isPointInRing([10.755, 59.9065], site)).toBe(true);
    expect(isPointInRing([10.7585, 59.9065], site)).toBe(false); // east of the zone
    expect(isPointInRing([10.755, 59.908], site)).toBe(false); // north of the zone
    expect(isPointInRing([5.32, 60.39], site)).toBe(false); // another city
  });

  it("gives the same answer for an open and a closed ring", () => {
    const closed: LngLat[] = [...site, site[0]];
    expect(isPointInRing([10.755, 59.9065], closed)).toBe(true);
    expect(isPointInRing([10.7585, 59.9065], closed)).toBe(false);
  });

  it("handles a zone with a notch", () => {
    // An L shape: the notch in the upper right corner is outside.
    const lShape: LngLat[] = [
      [0, 0],
      [4, 0],
      [4, 2],
      [2, 2],
      [2, 4],
      [0, 4],
    ];
    expect(isPointInRing([1, 3], lShape)).toBe(true);
    expect(isPointInRing([3, 1], lShape)).toBe(true);
    expect(isPointInRing([3, 3], lShape)).toBe(false);
  });

  it("counts machines and ignores unfinished zones", () => {
    const machines: LngLat[] = [
      [10.755, 59.9065],
      [10.754, 59.906],
      [10.7585, 59.9065],
    ];
    expect(countPointsInRing(machines, site)).toBe(2);
    expect(countPointsInRing(machines, site.slice(0, 2))).toBe(0);
    expect(countPointsInRing([], site)).toBe(0);
  });
});

describe("the size of a zone", () => {
  // 200 m by 200 m at 60° north: a degree of longitude is half as long there as a degree of latitude.
  const metresPerDegree = (6371008.8 * Math.PI) / 180;
  const height = 200 / metresPerDegree;
  const width = 200 / (metresPerDegree * Math.cos((60 * Math.PI) / 180));
  const square: LngLat[] = [
    [10, 60 - height / 2],
    [10 + width, 60 - height / 2],
    [10 + width, 60 + height / 2],
    [10, 60 + height / 2],
  ];

  it("measures the area in square metres", () => {
    expect(polygonAreaSquareMeters(square)).toBeCloseTo(40_000, 0);
  });

  it("gives the same area whichever way the ring runs, open or closed", () => {
    const area = polygonAreaSquareMeters(square);
    expect(polygonAreaSquareMeters([...square].reverse())).toBeCloseTo(area, 6);
    expect(polygonAreaSquareMeters([...square, square[0]])).toBeCloseTo(area, 0);
  });

  it("has no area before it has three corners", () => {
    expect(polygonAreaSquareMeters(square.slice(0, 2))).toBe(0);
    expect(polygonAreaSquareMeters([])).toBe(0);
  });
});

describe("the box around points", () => {
  it("finds the corners and skips points without a position", () => {
    expect(
      boundsOfPoints([
        [10.75, 59.91],
        [5.32, 60.39],
        [Number.NaN, 59.9],
        [10.4, 63.43],
      ]),
    ).toEqual([
      [5.32, 59.91],
      [10.75, 63.43],
    ]);
    expect(boundsOfPoints([])).toBeNull();
    expect(boundsOfPoints([[Number.NaN, Number.NaN]])).toBeNull();
  });

  it("merges two boxes, either of which may be missing", () => {
    const oslo = boundsOfPoints([
      [10.7, 59.9],
      [10.8, 59.95],
    ]);
    const bergen = boundsOfPoints([[5.32, 60.39]]);
    expect(mergeBounds(oslo, bergen)).toEqual([
      [5.32, 59.9],
      [10.8, 60.39],
    ]);
    expect(mergeBounds(oslo, null)).toBe(oslo);
    expect(mergeBounds(null, bergen)).toBe(bergen);
    expect(mergeBounds(null, null)).toBeNull();
  });

  it("tells whether a point is in a box, edges included, and finds its middle", () => {
    const box = boundsOfPoints([
      [10, 59],
      [12, 61],
    ])!;
    expect(isPointInBounds([11, 60], box)).toBe(true);
    expect(isPointInBounds([10, 59], box)).toBe(true);
    expect(isPointInBounds([12.01, 60], box)).toBe(false);
    expect(isPointInBounds([11, 58.99], box)).toBe(false);
    expect(centerOfBounds(box)).toEqual([11, 60]);
  });
});

describe("showing an area", () => {
  it("always uses square metres, also for large areas", async () => {
    const { formatArea } = await import("@/lib/formatters");
    const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");

    expect(plain(formatArea(654.4))).toBe("654 m²");
    expect(plain(formatArea(26_540))).toBe("26 540 m²");
    expect(plain(formatArea(1_250_000))).toBe("1 250 000 m²");
    expect(formatArea(null)).toBe("-");
  });
});
