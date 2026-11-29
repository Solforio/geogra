import type { Feature, MultiPolygon, Polygon } from 'geojson';

type Ring = number[][];

function inRing(pt: [number, number], ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** Point in a polygon given as [outer ring, ...holes]; planar test in lon/lat (fine away from the poles). */
export function pointInPolygon(pt: [number, number], polygon: Ring[]): boolean {
  return inRing(pt, polygon[0]) && !polygon.slice(1).some((hole) => inRing(pt, hole));
}

export function polygonsOf(geometry: Polygon | MultiPolygon): Ring[][] {
  return geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
}

export function pointInFeature(f: Feature<Polygon | MultiPolygon>, pt: [number, number]): boolean {
  return polygonsOf(f.geometry).some((p) => pointInPolygon(pt, p));
}
