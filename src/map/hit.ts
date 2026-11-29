import { getAllCountries } from '../data';
import type { Country } from '../data/types';

const MIN_SCREEN_RADIUS = 8;
const MAX_SCREEN_RADIUS = 16;

/** Only entities smaller than this (real area, km2) or without a polygon get a marker ring. */
export const RING_MAX_AREA_KM2 = 2000;
export const needsRing = (c: Country): boolean => !c.hasShape || c.area < RING_MAX_AREA_KM2;

/** On-screen radius of a marker ring: 8 px at zoom 1, growing with zoom up to 16 px. */
const screenRadius = (k: number) => Math.min(MAX_SCREEN_RADIUS, MIN_SCREEN_RADIUS + 2 * (k - 1));

/**
 * Radius in map (viewBox) units of the ring drawn for a tiny entity; 0 when the shape is already bigger than the
 * ring would be on screen. `scale` is the rendered size of the map over its viewBox size, so the ring is about
 * 8 real screen pixels whatever the device width.
 */
export function ringRadius(projectedAreaPx2: number, k: number, scale = 1): number {
  const s = screenRadius(k);
  if (projectedAreaPx2 * k * k * scale * scale >= Math.PI * s * s) return 0;
  return s / (k * scale);
}

/** Among the rings that contain the point, the one with the nearest centroid; null when none does. */
export function nearestRing(
  point: [number, number],
  rings: { id: string; x: number; y: number; r: number }[],
): string | null {
  let best: string | null = null;
  let bestDistance = Infinity;
  for (const ring of rings) {
    const d = Math.hypot(point[0] - ring.x, point[1] - ring.y);
    if (d <= ring.r && d < bestDistance) {
      best = ring.id;
      bestDistance = d;
    }
  }
  return best;
}

const byId = new Map<string, Country>(getAllCountries().map((c) => [c.id, c]));

/**
 * The answer a click on `id` stands for: itself when it is in the pool, otherwise its sovereign state when that
 * is in the pool ("Click France" + a click on French Guiana is France in a sovereign-only quiz).
 */
export function resolvePick(id: string, pool: readonly Country[]): string {
  if (pool.some((c) => c.id === id)) return id;
  const sovereign = byId.get(id)?.sovereignId;
  return sovereign && pool.some((c) => c.id === sovereign) ? sovereign : id;
}
