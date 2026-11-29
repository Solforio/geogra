import { describe, expect, test } from 'vitest';
import { generateQuestion } from '../../src/core/questions/generate';
import { questionTypes } from '../../src/core/questions/registry';
import type { QuestionTypeId } from '../../src/core/questions/types';
import { defaultFilter } from '../../src/core/quiz/filter';
import { buildQuiz, countUsableSubjects, type QuizConfig } from '../../src/core/quiz/engine';
import { defaultSettings } from '../../src/core/quiz/settings';
import { createRng } from '../../src/core/rng';
import { getAllCountries, getCountries, getCountry, isFlagUnique } from '../../src/data';

const cfg = (over: Partial<QuizConfig> = {}): QuizConfig => ({
  ...defaultSettings,
  seed: 'm2',
  ...over,
});
const pool = getCountries();

describe('generateQuestion modes', () => {
  test('typed: no options, mode typed, answer is the subject', () => {
    const q = generateQuestion(
      questionTypes['capital-of'],
      getCountry('ITA'),
      pool,
      4,
      createRng('t'),
      'typed',
    );
    expect(q.mode).toBe('typed');
    expect(q.optionIds).toEqual([]);
    expect(q.correctId).toBe('ITA');
  });
  test('boolean: candidate is in the pool and expected matches candidate === subject', () => {
    for (let i = 0; i < 100; i++) {
      const q = generateQuestion(
        questionTypes['capital-of'],
        getCountry('FRA'),
        pool,
        4,
        createRng(`b${i}`),
        'boolean',
      );
      expect(q.optionIds).toEqual([]);
      expect(pool.some((c) => c.id === q.candidateId)).toBe(true);
      expect(q.expected).toBe(q.candidateId === 'FRA');
    }
  });
  test('boolean: over 200 seeds both true and false statements occur', () => {
    const seen = new Set<boolean>();
    for (let i = 0; i < 200; i++) {
      seen.add(
        generateQuestion(
          questionTypes['capital-of'],
          getCountry('DEU'),
          pool,
          4,
          createRng(`bb${i}`),
          'boolean',
        ).expected!,
      );
    }
    expect(seen).toEqual(new Set([true, false]));
  });
  test('boolean: false candidates mostly share the subject subregion (plausible)', () => {
    let same = 0;
    let falses = 0;
    for (let i = 0; i < 200; i++) {
      const q = generateQuestion(
        questionTypes['capital-of'],
        getCountry('ESP'),
        pool,
        4,
        createRng(`bp${i}`),
        'boolean',
      );
      if (!q.expected) {
        falses++;
        if (getCountry(q.candidateId!).subregion === getCountry('ESP').subregion) same++;
      }
    }
    expect(same / falses).toBeGreaterThanOrEqual(0.8);
  });
  test('boolean with a single-country pool falls back to the true statement', () => {
    const only = [getCountry('ITA')];
    const q = generateQuestion(
      questionTypes['capital-of'],
      only[0],
      only,
      4,
      createRng('one'),
      'boolean',
    );
    expect(q.expected).toBe(true);
    expect(q.candidateId).toBe('ITA');
  });
});

