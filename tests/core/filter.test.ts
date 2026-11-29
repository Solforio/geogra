import { describe, expect, test } from 'vitest';
import {
  defaultFilter,
  filterOptions,
  filterPool,
  type PoolFilter,
} from '../../src/core/quiz/filter';
import { getAllCountries } from '../../src/data';

const all = getAllCountries();
const f = (over: Partial<PoolFilter>): PoolFilter => ({ ...defaultFilter, ...over });

describe('filterPool', () => {
  test('default filter returns exactly the 197 non-dependencies', () => {
    const r = filterPool(all, defaultFilter);
    expect(r).toHaveLength(197);
    expect(r.some((c) => c.status === 'dependency')).toBe(false);
  });
  test('includeDependencies returns all 242', () => {
    expect(filterPool(all, f({ includeDependencies: true }))).toHaveLength(242);
  });
  test('continent filter returns only that continent and matches a manual count', () => {
    const r = filterPool(all, f({ continents: ['europe'] }));
    const manual = all.filter((c) => c.continent === 'europe' && c.status !== 'dependency');
    expect(r.map((c) => c.id)).toEqual(manual.map((c) => c.id));
    expect(r.length).toBeGreaterThan(40);
  });
  test('two continents give the union', () => {
    const eu = filterPool(all, f({ continents: ['europe'] })).length;
    const oc = filterPool(all, f({ continents: ['oceania'] })).length;
    expect(filterPool(all, f({ continents: ['europe', 'oceania'] }))).toHaveLength(eu + oc);
  });
  test('continent AND subregion combine across groups', () => {
    const r = filterPool(all, f({ continents: ['europe'], subregions: ['Southern Europe'] }));
    expect(r.length).toBeGreaterThan(5);
    for (const c of r) {
      expect(c.continent).toBe('europe');
      expect(c.subregion).toBe('Southern Europe');
    }
  });
  test('region filter matches Country.region', () => {
    const r = filterPool(all, f({ regions: ['Africa'] }));
    expect(r.length).toBeGreaterThan(40);
    for (const c of r) expect(c.region).toBe('Africa');
  });
  test('difficulty range 1..1 returns only difficulty-1 countries', () => {
    const r = filterPool(all, f({ difficultyMin: 1, difficultyMax: 1 }));
    expect(r.length).toBeGreaterThan(10);
    for (const c of r) expect(c.difficulty).toBe(1);
  });
  test('inverted difficulty range returns an empty list', () => {
    expect(filterPool(all, f({ difficultyMin: 5, difficultyMax: 1 }))).toEqual([]);
  });
  test('a tiny filter (Oceania, difficulty 1) does not throw and respects the criteria', () => {
    const r = filterPool(all, f({ continents: ['oceania'], difficultyMin: 1, difficultyMax: 1 }));
    for (const c of r) {
      expect(c.continent).toBe('oceania');
      expect(c.difficulty).toBe(1);
    }
  });
  test('input order is preserved', () => {
    const r = filterPool(all, f({ continents: ['asia'] }));
    expect(r.map((c) => c.id)).toEqual([...r.map((c) => c.id)].sort());
  });
});

describe('filterOptions', () => {
  test('lists the six continents and the subregions of each region', () => {
    const o = filterOptions(all);
    expect(o.continents).toHaveLength(6);
    const europe = o.regions.find((r) => r.region === 'Europe')!;
    expect(europe.subregions).toContain('Southern Europe');
  });
});
