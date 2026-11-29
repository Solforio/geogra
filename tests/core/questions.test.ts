// @vitest-environment jsdom
import { describe, expect, test } from 'vitest';
import { createRng } from '../../src/core/rng';
import { generateQuestion } from '../../src/core/questions/generate';
import { questionTypes } from '../../src/core/questions/registry';
import type { QuestionTypeId } from '../../src/core/questions/types';
import { getCountries, getCountry } from '../../src/data';
import type { Country } from '../../src/data/types';
import { localeState, setLocale } from '../../src/i18n/locale.svelte';

const pool = getCountries();
const typeIds: QuestionTypeId[] = [
  'capital-of',
  'country-of-capital',
  'flag-to-country',
  'country-to-flag',
];
const clone = (c: Country, id: string): Country => ({ ...c, id });

describe('question types', () => {
  test('registry has the four M1 types with the expected kinds', () => {
    expect(questionTypes['capital-of']).toMatchObject({
      promptKind: 'country',
      optionKind: 'capital',
    });
    expect(questionTypes['country-of-capital']).toMatchObject({
      promptKind: 'capital',
      optionKind: 'country',
    });
    expect(questionTypes['flag-to-country']).toMatchObject({
      promptKind: 'flag',
      optionKind: 'country',
    });
    expect(questionTypes['country-to-flag']).toMatchObject({
      promptKind: 'country',
      optionKind: 'flag',
    });
  });
  const SAME_NAME = ['DJI', 'LUX', 'MCO', 'PAN', 'SGP', 'SMR', 'VAT'];
  const LOOKALIKE = ['IDN', 'MCO']; // identical-looking flags (data/overrides/lookalike-flags.json)
  test('every default-pool country is eligible for every type except same-name capitals and look-alike flags', () => {
    for (const c of pool) {
      expect(questionTypes['flag-to-country'].eligible(c), c.id).toBe(!LOOKALIKE.includes(c.id));
      expect(questionTypes['country-to-flag'].eligible(c), c.id).toBe(!LOOKALIKE.includes(c.id));
      for (const id of ['capital-of', 'country-of-capital'] as const) {
        expect(questionTypes[id].eligible(c), `${id} ${c.id}`).toBe(!SAME_NAME.includes(c.id));
      }
    }
  });
  test('a dependency that shares its flag with another entity is ineligible for flag types', () => {
    const glp = getCountry('GLP');
    expect(questionTypes['flag-to-country'].eligible(glp)).toBe(false);
    expect(questionTypes['country-to-flag'].eligible(glp)).toBe(false);
    expect(questionTypes['capital-of'].eligible(glp)).toBe(true);
    expect(questionTypes['flag-to-country'].eligible(getCountry('GRL'))).toBe(true);
  });
  test('a synthetic dependency sharing the flagKey of ITA is never offered as a flag option', () => {
    const italy = getCountry('ITA');
    const twin = { ...clone(italy, 'ZZZ'), status: 'dependency' as const, sovereignId: 'ITA' };
    const p = [
      italy,
      twin,
      getCountry('ESP'),
      getCountry('GRC'),
      getCountry('PRT'),
      getCountry('FRA'),
    ];
    for (let n = 0; n < 30; n++) {
      const q = generateQuestion(
        questionTypes['country-to-flag'],
        italy,
        p,
        4,
        createRng('fk' + n),
      );
      expect(q.optionIds).not.toContain('ZZZ');
    }
  });
});

describe('generateQuestion', () => {
  test.each([2, 4, 6])('options contain the answer, no duplicates, length %i', (n) => {
    for (const id of typeIds) {
      const q = generateQuestion(
        questionTypes[id],
        getCountry('FRA'),
        pool,
        n,
        createRng(`${id}${n}`),
      );
      expect(q.optionIds).toHaveLength(n);
      expect(new Set(q.optionIds).size).toBe(n);
      expect(q.optionIds).toContain(q.correctId);
      expect(q.correctId).toBe('FRA');
    }
  });
  test('distractors prefer the same subregion', () => {
    const italy = getCountry('ITA');
    for (let s = 0; s < 50; s++) {
      const q = generateQuestion(questionTypes['capital-of'], italy, pool, 4, createRng(`sub${s}`));
      for (const id of q.optionIds) expect(getCountry(id).subregion).toBe(italy.subregion);
    }
  });
  test('shortage: options clamp to the pool size, never duplicate', () => {
    const tiny = [getCountry('ITA'), getCountry('JPN'), getCountry('BRA')];
    const q = generateQuestion(
      questionTypes['flag-to-country'],
      tiny[0],
      tiny,
      6,
      createRng('tiny'),
    );
    expect(q.optionIds).toHaveLength(3);
    expect(new Set(q.optionIds).size).toBe(3);
  });
  test('shortage: widens from subregion to continent to the whole pool', () => {
    const p = ['ITA', 'JPN', 'BRA', 'AUS', 'EGY'].map(getCountry);
    const q = generateQuestion(questionTypes['flag-to-country'], p[0], p, 4, createRng('wide'));
    expect(q.optionIds).toHaveLength(4);
    expect(new Set(q.optionIds).size).toBe(4);
  });
  test('options never share a label: a country with the same capital name is skipped', () => {
    const italy = getCountry('ITA');
    const twin = clone(italy, 'AAA');
    const p = [italy, twin, getCountry('JPN'), getCountry('BRA')];
    const q = generateQuestion(questionTypes['capital-of'], italy, p, 4, createRng('twin'));
    expect(q.optionIds).not.toContain('AAA');
    expect(new Set(q.optionIds).size).toBe(q.optionIds.length);
  });
  test('countries ineligible for the type (no capital) are never offered as options', () => {
    const italy = getCountry('ITA');
    const noCapital = { ...clone(italy, 'ZZZ'), capitals: [] };
    const p = [italy, noCapital, getCountry('ESP'), getCountry('GRC'), getCountry('PRT')];
    for (let s = 0; s < 30; s++) {
      const q = generateQuestion(questionTypes['capital-of'], italy, p, 4, createRng(`ne${s}`));
      expect(q.optionIds).not.toContain('ZZZ');
    }
  });
  test('same seed gives the same question; different seeds vary the option order', () => {
    const gen = (s: string) =>
      generateQuestion(questionTypes['capital-of'], getCountry('DEU'), pool, 4, createRng(s));
    expect(gen('x')).toEqual(gen('x'));
    const orders = new Set(Array.from({ length: 20 }, (_, i) => gen(`v${i}`).optionIds.join()));
    expect(orders.size).toBeGreaterThan(1);
  });
  test('questions are language independent: ids only, unaffected by locale', () => {
    const gen = () =>
      generateQuestion(questionTypes['capital-of'], getCountry('ESP'), pool, 4, createRng('lang'));
    setLocale('it');
    const a = JSON.stringify(gen());
    setLocale('en');
    const b = JSON.stringify(gen());
    expect(localeState.current).toBe('en');
    expect(a).toBe(b);
    expect(Object.keys(JSON.parse(a)).sort()).toEqual(
      ['correctId', 'mode', 'optionIds', 'optionKind', 'promptKind', 'subjectId', 'typeId'].sort(),
    );
    expect(a).not.toMatch(/Spagna|Spain|Madrid/);
  });
});
