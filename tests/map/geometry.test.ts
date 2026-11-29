import { geoArea, geoPath } from 'd3-geo';
import type { MultiPolygon } from 'geojson';
import { describe, expect, test } from 'vitest';
import { SHAPE_MIN_AREA } from '../../src/core/questions/registry';
import { getCountry } from '../../src/data';
import { mainParts, silhouetteProjection } from '../../src/map/geometry';
import type { CountryFeature } from '../../src/map/world';
import { realWorld } from '../fixtures/synthetic-map';

const multi = (id: string, polygons: number[][][][]): CountryFeature => ({
  type: 'Feature',
  id,
  properties: { id },
  geometry: { type: 'MultiPolygon', coordinates: polygons },
});
const sq = (lon: number, lat: number, h: number): number[][][] => {
  const ring: number[][] = [];
  const step = 0.5;
  for (let y = -h; y < h; y += step) ring.push([lon - h, lat + y]);
  for (let x = -h; x < h; x += step) ring.push([lon + x, lat + h]);
  for (let y = h; y > -h; y -= step) ring.push([lon + h, lat + y]);
  for (let x = h; x > -h; x -= step) ring.push([lon + x, lat - h]);
  ring.push(ring[0]);
  return [ring];
};
const vertices = (f: CountryFeature): number[][] =>
  (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).flatMap((p) =>
    p.flat(),
  );
const partsOf = (f: CountryFeature) => (mainParts(f).geometry as MultiPolygon).coordinates.length;

describe('mainParts', () => {
  test('a tiny far-away part is dropped', () => {
    expect(partsOf(multi('X', [sq(0, 0, 5), sq(60, 0, 0.1)]))).toBe(1);
  });
  test('two comparable parts are both kept even when apart', () => {
    expect(partsOf(multi('X', [sq(0, 0, 3), sq(8, 0, 3)]))).toBe(2);
  });
  test('a small island right next to the main part is kept', () => {
    expect(partsOf(multi('X', [sq(0, 0, 5), sq(5.6, 0, 0.5)]))).toBe(2);
  });
});

describe('silhouetteProjection', () => {
  test('a country across the antimeridian projects to finite coordinates and fits the box', () => {
    const fiji = multi('FJI', [sq(178, -17, 1.5), sq(-179, -17, 1.5)]);
    const main = mainParts(fiji);
    const projection = silhouetteProjection(main, 200);
    for (const [lon, lat] of vertices(main)) {
      const p = projection([lon, lat])!;
      expect(Number.isFinite(p[0]) && Number.isFinite(p[1])).toBe(true);
    }
    const [[x0, y0], [x1, y1]] = geoPath(projection).bounds(main);
    for (const v of [x0, y0, x1, y1]) {
      expect(v).toBeGreaterThanOrEqual(-0.5);
      expect(v).toBeLessThanOrEqual(200.5);
    }
  });
});

describe('real data', () => {
  const world = realWorld();
  const main = (id: string) => mainParts(world.countries.get(id)!);

  test('no polygon wraps around the sphere (winding is right for d3-geo)', () => {
    for (const [id, f] of world.countries) expect(geoArea(f), id).toBeLessThan(1);
  });
  test('Portugal without the Atlantic islands', () => {
    expect(Math.min(...vertices(main('PRT')).map((v) => v[0]))).toBeGreaterThan(-20);
  });
  test('France is the mainland and Corsica only', () => {
    expect(Math.min(...vertices(main('FRA')).map((v) => v[1]))).toBeGreaterThan(40);
  });
  test('Indonesia keeps Papua', () => {
    expect(Math.max(...vertices(main('IDN')).map((v) => v[0]))).toBeGreaterThan(135);
  });
  test('the USA keeps Alaska and drops Hawaii', () => {
    const v = vertices(main('USA'));
    expect(Math.max(...v.map((p) => p[1]))).toBeGreaterThan(60);
    expect(v.some((p) => p[0] < -154 && p[1] < 25)).toBe(false);
  });
  test('Italy keeps Sardinia', () => {
    expect(
      vertices(main('ITA')).some((v) => v[0] > 8 && v[0] < 9.9 && v[1] > 38.9 && v[1] < 41.2),
    ).toBe(true);
  });
  test('Australia keeps Tasmania', () => {
    expect(Math.min(...vertices(main('AUS')).map((v) => v[1]))).toBeLessThan(-41);
  });
  test('Canada keeps Baffin Island and Newfoundland', () => {
    const v = vertices(main('CAN'));
    expect(v.some((p) => p[0] > -80 && p[0] < -62 && p[1] > 65 && p[1] < 72)).toBe(true);
    expect(v.some((p) => p[0] > -59 && p[0] < -53 && p[1] > 47 && p[1] < 50)).toBe(true);
  });
  test('Papua New Guinea keeps New Britain', () => {
    expect(
      vertices(main('PNG')).some((p) => p[0] > 148 && p[0] < 152.5 && p[1] < -4 && p[1] > -6.5),
    ).toBe(true);
  });
  test.each(['RUS', 'FJI', 'USA', 'IDN', 'ITA', 'JPN'])(
    '%s projects to a finite silhouette',
    (id) => {
      const f = main(id);
      const projection = silhouetteProjection(f, 240);
      const d = geoPath(projection)(f);
      expect(d).toBeTruthy();
      expect(d).not.toMatch(/NaN|Infinity/);
    },
  );
  test('Kiribati is below the shape threshold, so it is never asked as a silhouette', () => {
    expect(getCountry('KIR').area).toBeLessThan(SHAPE_MIN_AREA);
  });
});
