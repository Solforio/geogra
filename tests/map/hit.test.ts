import { describe, expect, test } from 'vitest';
import { getAllCountries, getCountries, getCountry } from '../../src/data';
import { needsRing, nearestRing, resolvePick, ringRadius } from '../../src/map/hit';

describe('ringRadius', () => {
  test('a country that is already big on screen needs no ring', () => {
    expect(ringRadius(5000, 1)).toBe(0);
  });
  test('a tiny one gets a ring of about 8 px on screen at zoom 1', () => {
    expect(ringRadius(3, 1)).toBe(8);
  });
  test('the ring grows on screen with the zoom but never beyond 16 px', () => {
    const onScreen = (k: number) => ringRadius(0.001, k) * k; // a speck: its ring never disappears
    expect(onScreen(4)).toBeGreaterThan(8);
    for (const k of [1, 2, 4, 8, 20, 40]) expect(onScreen(k)).toBeLessThanOrEqual(16.0001);
    expect(onScreen(40)).toBeCloseTo(16);
  });
});

describe('ringRadius and the rendered scale', () => {
  test('on a phone-sized map (scale 0.5) the ring is twice as big in map units', () => {
    expect(ringRadius(3, 1, 0.5)).toBe(16);
    expect(ringRadius(3, 1, 1)).toBe(8);
  });
  test('the on-screen size stays about 8 px whatever the scale', () => {
    for (const scale of [0.4, 0.5, 1, 2])
      expect(ringRadius(0.001, 1, scale) * scale).toBeCloseTo(8);
  });
  test('only micro-states and polygon-less entities need a ring', () => {
    expect(needsRing(getCountry('VAT'))).toBe(true);
    expect(needsRing(getCountry('KIR'))).toBe(true);
    expect(needsRing(getCountry('GIB'))).toBe(true);
    expect(needsRing(getCountry('ITA'))).toBe(false);
    expect(needsRing(getCountry('SVN'))).toBe(false);
    expect(needsRing(getCountry('BEL'))).toBe(false);
  });
});

describe('nearestRing', () => {
  const rings = [
    { id: 'A', x: 0, y: 0, r: 10 },
    { id: 'B', x: 12, y: 0, r: 10 },
  ];
  test('among rings containing the point the one with the nearest centroid wins', () => {
    expect(nearestRing([4, 0], rings)).toBe('A');
    expect(nearestRing([8, 0], rings)).toBe('B');
  });
  test('null when no ring contains the point', () => {
    expect(nearestRing([40, 40], rings)).toBeNull();
  });
});

describe('resolvePick', () => {
  const sovereignPool = getCountries();
  const allPool = getAllCountries();
  test('a dependency outside the pool resolves to its sovereign state', () => {
    expect(resolvePick('GUF', sovereignPool)).toBe('FRA');
    expect(resolvePick('GRL', sovereignPool)).toBe('DNK');
  });
  test('a dependency inside the pool answers as itself', () => {
    expect(resolvePick('GUF', allPool)).toBe('GUF');
  });
  test('a country in the pool is unchanged', () => {
    expect(resolvePick('ITA', sovereignPool)).toBe('ITA');
    expect(resolvePick('ITA', allPool)).toBe('ITA');
  });
  test('an id that is in no pool and has no sovereign stays as is', () => {
    expect(resolvePick('ZZZ', sovereignPool)).toBe('ZZZ');
  });
});
