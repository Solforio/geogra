import { describe, expect, test } from 'vitest';
import { ROUND_SIZES, catalog, catalogSettings, getCatalogEntry } from '../../src/core/catalog';
import { buildQuiz } from '../../src/core/quiz/engine';

const entry = (id: string) => getCatalogEntry(id)!;

describe('catalog', () => {
  test('ids are unique and lookups ignore prototype keys', () => {
    const ids = catalog.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const bad of ['nope', '__proto__', 'constructor', 'toString', '']) {
      expect(getCatalogEntry(bad)).toBeUndefined();
    }
  });

  test('displays the seven quizzes in order', () => {
    expect(catalog.map((e) => e.id)).toEqual([
      'capitals',
      'flags',
      'shapes',
      'map',
      'neighbors',
      'continents',
      'mixed',
    ]);
    expect(ROUND_SIZES).toEqual([10, 25, 50, 'all']);
  });

  test('capitals: types, count and selectable answer modes', () => {
    const s = catalogSettings(entry('capitals'), 25);
    expect(s.typeIds).toEqual(['capital-of', 'country-of-capital']);
    expect(s.count).toBe(25);
    expect(s.answerModes).toEqual(['mcq']);
    expect(catalogSettings(entry('capitals'), 'all', 1).answerModes).toEqual(['typed']);
  });

  test('map quiz uses the map mode and needs the map', () => {
    const e = entry('map');
    expect(catalogSettings(e, 10).typeIds).toEqual(['locate-on-map']);
    expect(catalogSettings(e, 10).answerModes).toEqual(['map']);
    expect(e.usesMap).toBe(true);
    expect(entry('capitals').usesMap).toBe(false);
  });

  test('shapes offers multiple choice or typed', () => {
    const e = entry('shapes');
    expect(e.typeIds).toEqual(['shape-to-country']);
    expect(e.modes).toEqual([['mcq'], ['typed']]);
    expect(e.usesMap).toBe(true);
  });

  test('an out-of-range mode index falls back to the default mode', () => {
    expect(catalogSettings(entry('capitals'), 10, 99).answerModes).toEqual(['mcq']);
  });

  test.each(catalog.flatMap((e) => e.modes.map((_m, i) => [e.id, i] as const)))(
    '%s (mode %i) builds a non-empty quiz',
    (id, i) => {
      const settings = catalogSettings(entry(id), 10, i);
      expect(buildQuiz({ ...settings, seed: 'x' }).length).toBeGreaterThan(0);
    },
  );
});
