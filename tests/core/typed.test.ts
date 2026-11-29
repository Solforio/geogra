import { describe, expect, test } from 'vitest';
import { checkTyped, type Tolerance } from '../../src/core/answers/typed';
import { getCountry } from '../../src/data';

const ok = (
  input: string,
  id: string,
  kind: 'country' | 'capital' = 'country',
  tolerance: Tolerance = 1,
) => checkTyped(input, getCountry(id), kind, tolerance).correct;

describe('exact matches', () => {
  test.each(['italia', 'ITALIA', '  Italia ', 'Italy'])('country %j is ok for ITA', (s) => {
    expect(ok(s, 'ITA')).toBe(true);
  });
  test.each(['Roma', 'Rome'])('capital %j is ok for ITA', (s) => {
    expect(ok(s, 'ITA', 'capital')).toBe(true);
  });
  test.each(['Birmania', 'Myanmar', 'Burma'])('alias %j is ok for MMR', (s) => {
    expect(ok(s, 'MMR')).toBe(true);
  });
  test.each(["Cote d'Ivoire", 'Costa d Avorio', 'ivory coast'])('alias %j is ok for CIV', (s) => {
    expect(ok(s, 'CIV')).toBe(true);
  });
});

describe('articles, elisions, accents', () => {
  test.each(['Avana', "L'Avana"])('capital %j is ok for CUB', (s) => {
    expect(ok(s, 'CUB', 'capital')).toBe(true);
  });
  test.each(['Cairo', 'Il Cairo'])('capital %j is ok for EGY', (s) => {
    expect(ok(s, 'EGY', 'capital')).toBe(true);
  });
  test.each([
    ['The Gambia', 'GMB'],
    ['Gambia', 'GMB'],
    ['The Bahamas', 'BHS'],
  ])('article in input: %j is ok for %s', (s, id) => {
    expect(ok(s, id)).toBe(true);
  });
  test('source accents: Reykjavik is ok for ISL capital at tolerance 0', () => {
    expect(ok('Reykjavik', 'ISL', 'capital', 0)).toBe(true);
  });
  test('Copenaghen is ok for DNK capital at tolerance 0', () => {
    expect(ok('Copenaghen', 'DNK', 'capital', 0)).toBe(true);
  });
  test('Kingston is ok for both JAM and NFK (shared capital name)', () => {
    expect(ok('Kingston', 'JAM', 'capital')).toBe(true);
    expect(ok('Kingston', 'NFK', 'capital')).toBe(true);
  });
});

describe('typo tolerance', () => {
  test('Francea is ok for FRA at tolerance 1', () => {
    expect(ok('Francea', 'FRA', 'country', 1)).toBe(true);
  });
  test('Francea is not ok for FRA at tolerance 0', () => {
    expect(ok('Francea', 'FRA', 'country', 0)).toBe(false);
  });
  test('Germnia is ok for DEU at tolerance 1', () => {
    expect(ok('Germnia', 'DEU', 'country', 1)).toBe(true);
  });
  test('length scaling: on a 4-letter form tolerance 2 still allows only 1 edit', () => {
    expect(ok('Cub', 'CUB', 'country', 2)).toBe(true);
    expect(ok('Cu', 'CUB', 'country', 2)).toBe(false);
  });
  test('exact flag: exact match is exact, a typo is correct but not exact', () => {
    expect(checkTyped('Italia', getCountry('ITA'), 'country', 1)).toEqual({
      correct: true,
      exact: true,
    });
    expect(checkTyped('Italiaa', getCountry('ITA'), 'country', 1)).toEqual({
      correct: true,
      exact: false,
    });
  });
});

describe('ambiguity rejection (near-miss of a different valid entity)', () => {
  test('Niger / Nigeria', () => {
    expect(ok('Niger', 'NGA', 'country', 2)).toBe(false);
    expect(ok('Nigeria', 'NER', 'country', 2)).toBe(false);
    expect(ok('Niger', 'NER', 'country', 2)).toBe(true);
    expect(ok('Nigeria', 'NGA', 'country', 2)).toBe(true);
  });
  test('Iran / Iraq', () => {
    expect(ok('Iran', 'IRQ', 'country', 2)).toBe(false);
    expect(ok('Iraq', 'IRQ', 'country', 2)).toBe(true);
  });
  test('Austria / Australia', () => {
    expect(ok('Austria', 'AUS', 'country', 2)).toBe(false);
    expect(ok('Australia', 'AUT', 'country', 2)).toBe(false);
  });
  test('Guinea family', () => {
    expect(ok('Guinea Bisau', 'GNB')).toBe(true);
    expect(ok('Guinea', 'GNB')).toBe(false);
    expect(ok('Guinea Equatoriale', 'GNQ')).toBe(true);
    expect(ok('Sudan', 'SSD')).toBe(false);
  });
  test('the ambiguity pool includes dependencies: Guam is not accepted for USA', () => {
    expect(ok('Guam', 'USA')).toBe(false);
  });
});

describe('degenerate input', () => {
  test.each(['', '   '])('empty input %j is never correct', (s) => {
    expect(ok(s, 'ITA')).toBe(false);
    expect(ok(s, 'ITA', 'capital')).toBe(false);
  });
  test('a 2000-character input is rejected without throwing', () => {
    expect(ok('x'.repeat(2000), 'ITA')).toBe(false);
  });
});
