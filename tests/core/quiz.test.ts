import { describe, expect, test } from 'vitest';
import { buildQuiz, type QuizConfig } from '../../src/core/quiz/engine';
import type { QuestionTypeId } from '../../src/core/questions/types';
import { defaultSettings } from '../../src/core/quiz/settings';

const ALL: QuestionTypeId[] = [
  'capital-of',
  'country-of-capital',
  'flag-to-country',
  'country-to-flag',
];
const config = (over: Partial<QuizConfig> = {}): QuizConfig => ({
  ...defaultSettings,
  seed: 'geogra',
  typeIds: ALL,
  count: 10,
  optionCount: 4,
  ...over,
});

describe('buildQuiz', () => {
  test('same config gives deep-equal questions', () => {
    expect(buildQuiz(config())).toEqual(buildQuiz(config()));
  });
  test('golden: first question for seed "geogra" (determinism pin)', () => {
    const q = buildQuiz(config())[0];
    expect({ id: q.id, subject: q.subjectId }).toEqual({
      id: '0:flag-to-country:DJI',
      subject: 'DJI',
    });
  });
  test('different seeds give different quizzes', () => {
    expect(buildQuiz(config({ seed: 'a' }))).not.toEqual(buildQuiz(config({ seed: 'b' })));
  });
  test('no duplicate subjects and sequential ids', () => {
    const qs = buildQuiz(config());
    expect(new Set(qs.map((q) => q.subjectId)).size).toBe(10);
    qs.forEach((q, i) => expect(q.id).toBe(`${i}:${q.typeId}:${q.subjectId}`));
  });
  test('count larger than the pool clamps to the usable subjects without duplicates', () => {
    const qs = buildQuiz(config({ count: 500 }));
    // 197 default countries minus Monaco, which has no usable type (same-name capital and a look-alike flag).
    expect(qs).toHaveLength(196);
    expect(new Set(qs.map((q) => q.subjectId)).size).toBe(196);
  });
  test('count 0 or no types gives an empty quiz', () => {
    expect(buildQuiz(config({ count: 0 }))).toEqual([]);
    expect(buildQuiz(config({ typeIds: [] }))).toEqual([]);
  });
  test('only requested types appear', () => {
    const qs = buildQuiz(config({ typeIds: ['flag-to-country'], count: 20 }));
    expect(new Set(qs.map((q) => q.typeId))).toEqual(new Set(['flag-to-country']));
  });
  test('every question honours optionCount and contains its answer', () => {
    for (const q of buildQuiz(config({ optionCount: 3, count: 30 }))) {
      expect(q.optionIds).toHaveLength(3);
      expect(q.optionIds).toContain(q.correctId);
    }
  });
});
