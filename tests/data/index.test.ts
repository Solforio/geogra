import { describe, expect, test } from 'vitest';
import { datasetVersion, getCountries, getCountry, primaryCapital } from '../../src/data';

describe('data loader', () => {
  test('getCountries returns 197 entries sorted by id', () => {
    const all = getCountries();
    expect(all).toHaveLength(197);
    const ids = all.map((c) => c.id);
    expect(ids).toEqual([...ids].sort());
  });
  test('getCountry finds by id and throws on unknown ids', () => {
    expect(getCountry('ITA').names.en).toBe('Italy');
    expect(() => getCountry('XXX')).toThrow();
  });
  test('primaryCapital returns the primary capital', () => {
    expect(primaryCapital(getCountry('ZAF')).names.en).toBe('Pretoria');
  });
  test('datasetVersion is the dataset hash', () => {
    expect(datasetVersion).toMatch(/^[0-9a-f]{12}$/);
  });
});
