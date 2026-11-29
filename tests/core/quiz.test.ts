import { describe, expect, test } from 'vitest';
import { buildQuiz, type QuizConfig } from '../../src/core/quiz/engine';
import {
  createSession,
  currentQuestion,
  isFinished,
  score,
  submitAnswer,
} from '../../src/core/quiz/session';
import type { QuestionTypeId } from '../../src/core/questions/types';
import { defaultSettings } from '../../src/core/quiz/settings';
import { datasetVersion, getCountries } from '../../src/data';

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
      id: '0:country-of-capital:FJI',
      subject: 'FJI',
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
  test('count larger than the pool clamps to the pool size without duplicates', () => {
    const qs = buildQuiz(config({ count: 500 }));
    expect(qs).toHaveLength(getCountries().length);
    expect(new Set(qs.map((q) => q.subjectId)).size).toBe(getCountries().length);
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

describe('session', () => {
  const questions = buildQuiz(config({ count: 3 }));
  const start = () => createSession(config({ count: 3 }), questions, 1000);

  test('starts unfinished at the first question with the dataset version', () => {
    const s = start();
    expect(s.datasetVersion).toBe(datasetVersion);
    expect(s.startedAt).toBe(1000);
    expect(currentQuestion(s)).toBe(questions[0]);
    expect(isFinished(s)).toBe(false);
    expect(score(s)).toEqual({ correct: 0, total: 3 });
  });
  test('submitAnswer records correctness and advances, immutably', () => {
    const s0 = start();
    const s1 = submitAnswer(s0, questions[0].correctId, 1200);
    expect(s0.answers).toHaveLength(0);
    expect(s1.answers[0]).toEqual({
      questionId: questions[0].id,
      chosenId: questions[0].correctId,
      correct: true,
      ms: 1200,
    });
    const wrong = questions[1].optionIds.find((id) => id !== questions[1].correctId)!;
    const s2 = submitAnswer(s1, wrong, 800);
    expect(s2.answers[1].correct).toBe(false);
    expect(currentQuestion(s2)).toBe(questions[2]);
    expect(score(s2)).toEqual({ correct: 1, total: 3 });
  });
  test('finishes after the last answer and rejects further answers', () => {
    let s = start();
    for (const q of questions) s = submitAnswer(s, q.correctId, 100);
    expect(isFinished(s)).toBe(true);
    expect(currentQuestion(s)).toBeNull();
    expect(score(s)).toEqual({ correct: 3, total: 3 });
    expect(() => submitAnswer(s, 'ITA', 1)).toThrow();
  });
});
