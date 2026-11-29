import type { Feature, MultiPolygon, Polygon } from 'geojson';
import { pointInPolygon, polygonsOf } from './geo-utils';

export type UnitKind = { kind: 'country'; id: string } | { kind: 'neutral'; id: 'SAH' };

/** Units that belong to another unit of ours (Jan Mayen is in Svalbard, Ashmore is tiny, Siachen is a glacier). */
const EXCLUDED_UNITS = new Set(['NJM', 'ATC', 'KAS']);
/** Territories we never ask about. */
const EXCLUDED_CODES = new Set(['ATA', 'SGS', 'IOT', 'ATF', 'HMD']);
/** Units without an ISO code, or that belong to a country under the UN-based scope. */
const MERGED_UNITS: Record<string, string> = { SOL: 'SOM', CYN: 'CYP', KOS: 'XKX' };

/**
 * Maps a Natural Earth map unit to what we draw: one of our country ids (units sharing an id are dissolved
 * later), the neutral Western Sahara, or nothing.
 */
export function classifyUnit(
  p: { ISO_A3_EH: string; ADM0_A3: string; SU_A3: string },
  ids: ReadonlySet<string>,
): UnitKind | null {
  if (EXCLUDED_UNITS.has(p.SU_A3) || EXCLUDED_CODES.has(p.ISO_A3_EH)) return null;
  if (p.SU_A3 === 'SAH') return { kind: 'neutral', id: 'SAH' };
  const id = MERGED_UNITS[p.SU_A3] ?? p.ISO_A3_EH;
  return ids.has(id) ? { kind: 'country', id } : null;
}

/** Points inside Crimea and Sevastopol (Natural Earth default draws them as part of Russia). */
export const CRIMEA_POINTS: [number, number][] = [
  [34.1, 45.0],
  [33.5, 44.6],
];

type UnitFeature = Feature<Polygon | MultiPolygon, { id: string; neutral?: boolean }>;

/**
 * Follows the internationally recognized borders: the Russian polygons that contain Crimea or Sevastopol are
 * moved to Ukraine (they are separate polygons in the source, so the split follows the source's own border).
 */
export function moveCrimea(features: UnitFeature[]): UnitFeature[] {
  const out: UnitFeature[] = [];
  const moved: number[][][][] = [];
  for (const f of features) {
    if (f.properties.id !== 'RUS') {
      out.push(f);
      continue;
    }
    const keep: number[][][][] = [];
    for (const polygon of polygonsOf(f.geometry)) {
      (CRIMEA_POINTS.some((pt) => pointInPolygon(pt, polygon)) ? moved : keep).push(polygon);
    }
    if (keep.length > 0) {
      out.push({ ...f, geometry: { type: 'MultiPolygon', coordinates: keep } });
    }
  }
  if (moved.length > 0) {
    out.push({
      type: 'Feature',
      properties: { id: 'UKR' },
      geometry: { type: 'MultiPolygon', coordinates: moved },
    });
  }
  return out;
}
