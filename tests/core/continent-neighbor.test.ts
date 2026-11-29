import { describe, expect, test } from 'vitest';
import { validateAnswer } from '../../src/core/answers/modes';
import { generateQuestion } from '../../src/core/questions/generate';
import { poolNeighbors } from '../../src/core/questions/neighbors';
import { questionTypes } from '../../src/core/questions/registry';
import type { Question } from '../../src/core/questions/types';
import { buildQuiz } from '../../src/core/quiz/engine';
import { defaultSettings, normalizeSettings } from '../../src/core/quiz/settings';
import { createRng } from '../../src/core/rng';
import { getAllCountries, getCountries, getCountry } from '../../src/data';

const pool = getCountries();
const CONTINENTS = ['africa', 'asia', 'europe', 'north-america', 'oceania', 'south-america'];
const opts = { typoTolerance: 1 as const };
const gen = (
  typeId: 'continent-of' | 'neighbor-of',
  id: string,
  n: number,
  seed: string,
  mode?: 'mcq' | 'typed' | 'boolean',
) => generateQuestion(questionTypes[typeId], getCountry(id), pool, n, createRng(seed), mode);

describe('continent-of', () => {
  test('mcq options are unique valid continents including the right one', () => {
    for (const n of [2, 4, 6]) {
      for (let s = 0; s < 40; s++) {
        const q = gen('continent-of', 'FRA', n, `c${n}${s}`);
        expect(q.optionIds).toHaveLength(n);
        expect(new Set(q.optionIds).size).toBe(n);
        expect(q.optionIds).toContain('europe');
        expect(q.correctId).toBe('europe');
        for (const id of q.optionIds) expect(CONTINENTS).toContain(id);
      }
    }
  });
  test('with six options all six continents appear', () => {
    expect([...gen('continent-of', 'BRA', 6, 'all6').optionIds].sort()).toEqual(CONTINENTS);
  });
  test('options asked for beyond six are clamped to six', () => {
    expect(gen('continent-of', 'JPN', 9, 'clamp').optionIds).toHaveLength(6);
  });
  test('boolean: expected is whether the candidate continent is the right one; both occur', () => {
    const seen = new Set<boolean>();
    for (let s = 0; s < 200; s++) {
      const q = gen('continent-of', 'EGY', 4, `b${s}`, 'boolean');
      expect(CONTINENTS).toContain(q.candidateId);
      expect(q.expected).toBe(q.candidateId === getCountry('EGY').continent);
      seen.add(q.expected!);
    }
    expect(seen).toEqual(new Set([true, false]));
  });
  test('typed accepts the continent name in both languages, ignoring case', () => {
    const q: Question = {
      id: '0:continent-of:ITA',
      typeId: 'continent-of',
      subjectId: 'ITA',
      promptKind: 'country',
      optionKind: 'continent',
      mode: 'typed',
      optionIds: [],
      correctId: 'europe',
    };
    for (const ok of ['Europa', 'Europe', 'europa', '  EUROPA '])
      expect(validateAnswer(q, ok, opts)).toBe(true);
    expect(validateAnswer(q, 'Asia', opts)).toBe(false);
    expect(validateAnswer(q, '', opts)).toBe(false);
    const us = { ...q, subjectId: 'USA', correctId: 'north-america' };
    for (const ok of ['Nord America', 'north america', 'America del Nord']) {
      expect(validateAnswer(us, ok, opts)).toBe(true);
    }
  });
});

describe('neighbor-of', () => {
  test('mcq: the right option is a neighbor, no other option is, the subject is never offered', () => {
    for (const id of ['FRA', 'DEU', 'CHE']) {
      const subject = getCountry(id);
      for (let s = 0; s < 200; s++) {
        const q = gen('neighbor-of', id, 4, `n${id}${s}`);
        expect(q.subjectId).toBe(id);
        expect(subject.borders).toContain(q.correctId);
        expect(q.optionIds).toContain(q.correctId);
        expect(q.optionIds).not.toContain(id);
        expect(new Set(q.optionIds).size).toBe(q.optionIds.length);
        expect(q.optionIds).toHaveLength(4);
        for (const o of q.optionIds.filter((x) => x !== q.correctId)) {
          expect(subject.borders, `${id} ${o}`).not.toContain(o);
        }
      }
    }
  });
  test('island countries are not usable and never appear as subjects', () => {
    for (const id of ['AUS', 'ISL', 'JPN']) {
      expect(questionTypes['neighbor-of'].usable!(getCountry(id), pool), id).toBe(false);
    }
    const qs = buildQuiz({
      ...defaultSettings,
      seed: 'islands',
      typeIds: ['neighbor-of'],
      answerModes: ['mcq'],
      count: 'all',
    });
    expect(qs.length).toBeGreaterThan(100);
    for (const q of qs) expect(getCountry(q.subjectId).borders.length).toBeGreaterThan(0);
  });
  test('a subject with no neighbor in the pool is not usable', () => {
    const tiny = [getCountry('ITA'), getCountry('JPN'), getCountry('BRA')];
    expect(questionTypes['neighbor-of'].usable!(getCountry('ITA'), tiny)).toBe(false);
  });
  test('boolean: expected is whether the candidate borders the subject; both occur', () => {
    const seen = new Set<boolean>();
    for (let s = 0; s < 200; s++) {
      const q = gen('neighbor-of', 'FRA', 4, `nb${s}`, 'boolean');
      expect(q.expected).toBe(getCountry('FRA').borders.includes(q.candidateId!));
      seen.add(q.expected!);
    }
    expect(seen).toEqual(new Set([true, false]));
  });
  test('typed accepts any neighbor of the country and nothing else', () => {
    const q: Question = {
      id: '0:neighbor-of:ITA',
      typeId: 'neighbor-of',
      subjectId: 'ITA',
      promptKind: 'country',
      optionKind: 'country',
      mode: 'typed',
      optionIds: [],
      correctId: 'FRA',
    };
    for (const ok of ['Francia', 'Svizzera', 'San Marino', 'austria'])
      expect(validateAnswer(q, ok, opts)).toBe(true);
    expect(validateAnswer(q, 'Spagna', opts)).toBe(false);
    expect(validateAnswer(q, 'Italia', opts)).toBe(false);
  });
  test('dependencies only count when they are in the pool', () => {
    const all = getAllCountries();
    expect(poolNeighbors(getCountry('BRA'), all).map((c) => c.id)).toContain('GUF');
    expect(poolNeighbors(getCountry('BRA'), pool).map((c) => c.id)).not.toContain('GUF');
    expect(
      poolNeighbors(getCountry('GUF'), all)
        .map((c) => c.id)
        .sort(),
    ).toEqual(['BRA', 'SUR']);
  });
  test('every neighbor-of question built by the engine has its answer among the subject borders', () => {
    for (const q of buildQuiz({
      ...defaultSettings,
      seed: 'eng',
      typeIds: ['neighbor-of'],
      answerModes: ['mcq'],
      count: 40,
    })) {
      expect(getCountry(q.subjectId).borders).toContain(q.correctId);
    }
  });
});

describe('settings', () => {
  test('normalizeSettings keeps the new type ids', () => {
    const s = normalizeSettings({ typeIds: ['continent-of', 'neighbor-of', 'bogus'] });
    expect(s.typeIds).toEqual(['continent-of', 'neighbor-of']);
  });
});
