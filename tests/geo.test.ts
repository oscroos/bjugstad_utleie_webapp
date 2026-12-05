import { describe, expect, it } from "vitest";
import { countPointsInRing, isPointInRing, type LngLat } from "@/lib/geo";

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
