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

/** A part is kept when it is at least this share of the largest part... */
const BIG_SHARE = 0.1;
/** ...or when it is a small island at least this share, lying within about 300 km of the largest part. */
const NEAR_SHARE = 0.005;
const NEAR_RADIANS = 300 / 6371;

const partsOf = (f: CountryFeature): Rings[] =>
  f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
const asPolygon = (rings: Rings): Feature<Polygon> => ({
  type: 'Feature',
  properties: {},
  geometry: { type: 'Polygon', coordinates: rings },
});

/**
 * Drops far-flung and tiny parts so that a silhouette looks like the country people know: Portugal without the
 * Atlantic islands, France as mainland and Corsica, while Alaska and Indonesian Papua stay.
 */
export function mainParts(f: CountryFeature): CountryFeature {
  const parts = partsOf(f).map((rings) => ({ rings, area: geoArea(asPolygon(rings)) }));
  const largest = parts.reduce((a, b) => (b.area > a.area ? b : a));
  const keep = parts.filter((p) => {
    if (p === largest || p.area >= BIG_SHARE * largest.area) return true;
    if (p.area < NEAR_SHARE * largest.area) return false;
    const centroid = geoCentroid(asPolygon(p.rings));
    return largest.rings[0].some(
      (v) => geoDistance(centroid, v as [number, number]) <= NEAR_RADIANS,
    );
  });
  return { ...f, geometry: { type: 'MultiPolygon', coordinates: keep.map((p) => p.rings) } };
}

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
