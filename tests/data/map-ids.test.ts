import { describe, expect, test } from 'vitest';
import type { Feature, MultiPolygon, Polygon } from 'geojson';
import { datasetIds, buildCountries } from '../../scripts/data/build-dataset';
import { classifyUnit, moveCrimea } from '../../scripts/data/map-ids';
import mledoze from '../fixtures/mledoze.sample.json';
import wikidata from '../fixtures/wikidata.sample.json';

const ids = new Set(['ITA', 'GBR', 'SOM', 'CYP', 'XKX', 'UKR', 'RUS', 'ATA']);
const unit = (ISO_A3_EH: string, ADM0_A3 = ISO_A3_EH, SU_A3 = ISO_A3_EH) => ({
  ISO_A3_EH,
  ADM0_A3,
  SU_A3,
});

describe('classifyUnit', () => {
  test('a normal unit maps to its ISO code', () => {
    expect(classifyUnit(unit('ITA'), ids)).toEqual({ kind: 'country', id: 'ITA' });
  });
  test('England (a GBR unit) maps to GBR so the four nations dissolve into one', () => {
    expect(classifyUnit(unit('GBR', 'GBR', 'ENG'), ids)).toEqual({ kind: 'country', id: 'GBR' });
  });
  test('Kosovo has no ISO code in the source and maps to XKX', () => {
    expect(classifyUnit(unit('-99', 'KOS', 'KOS'), ids)).toEqual({ kind: 'country', id: 'XKX' });
  });
  test('Somaliland is part of Somalia', () => {
    expect(classifyUnit(unit('-99', 'SOL', 'SOL'), ids)).toEqual({ kind: 'country', id: 'SOM' });
  });
  test('Northern Cyprus is part of Cyprus', () => {
    expect(classifyUnit(unit('-99', 'CYN', 'CYN'), ids)).toEqual({ kind: 'country', id: 'CYP' });
  });
  test('Western Sahara is the only neutral unit', () => {
    expect(classifyUnit(unit('ESH', 'SAH', 'SAH'), ids)).toEqual({ kind: 'neutral', id: 'SAH' });
  });
  test.each(['NJM', 'ATC', 'KAS'])('unit %s is excluded', (su) => {
    expect(classifyUnit(unit('NOR', 'NOR', su), ids)).toBeNull();
  });
  test.each(['ATA', 'SGS', 'IOT', 'ATF', 'HMD'])('territory %s is excluded', (code) => {
    expect(classifyUnit(unit(code), new Set([code]))).toBeNull();
  });
  test('an id that is not in the dataset is dropped', () => {
    expect(classifyUnit(unit('ZZZ'), ids)).toBeNull();
  });
  test('other -99 units (e.g. Siachen) are dropped', () => {
    expect(classifyUnit(unit('-99', 'KAS', 'KAS'), ids)).toBeNull();
  });
});

describe('moveCrimea', () => {
  const square = (cx: number, cy: number, r: number): number[][][] => [
    [
      [cx - r, cy - r],
      [cx + r, cy - r],
      [cx + r, cy + r],
      [cx - r, cy + r],
      [cx - r, cy - r],
    ],
  ];
  const feature = (
    id: string,
    polygons: number[][][][],
  ): Feature<MultiPolygon, { id: string }> => ({
    type: 'Feature',
    properties: { id },
    geometry: { type: 'MultiPolygon', coordinates: polygons },
  });

  test('the Russian polygon containing Crimea moves to Ukraine, the rest stays', () => {
    const features = [
      feature('RUS', [square(100, 60, 20), square(34, 45, 1)]),
      feature('UKR', [square(31, 49, 3)]),
    ];
    const out = moveCrimea(features);
    const rus = out.find((f) => f.properties.id === 'RUS')!;
    expect((rus.geometry as MultiPolygon).coordinates).toHaveLength(1);
    const ukrPolys = out
      .filter((f) => f.properties.id === 'UKR')
      .flatMap((f) =>
        f.geometry.type === 'Polygon'
          ? [(f.geometry as Polygon).coordinates]
          : (f.geometry as MultiPolygon).coordinates,
      );
    expect(ukrPolys).toHaveLength(2);
  });
  test('Sevastopol (a separate polygon) moves too; unrelated Russian polygons stay', () => {
    const features = [
      feature('RUS', [square(100, 60, 20), square(34, 45, 0.4), square(33.5, 44.6, 0.2)]),
      feature('UKR', [square(31, 49, 3)]),
    ];
    const rus = moveCrimea(features).find((f) => f.properties.id === 'RUS')!;
    expect((rus.geometry as MultiPolygon).coordinates).toHaveLength(1);
  });
  test('without a Russian feature the input is returned unchanged', () => {
    const features = [feature('UKR', [square(31, 49, 3)])];
    expect(moveCrimea(features)).toEqual(features);
  });
});

describe('datasetIds', () => {
  test('is exactly the set of ids buildCountries produces', () => {
    const overrides = {
      VAT: { status: 'observer' as const },
      PSE: { status: 'observer' as const },
      TWN: { status: 'partially_recognized' as const },
      XKX: { status: 'partially_recognized' as const },
    };
    const deps = { GUM: 'USA' };
    const built = buildCountries({
      mledoze,
      wikidata,
      overrides,
      aliases: {},
      dependencies: deps,
      flagKeys: Object.fromEntries(
        mledoze.map((m, i) => [
          m.cca3 === 'UNK' ? 'XKX' : m.cca3,
          i.toString(16).padStart(12, '0'),
        ]),
      ),
      borderRemovals: [],
      shapeIds: new Set<string>(),
    })
      .map((c) => c.id)
      .sort();
    expect([...datasetIds(mledoze, overrides, deps)].sort()).toEqual(built);
  });
});
