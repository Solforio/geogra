import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { feature } from 'topojson-client';
import type { Topology } from 'topojson-specification';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { describe, expect, test } from 'vitest';
import { pointInFeature } from '../../scripts/data/geo-utils';
import type { Dataset } from '../../src/data/types';
import world from '../../src/data/world.json';

const file = 'public/map/world-50m.topo.json';
const raw = readFileSync(file);
const topo = JSON.parse(raw.toString('utf8')) as Topology;
const countries = feature(topo, topo.objects.countries) as unknown as FeatureCollection<
  Polygon | MultiPolygon
>;
const neutral = feature(topo, topo.objects.neutral) as unknown as FeatureCollection<
  Polygon | MultiPolygon
>;
const data = world as unknown as Dataset;
const byId = (id: string): Feature<Polygon | MultiPolygon> =>
  countries.features.find((f) => f.id === id)!;
const vertices = (f: Feature<Polygon | MultiPolygon>): number[][] =>
  (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).flatMap((p) =>
    p.flat(),
  );
const polygonCount = (f: Feature<Polygon | MultiPolygon>) =>
  f.geometry.type === 'Polygon' ? 1 : f.geometry.coordinates.length;

// Budget for the gzipped topology, measured when the file was first generated (+10 %).
const GZIP_BUDGET_BYTES = 125_000; // measured 111,907 bytes (35 % Visvalingam, quantization 1e5), +10 %

describe('world topology', () => {
  test('one geometry per id, no duplicates', () => {
    const ids = countries.features.map((f) => f.id as string);
    expect(new Set(ids).size).toBe(ids.length);
  });
  test('all 197 sovereign ids have a shape, including micro-states and recent additions', () => {
    const have = new Set(countries.features.map((f) => f.id));
    for (const c of data.countries.filter((c) => c.status !== 'dependency')) {
      expect(have.has(c.id), c.id).toBe(true);
    }
    for (const id of ['XKX', 'VAT', 'MCO', 'SMR', 'TWN', 'PSE'])
      expect(have.has(id), id).toBe(true);
  });
  test('hasShape in the dataset matches the topology exactly', () => {
    const have = new Set(countries.features.map((f) => f.id));
    for (const c of data.countries) expect(c.hasShape, c.id).toBe(have.has(c.id));
  });
  test('dependencies without a shape are exactly the recorded set', () => {
    const missing = data.countries
      .filter((c) => c.status === 'dependency' && !c.hasShape)
      .map((c) => c.id)
      .sort();
    expect(missing).toEqual(['GIB']);
  });
  test('the neutral object holds exactly Western Sahara', () => {
    expect(neutral.features.map((f) => f.id)).toEqual(['SAH']);
  });
  test('excluded units are absent', () => {
    const have = new Set(countries.features.map((f) => f.id));
    for (const id of ['NJM', 'ATA', 'ATC', 'SGS', 'IOT', 'ATF', 'HMD']) {
      expect(have.has(id), id).toBe(false);
    }
  });
  test('the United Kingdom is one geometry spanning Scotland to England', () => {
    const lats = vertices(byId('GBR')).map((v) => v[1]);
    expect(Math.max(...lats) - Math.min(...lats)).toBeGreaterThan(8);
  });
  test('Portugal includes the Atlantic islands', () => {
    expect(Math.min(...vertices(byId('PRT')).map((v) => v[0]))).toBeLessThan(-20);
  });
  test('Somaliland belongs to Somalia and Northern Cyprus to Cyprus', () => {
    expect(pointInFeature(byId('SOM'), [46, 9.5])).toBe(true);
    expect(pointInFeature(byId('CYP'), [33.5, 35.3])).toBe(true);
  });
  test('Crimea is drawn inside Ukraine (internationally recognized borders)', () => {
    expect(pointInFeature(byId('UKR'), [34.1, 45.0])).toBe(true);
    expect(pointInFeature(byId('UKR'), [33.5, 44.6])).toBe(true);
    expect(pointInFeature(byId('RUS'), [34.1, 45.0])).toBe(false);
  });
  test('micro-states and archipelagos keep their polygons', () => {
    expect(polygonCount(byId('VAT'))).toBe(1);
    expect(polygonCount(byId('IDN'))).toBeGreaterThanOrEqual(4);
  });
  test('gzipped size stays within the pinned budget', () => {
    expect(GZIP_BUDGET_BYTES).toBeGreaterThan(0);
    expect(gzipSync(raw).length).toBeLessThanOrEqual(GZIP_BUDGET_BYTES);
  });
});
