import { getAllCountries } from '../data';
import type { Country } from '../data/types';

const MIN_SCREEN_RADIUS = 8;
const MAX_SCREEN_RADIUS = 16;

/** On-screen radius of a marker ring: 8 px at zoom 1, growing with zoom up to 16 px. */
const screenRadius = (k: number) => Math.min(MAX_SCREEN_RADIUS, MIN_SCREEN_RADIUS + 2 * (k - 1));

/**
 * Radius in map units of the ring drawn for a tiny entity; 0 when the shape is already bigger than the ring
 * would be on screen (so only micro-states and small islands get rings).
 */
export function ringRadius(projectedAreaPx2: number, k: number): number {
  const s = screenRadius(k);
  if (projectedAreaPx2 * k * k >= Math.PI * s * s) return 0;
  return s / k;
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