describe('buildQuiz with modes, filters and counts', () => {
  test('typed is never produced for country-to-flag: it falls back to mcq when mcq is also allowed', () => {
    const qs = buildQuiz(
      cfg({ typeIds: ['country-to-flag'], answerModes: ['typed', 'mcq'], count: 20 }),
    );
    expect(qs).toHaveLength(20);
    for (const q of qs) expect(q.mode).toBe('mcq');
  });
  test('only typed with only country-to-flag leaves no usable type: empty quiz', () => {
    expect(buildQuiz(cfg({ typeIds: ['country-to-flag'], answerModes: ['typed'] }))).toEqual([]);
  });
  test('mixed modes produce all three modes over 60 questions', () => {
    const qs = buildQuiz(cfg({ answerModes: ['mcq', 'typed', 'boolean'], count: 60 }));
    expect(new Set(qs.map((q) => q.mode))).toEqual(new Set(['mcq', 'typed', 'boolean']));
  });
  test('typed and boolean questions have no options; mcq honours optionCount', () => {
    for (const q of buildQuiz(
      cfg({ answerModes: ['mcq', 'typed', 'boolean'], count: 60, optionCount: 3 }),
    )) {
      expect(q.optionIds).toHaveLength(q.mode === 'mcq' ? 3 : 0);
    }
  });
  test('continent filter restricts subjects and options', () => {
    const qs = buildQuiz(cfg({ filter: { ...defaultFilter, continents: ['europe'] }, count: 30 }));
    for (const q of qs) {
      expect(getCountry(q.subjectId).continent).toBe('europe');
      for (const id of q.optionIds) expect(getCountry(id).continent).toBe('europe');
    }
  });
  test('count "all" returns the eligible pool size, 500 clamps', () => {
    const all = buildQuiz(cfg({ count: 'all', typeIds: ['flag-to-country'] }));
    expect(all).toHaveLength(195); // 197 minus the look-alike pair Monaco/Indonesia
    expect(buildQuiz(cfg({ count: 500, typeIds: ['flag-to-country'] }))).toHaveLength(195);
  });
  test('a one-country pool gives no quiz (a question needs at least two options)', () => {
    expect(buildQuiz(cfg({ count: 10 }), [getCountry('ITA')])).toEqual([]);
  });
  test('an empty pool gives an empty quiz', () => {
    expect(buildQuiz(cfg(), [])).toEqual([]);
    expect(
      buildQuiz(cfg({ filter: { ...defaultFilter, difficultyMin: 5, difficultyMax: 1 } })),
    ).toEqual([]);
  });
  test('dependencies appear only when included', () => {
    const base = cfg({
      typeIds: ['capital-of'],
      count: 'all',
      filter: { ...defaultFilter, continents: ['north-america'] },
    });
    expect(buildQuiz(base).some((q) => q.subjectId === 'GRL')).toBe(false);
    const withDeps = buildQuiz({ ...base, filter: { ...base.filter, includeDependencies: true } });
    expect(withDeps.some((q) => q.subjectId === 'GRL')).toBe(true);
  });
  test('same config gives deep-equal questions', () => {
    const c = cfg({ answerModes: ['mcq', 'typed', 'boolean'], count: 30 });
    expect(buildQuiz(c)).toEqual(buildQuiz(c));
  });
});

describe('flag questions are never ambiguous, even with dependencies', () => {
  test('over 60 seeds: unique option flagKeys, boolean candidates differ in look, subjects are flag-unique', () => {
    const all = getAllCountries();
    for (let s = 0; s < 60; s++) {
      const qs = buildQuiz(
        cfg({
          seed: `flags${s}`,
          typeIds: ['flag-to-country', 'country-to-flag'] as QuestionTypeId[],
          answerModes: ['mcq', 'boolean'],
          count: 30,
          filter: { ...defaultFilter, includeDependencies: true },
        }),
        all,
      );
      for (const q of qs) {
        const subject = getCountry(q.subjectId);
        expect(isFlagUnique(subject), q.id).toBe(true);
        if (q.mode === 'mcq') {
          const keys = q.optionIds.map((id) => getCountry(id).flagKey);
          expect(new Set(keys).size, q.id).toBe(keys.length);
        } else if (q.candidateId !== q.subjectId) {
          expect(getCountry(q.candidateId!).flagKey, q.id).not.toBe(subject.flagKey);
        }
      }
    }
  });
});

describe('a type needs at least two eligible countries to produce meaningful questions', () => {
  test('LIE and MCO with capital-of: MCO has a same-name capital, so no quiz is possible', () => {
    const two = [getCountry('LIE'), getCountry('MCO')];
    expect(buildQuiz(cfg({ typeIds: ['capital-of'], answerModes: ['mcq'] }), two)).toEqual([]);
    expect(buildQuiz(cfg({ typeIds: ['capital-of'], answerModes: ['boolean'] }), two)).toEqual([]);
    expect(countUsableSubjects(cfg({ typeIds: ['capital-of'] }), two)).toBe(0);
  });
  test('with a third eligible country the quiz works and every question has at least 2 options', () => {
    const three = [getCountry('LIE'), getCountry('AND'), getCountry('MCO')];
    const qs = buildQuiz(cfg({ typeIds: ['capital-of'], count: 'all' }), three);
    expect(qs).toHaveLength(2);
    for (const q of qs) expect(q.optionIds).toHaveLength(2);
    expect(countUsableSubjects(cfg({ typeIds: ['capital-of'] }), three)).toBe(2);
  });
  test('countUsableSubjects matches the number of questions for count "all"', () => {
    const c = cfg({ count: 'all' });
    expect(countUsableSubjects(c)).toBe(buildQuiz(c).length);
  });
});
