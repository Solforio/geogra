import { readFileSync } from 'node:fs';
import type { Topology } from 'topojson-specification';
import { getAllCountries } from '../../src/data';
import { parseTopology, type CountryFeature, type WorldMap } from '../../src/map/world';

/** Half-size in degrees of the synthetic square drawn for an entity. */
const HALF: Record<string, number> = { ITA: 12, VAT: 0.03, SMR: 0.03, MCO: 0.03 };

function square(lon: number, lat: number, h: number): number[][][] {
  // Clockwise exterior ring, as d3-geo and TopoJSON expect.
  return [
    [
      [lon - h, lat - h],
      [lon - h, lat + h],
      [lon + h, lat + h],
      [lon + h, lat - h],
      [lon - h, lat - h],
    ],
  ];
}

const feature = (id: string, lon: number, lat: number, h: number): CountryFeature => ({
  type: 'Feature',
  id,
  properties: { id },
  geometry: { type: 'Polygon', coordinates: square(lon, lat, h) },
});

/**
 * One small square per dataset entity at its coordinates (Italy is bigger and contains the Vatican and San Marino
 * markers), plus a neutral Western Sahara. Deterministic and tiny: used by the UI tests instead of real geometry.
 */
export function syntheticWorld(): WorldMap {
  const countries = new Map<string, CountryFeature>();
  for (const c of getAllCountries()) {
    const [lat, lng] = c.latlng;
    const half = HALF[c.id] ?? (c.status === 'dependency' ? 0.5 : 1.5);
    countries.set(c.id, feature(c.id, lng, lat, half));
  }
  return { countries, neutral: [feature('SAH', -13, 24.5, 2)] };
}

/** The real generated topology, parsed exactly as the app parses it. */
export function realWorld(): WorldMap {
  const topo = JSON.parse(readFileSync('public/map/world-50m.topo.json', 'utf8')) as Topology;
  return parseTopology(topo);
}
