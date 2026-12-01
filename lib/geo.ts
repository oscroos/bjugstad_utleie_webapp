// Small geometry helpers for site zones. Coordinates are [lng, lat], as in GeoJSON.

export type LngLat = [number, number];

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
