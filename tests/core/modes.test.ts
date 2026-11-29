import { describe, expect, test } from 'vitest';
import { compatibleModes, validateAnswer } from '../../src/core/answers/modes';
import type { Question } from '../../src/core/questions/types';
import { defaultFilter } from '../../src/core/quiz/filter';
import { defaultSettings, normalizeSettings } from '../../src/core/quiz/settings';

const q = (over: Partial<Question>): Question => ({
  id: '0:capital-of:ITA',
  typeId: 'capital-of',
  subjectId: 'ITA',
  promptKind: 'country',
  optionKind: 'capital',
  mode: 'mcq',
  optionIds: ['ITA', 'ESP', 'GRC', 'PRT'],
  correctId: 'ITA',
  ...over,
});
const opts = { typoTolerance: 1 as const };

describe('compatibleModes', () => {
  test('capital-of, country-of-capital and flag-to-country accept all three modes', () => {
    for (const t of ['capital-of', 'country-of-capital', 'flag-to-country'] as const) {
      expect(compatibleModes(t)).toEqual(['mcq', 'typed', 'boolean']);
    }
  });
  test('country-to-flag has no typed mode', () => {
    expect(compatibleModes('country-to-flag')).toEqual(['mcq', 'boolean']);
  });
});

describe('validateAnswer', () => {
  test('mcq: the correct id is correct', () => {
    expect(validateAnswer(q({}), 'ITA', opts)).toBe(true);
  });
  test('mcq: another id is incorrect', () => {
    expect(validateAnswer(q({}), 'ESP', opts)).toBe(false);
  });
  test('boolean expected true: "true" is correct, "false" is not', () => {
    const b = q({ mode: 'boolean', optionIds: [], candidateId: 'ITA', expected: true });
    expect(validateAnswer(b, 'true', opts)).toBe(true);
    expect(validateAnswer(b, 'false', opts)).toBe(false);
  });
  test('boolean expected false: "false" is correct', () => {
    const b = q({ mode: 'boolean', optionIds: [], candidateId: 'ESP', expected: false });
    expect(validateAnswer(b, 'false', opts)).toBe(true);
    expect(validateAnswer(b, 'true', opts)).toBe(false);
  });
  test('boolean: garbage input is incorrect', () => {
    const b = q({ mode: 'boolean', optionIds: [], candidateId: 'ITA', expected: true });
    expect(validateAnswer(b, 'maybe', opts)).toBe(false);
  });
  test('typed capital: Roma is correct for a capital-of ITA question', () => {
    expect(validateAnswer(q({ mode: 'typed', optionIds: [] }), '  roma ', opts)).toBe(true);
  });
  test('typed capital: empty is incorrect', () => {
    expect(validateAnswer(q({ mode: 'typed', optionIds: [] }), '', opts)).toBe(false);
  });
  test('typed country: Italia is correct for a country-of-capital question', () => {
    const t = q({
      typeId: 'country-of-capital',
      promptKind: 'capital',
      optionKind: 'country',
      mode: 'typed',
      optionIds: [],
    });
    expect(validateAnswer(t, 'Italia', opts)).toBe(true);
  });
});

describe('settings', () => {
  test('normalizeSettings({}) equals defaultSettings', () => {
    expect(normalizeSettings({})).toEqual(defaultSettings);
  });
  test('defaultSettings values', () => {
    expect(defaultSettings).toEqual({
      typeIds: ['capital-of', 'country-of-capital', 'flag-to-country', 'country-to-flag'],
      answerModes: ['mcq'],
      count: 10,
      optionCount: 4,
      filter: defaultFilter,
      timer: { mode: 'off', seconds: 30 },
      feedback: 'immediate',
      suddenDeath: false,
      typoTolerance: 1,
    });
  });
  test('out-of-range values are clamped and unknown ids dropped', () => {
    const s = normalizeSettings({
      optionCount: 99,
      timer: { mode: 'total', seconds: 1 },
      typeIds: ['nope'],
    });
    expect(s.optionCount).toBe(6);
    expect(s.timer).toEqual({ mode: 'total', seconds: 5 });
    expect(s.typeIds).toEqual(defaultSettings.typeIds);
  });
  test('count accepts "all" and positive integers only', () => {
    expect(normalizeSettings({ count: 'all' }).count).toBe('all');
    expect(normalizeSettings({ count: 0 }).count).toBe(10);
    expect(normalizeSettings({ count: 7.9 }).count).toBe(7);
  });
  test('garbage input yields the defaults', () => {
    expect(normalizeSettings(null)).toEqual(defaultSettings);
    expect(normalizeSettings('x')).toEqual(defaultSettings);
  });
  test('a valid filter and tolerance survive normalization', () => {
    const s = normalizeSettings({
      filter: {
        continents: ['europe', 'bogus'],
        difficultyMin: 2,
        difficultyMax: 4,
        includeDependencies: true,
      },
      typoTolerance: 2,
    });
    expect(s.filter.continents).toEqual(['europe']);
    expect([s.filter.difficultyMin, s.filter.difficultyMax]).toEqual([2, 4]);
    expect(s.filter.includeDependencies).toBe(true);
    expect(s.typoTolerance).toBe(2);
  });
});
