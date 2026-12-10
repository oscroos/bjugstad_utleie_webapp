// Small geometry helpers for site zones. Coordinates are [lng, lat], as in GeoJSON.

export type LngLat = [number, number];

/** South-west and north-east corner, as MapLibre takes them. */
export type LngLatBox = [LngLat, LngLat];

/**
 * Whether a point lies inside a polygon ring (ray casting). The ring may be open
 * or closed. Treating longitude and latitude as plane coordinates is accurate
 * enough for areas the size of a construction site.
 */
export function isPointInRing(point: LngLat, ring: LngLat[]): boolean {
  if (ring.length < 3) return false;
  const [x, y] = point;
  let inside = false;
  for (let current = 0, previous = ring.length - 1; current < ring.length; previous = current, current += 1) {
    const [x1, y1] = ring[current];
    const [x2, y2] = ring[previous];
    const crosses = y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1;
    if (crosses) inside = !inside;
  }
  return inside;
}

/** How many of the points lie inside the ring. */
export function countPointsInRing(points: LngLat[], ring: LngLat[]): number {
  return points.reduce((count, point) => count + (isPointInRing(point, ring) ? 1 : 0), 0);
}

/**
 * The area of a ring in square metres: the shoelace formula on a flat
 * (equirectangular) projection around the ring's own latitude. Accurate enough
 * for site zones; the ring may be open or closed.
 */
export function polygonAreaSquareMeters(ring: LngLat[]): number {
  if (ring.length < 3) return 0;
  const earthRadius = 6371008.8;
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const meanLat = toRad(ring.reduce((sum, [, lat]) => sum + lat, 0) / ring.length);
  const points = ring.map(([lng, lat]) => [earthRadius * toRad(lng) * Math.cos(meanLat), earthRadius * toRad(lat)]);
  let sum = 0;
  for (let index = 0; index < points.length; index += 1) {
    const [x1, y1] = points[index];
    const [x2, y2] = points[(index + 1) % points.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

/** The smallest box around the points, or null when there are none with finite coordinates. */
export function boundsOfPoints(points: Iterable<LngLat>): LngLatBox | null {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  for (const [lng, lat] of points) {
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;
    if (lng < minLng) minLng = lng;
    if (lat < minLat) minLat = lat;
    if (lng > maxLng) maxLng = lng;
    if (lat > maxLat) maxLat = lat;
  }
  if (minLng === Infinity) return null;
  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ];
}

/** The box around two boxes; either may be missing. */
export function mergeBounds(a: LngLatBox | null, b: LngLatBox | null): LngLatBox | null {
  if (!a) return b;
  if (!b) return a;
  return [
    [Math.min(a[0][0], b[0][0]), Math.min(a[0][1], b[0][1])],
    [Math.max(a[1][0], b[1][0]), Math.max(a[1][1], b[1][1])],
  ];
}

/** Whether the point is inside the box, edges included. A cheap test before isPointInRing. */
export function isPointInBounds(point: LngLat, box: LngLatBox): boolean {
  return point[0] >= box[0][0] && point[0] <= box[1][0] && point[1] >= box[0][1] && point[1] <= box[1][1];
}

/** The middle of a box, for a label or a marker. */
export function centerOfBounds(box: LngLatBox): LngLat {
  return [(box[0][0] + box[1][0]) / 2, (box[0][1] + box[1][1]) / 2];
}
