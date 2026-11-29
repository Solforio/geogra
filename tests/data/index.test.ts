import { describe, expect, test } from 'vitest';
import {
  datasetVersion,
  getAllCountries,
  getCountries,
  getCountry,
  getDependencies,
  isFlagUnique,
  neighbors,
  primaryCapital,
} from '../../src/data';

describe('data loader', () => {
  test('getCountries returns 197 entries sorted by id', () => {
    const all = getCountries();
    expect(all).toHaveLength(197);
    const ids = all.map((c) => c.id);
    expect(ids).toEqual([...ids].sort());
  });
  test('getDependencies returns the 45 dependencies, getAllCountries all 242', () => {
    expect(getDependencies()).toHaveLength(45);
    expect(getAllCountries()).toHaveLength(242);
    expect(getCountries().some((c) => c.status === 'dependency')).toBe(false);
    expect(getCountry('GRL').sovereignId).toBe('DNK');
  });
  test('isFlagUnique: dependencies sharing a flag are not unique, their sovereign stays eligible', () => {
    expect(isFlagUnique(getCountry('GLP'))).toBe(false);
    expect(isFlagUnique(getCountry('SJM'))).toBe(false);
    expect(isFlagUnique(getCountry('FRA'))).toBe(true);
    expect(isFlagUnique(getCountry('NOR'))).toBe(true);
    expect(isFlagUnique(getCountry('ITA'))).toBe(true);
    expect(isFlagUnique(getCountry('GRL'))).toBe(true);
  });
  test('Monaco and Indonesia (identical-looking flags) are both flag-ambiguous', () => {
    expect(isFlagUnique(getCountry('MCO'))).toBe(false);
    expect(isFlagUnique(getCountry('IDN'))).toBe(false);
  });
  test('neighbors resolves borders to countries; islands have none', () => {
    expect(neighbors(getCountry('ITA')).map((c) => c.id)).toEqual([
      'AUT',
      'CHE',
      'FRA',
      'SMR',
      'SVN',
      'VAT',
    ]);
    expect(neighbors(getCountry('AUS'))).toEqual([]);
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
