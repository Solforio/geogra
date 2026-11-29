import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { flagKey } from '../../scripts/data/flag-key';

const svg = (iso2: string) => readFileSync(`node_modules/flag-icons/flags/4x3/${iso2}.svg`);

describe('flagKey', () => {
  test('is 12 hex chars', () => {
    expect(flagKey(svg('it'))).toMatch(/^[0-9a-f]{12}$/);
  });
  test('France and Guadeloupe render identically despite different SVG source', () => {
    expect(flagKey(svg('fr'))).toBe(flagKey(svg('gp')));
  });
  test('Norway and Svalbard share a key despite slightly different colors', () => {
    expect(flagKey(svg('no'))).toBe(flagKey(svg('sj')));
  });
  test('Netherlands and Caribbean Netherlands share a key', () => {
    expect(flagKey(svg('nl'))).toBe(flagKey(svg('bq')));
  });
  test('United Kingdom and Saint Helena share a key', () => {
    expect(flagKey(svg('gb'))).toBe(flagKey(svg('sh')));
  });
  test('different flags differ: Italy vs Ireland, Chad vs Romania', () => {
    expect(flagKey(svg('it'))).not.toBe(flagKey(svg('ie')));
    expect(flagKey(svg('td'))).not.toBe(flagKey(svg('ro')));
  });
});
