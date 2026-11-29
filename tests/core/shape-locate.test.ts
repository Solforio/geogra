import { describe, expect, test } from 'vitest';
import { compatibleModes, validateAnswer } from '../../src/core/answers/modes';
import { generateQuestion } from '../../src/core/questions/generate';
import { SHAPE_MIN_AREA, questionTypes } from '../../src/core/questions/registry';
import type { Question, QuestionTypeId } from '../../src/core/questions/types';
import { buildQuiz } from '../../src/core/quiz/engine';
import { defaultFilter } from '../../src/core/quiz/filter';
import { defaultSettings, normalizeSettings } from '../../src/core/quiz/settings';
import { createRng } from '../../src/core/rng';
import { getAllCountries, getCountry } from '../../src/data';

const opts = { typoTolerance: 1 as const };
const shape = questionTypes['shape-to-country'];
const locate = questionTypes['locate-on-map'];

describe('shape-to-country eligibility', () => {
  test('the threshold is 2000 km²', () => {
    expect(SHAPE_MIN_AREA).toBe(2000);
  });
  test.each(['ITA', 'FRA', 'AUS', 'FJI'])('%s is eligible', (id) => {
    expect(shape.eligible(getCountry(id))).toBe(true);
  });
  test.each(['VAT', 'MCO', 'MLT', 'KIR', 'GIB'])(
    '%s is not eligible (too small or no polygon)',
    (id) => {
      expect(shape.eligible(getCountry(id))).toBe(false);
    },
  );
  test('shape prompts show a shape and answers are countries', () => {
    expect(shape.promptKind).toBe('shape');
    expect(shape.optionKind).toBe('country');
  });
});

describe('locate-on-map', () => {
  test('every entity is eligible, including Gibraltar and the Vatican', () => {
    for (const c of getAllCountries()) expect(locate.eligible(c), c.id).toBe(true);
  });
  test('it is answered on the map only', () => {
    expect(compatibleModes('locate-on-map')).toEqual(['map']);
  });
  test('no other type offers the map mode', () => {
    const others: QuestionTypeId[] = [
      'capital-of',
      'country-of-capital',
      'flag-to-country',
      'country-to-flag',
      'continent-of',
      'neighbor-of',
      'shape-to-country',
    ];
    for (const id of others) expect(compatibleModes(id), id).not.toContain('map');
    expect(compatibleModes('shape-to-country')).toEqual(['mcq', 'typed', 'boolean']);
  });
  test('a map question has no options and the subject is the answer', () => {
    const q = generateQuestion(
      locate,
      getCountry('ITA'),
      getAllCountries(),
      4,
      createRng('l'),
      'map',
    );
    expect(q.mode).toBe('map');
    expect(q.optionIds).toEqual([]);
    expect(q.correctId).toBe('ITA');
  });
  test('validateAnswer in map mode compares the picked id', () => {
    const q: Question = {
      id: '0:locate-on-map:ITA',
      typeId: 'locate-on-map',
      subjectId: 'ITA',
      promptKind: 'country',
      optionKind: 'country',
      mode: 'map',
      optionIds: [],
      correctId: 'ITA',
    };
    expect(validateAnswer(q, 'ITA', opts)).toBe(true);
    expect(validateAnswer(q, 'FRA', opts)).toBe(false);
    expect(validateAnswer(q, '', opts)).toBe(false);
  });
});

describe('engine with map types', () => {
  const cfg = (over = {}) => ({ ...defaultSettings, seed: 'm3', ...over });
  test('locate with only multiple choice leaves no usable type', () => {
    expect(buildQuiz(cfg({ typeIds: ['locate-on-map'], answerModes: ['mcq'] }))).toEqual([]);
  });
  test('locate with the map mode yields map questions', () => {
    const qs = buildQuiz(cfg({ typeIds: ['locate-on-map'], answerModes: ['map'], count: 20 }));
    expect(qs).toHaveLength(20);
    for (const q of qs) {
      expect(q.mode).toBe('map');
      expect(q.optionIds).toEqual([]);
    }
  });
  test('mixing a normal type with locate: locate is always map, the normal type never is', () => {
    const qs = buildQuiz(
      cfg({ typeIds: ['capital-of', 'locate-on-map'], answerModes: ['mcq', 'map'], count: 60 }),
    );
    expect(new Set(qs.map((q) => q.typeId))).toEqual(new Set(['capital-of', 'locate-on-map']));
    for (const q of qs) expect(q.mode).toBe(q.typeId === 'locate-on-map' ? 'map' : 'mcq');
  });
  test('shape questions: typed accepts the country name, boolean candidate differs when false', () => {
    const q: Question = {
      id: '0:shape-to-country:ITA',
      typeId: 'shape-to-country',
      subjectId: 'ITA',
      promptKind: 'shape',
      optionKind: 'country',
      mode: 'typed',
      optionIds: [],
      correctId: 'ITA',
    };
    expect(validateAnswer(q, 'Italia', opts)).toBe(true);
    expect(validateAnswer(q, 'Francia', opts)).toBe(false);
    for (let s = 0; s < 100; s++) {
      const b = generateQuestion(
        shape,
        getCountry('FRA'),
        getAllCountries(),
        4,
        createRng(`sb${s}`),
        'boolean',
      );
      expect(b.expected).toBe(b.candidateId === 'FRA');
    }
  });
  test('shape subjects always have a polygon, even with dependencies included', () => {
    for (let s = 0; s < 30; s++) {
      const qs = buildQuiz(
        cfg({
          seed: `shape${s}`,
          typeIds: ['shape-to-country'],
          answerModes: ['mcq', 'boolean', 'typed'],
          count: 30,
          filter: { ...defaultFilter, includeDependencies: true },
        }),
      );
      for (const q of qs) {
        expect(getCountry(q.subjectId).hasShape, q.id).toBe(true);
        expect(getCountry(q.subjectId).area, q.id).toBeGreaterThanOrEqual(SHAPE_MIN_AREA);
      }
    }
  });
  test('normalizeSettings keeps the new type ids and the map mode, drops unknown ones', () => {
    const s = normalizeSettings({
      typeIds: ['shape-to-country', 'locate-on-map', 'nope'],
      answerModes: ['map', 'nope'],
    });
    expect(s.typeIds).toEqual(['shape-to-country', 'locate-on-map']);
    expect(s.answerModes).toEqual(['map']);
  });
});
