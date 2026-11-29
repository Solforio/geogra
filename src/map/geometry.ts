import {
  geoArea,
  geoAzimuthalEqualArea,
  geoCentroid,
  geoDistance,
  type GeoProjection,
} from 'd3-geo';
import type { Feature, Polygon } from 'geojson';
import type { CountryFeature } from './world';

type Rings = number[][][];

/** A part is kept when it is at least this share of the largest part, wherever it lies (Papua, Alaska, Sardinia)... */
const BIG_SHARE = 0.03;
/** ...or when it is at least this share and lies within about 300 km of the largest part (Tasmania, Newfoundland). */
const NEAR_SHARE = 0.003;
const NEAR_RADIANS = 300 / 6371;
const SAMPLES_PER_RING = 80;
const SAMPLES_LARGEST = 800;

const partsOf = (f: CountryFeature): Rings[] =>
  f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
const asPolygon = (rings: Rings): Feature<Polygon> => ({
  type: 'Feature',
  properties: {},
  geometry: { type: 'Polygon', coordinates: rings },
});
const asFeature = (f: CountryFeature, parts: Rings[]): CountryFeature => ({
  ...f,
  geometry: { type: 'MultiPolygon', coordinates: parts },
});

/** Every n-th vertex so that distance checks stay cheap on detailed coastlines. */
function sample(ring: number[][], max: number): number[][] {
  const step = Math.max(1, Math.ceil(ring.length / max));
  return ring.filter((_, i) => i % step === 0);
}

/** Smallest distance (radians) between two rings, over sampled vertices. */
function ringDistance(a: number[][], b: number[][]): number {
  let best = Infinity;
  for (const p of sample(a, SAMPLES_PER_RING)) {
    for (const q of sample(b, SAMPLES_LARGEST)) {
      const d = geoDistance(p as [number, number], q as [number, number]);
      if (d < best) best = d;
    }
  }
  return best;
}

/** The single largest polygon of a feature. */
export function largestPart(f: CountryFeature): CountryFeature {
  const parts = partsOf(f).map((rings) => ({ rings, area: geoArea(asPolygon(rings)) }));
  const largest = parts.reduce((a, b) => (b.area > a.area ? b : a));
  return asFeature(f, [largest.rings]);
}

/**
 * Drops far-flung and tiny parts so that a silhouette looks like the country people know: Portugal without the
 * Atlantic islands, France as mainland and Corsica, while Sardinia, Tasmania, Papua and Alaska stay.
 */
const mainCache = new WeakMap<CountryFeature, CountryFeature>();
export function mainParts(f: CountryFeature): CountryFeature {
  const cached = mainCache.get(f);
  if (cached) return cached;
  const result = computeMainParts(f);
  mainCache.set(f, result);
  return result;
}

function computeMainParts(f: CountryFeature): CountryFeature {
  const parts = partsOf(f).map((rings) => ({ rings, area: geoArea(asPolygon(rings)) }));
  const largest = parts.reduce((a, b) => (b.area > a.area ? b : a));
  const keep = parts.filter((p) => {
    if (p === largest || p.area >= BIG_SHARE * largest.area) return true;
    if (p.area < NEAR_SHARE * largest.area) return false;
    return ringDistance(p.rings[0], largest.rings[0]) <= NEAR_RADIANS;
  });
  return asFeature(
    f,
    keep.map((p) => p.rings),
  );
}

/** Spherical centroid of a feature (correct across the antimeridian, unlike a flat average). */
export const sphericalCentroid = (f: CountryFeature): [number, number] => geoCentroid(f);

/** Azimuthal equal-area projection centered on the country, fitted into a square with padding. */
export function silhouetteProjection(f: CountryFeature, size: number, pad = 8): GeoProjection {
  const [lon, lat] = geoCentroid(f);
  return geoAzimuthalEqualArea()
    .rotate([-lon, -lat])
    .fitExtent(
      [
        [pad, pad],
        [size - pad, size - pad],
      ],
      f,
    );
}
