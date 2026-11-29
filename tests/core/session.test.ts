import { describe, expect, test } from 'vitest';
import { buildQuiz, type QuizConfig } from '../../src/core/quiz/engine';
import {
  createSession,
  currentQuestion,
  expireTotal,
  isFinished,
  remainingMs,
  delayClock,
  score,
  startQuestion,
  submitAnswer,
  submitTimeout,
} from '../../src/core/quiz/session';
import { defaultSettings } from '../../src/core/quiz/settings';
import { datasetVersion, getCountry } from '../../src/data';

const cfg = (over: Partial<QuizConfig> = {}): QuizConfig => ({
  ...defaultSettings,
  seed: 'sess',
  typeIds: ['capital-of'],
  count: 3,
  ...over,
});
const make = (over: Partial<QuizConfig> = {}, now = 1000) => {
  const config = cfg(over);
  const questions = buildQuiz(config);
  return { questions, session: createSession(config, questions, now) };
};
const wrongOptionOf = (q: { optionIds: string[]; correctId: string }) =>
  q.optionIds.find((id) => id !== q.correctId)!;

describe('basics', () => {
  test('starts at the first question with dataset version and timestamps', () => {
    const { session, questions } = make();
    expect(session.datasetVersion).toBe(datasetVersion);
    expect(session.startedAt).toBe(1000);
    expect(session.questionStartedAt).toBe(1000);
    expect(currentQuestion(session)).toBe(questions[0]);
    expect(isFinished(session)).toBe(false);
    expect(score(session)).toEqual({ correct: 0, total: 3 });
  });
  test('mcq: correct and incorrect answers are recorded, immutably', () => {
    const { session: s0, questions } = make();
    const s1 = submitAnswer(s0, questions[0].correctId, 1200, questions[0].id);
    expect(s0.answers).toHaveLength(0);
    expect(s1.answers[0]).toEqual({
      questionId: questions[0].id,
      given: questions[0].correctId,
      correct: true,
      ms: 1200,
      timedOut: false,
    });
    const s2 = submitAnswer(s1, wrongOptionOf(questions[1]), 800, questions[1].id);
    expect(s2.answers[1].correct).toBe(false);
    expect(score(s2)).toEqual({ correct: 1, total: 3 });
  });
  test('typed: the capital name is validated with the configured tolerance', () => {
    const { session, questions } = make({ answerModes: ['typed'] });
    const q = questions[0];
    const capital = getCountry(q.correctId).capitals[0].names.en;
    expect(submitAnswer(session, capital, 10, q.id).answers[0].correct).toBe(true);
    expect(submitAnswer(session, 'zzzzzz', 10, q.id).answers[0].correct).toBe(false);
  });
  test('boolean: the answer true/false is compared with expected', () => {
    const { session, questions } = make({ answerModes: ['boolean'] });
    const q = questions[0];
    expect(submitAnswer(session, String(q.expected), 10, q.id).answers[0].correct).toBe(true);
    expect(submitAnswer(session, String(!q.expected), 10, q.id).answers[0].correct).toBe(false);
  });
  test('startQuestion sets the per-question start time and keeps everything else', () => {
    const { session } = make();
    const s = startQuestion(session, 5000);
    expect(s.questionStartedAt).toBe(5000);
    expect(s.startedAt).toBe(1000);
    expect(session.questionStartedAt).toBe(1000);
  });
});

describe('race safety', () => {
  test('an answer for a stale question id is ignored', () => {
    const { session, questions } = make();
    expect(submitAnswer(session, questions[0].correctId, 10, questions[2].id)).toBe(session);
  });
  test('a late answer for a question already closed by a timeout is ignored', () => {
    const { session, questions } = make({ timer: { mode: 'perQuestion', seconds: 20 } });
    const afterTimeout = submitTimeout(session, questions[0].id);
    const late = submitAnswer(afterTimeout, questions[0].correctId, 20500, questions[0].id);
    expect(late).toBe(afterTimeout);
    expect(late.answers).toHaveLength(1);
  });
  test('submitTimeout records a timed-out wrong answer with the limit as ms', () => {
    const { session, questions } = make({ timer: { mode: 'perQuestion', seconds: 20 } });
    const s = submitTimeout(session, questions[0].id);
    expect(s.answers[0]).toEqual({
      questionId: questions[0].id,
      given: null,
      correct: false,
      ms: 20000,
      timedOut: true,
    });
  });
  test('a timeout with a stale id is ignored', () => {
    const { session, questions } = make();
    expect(submitTimeout(session, questions[1].id)).toBe(session);
  });
  test('expireTotal mid-quiz records the remaining questions as timed out and finishes', () => {
    const { session, questions } = make({ timer: { mode: 'total', seconds: 60 } });
    const s1 = submitAnswer(session, questions[0].correctId, 100, questions[0].id);
    const done = expireTotal(s1);
    expect(done.answers).toHaveLength(3);
    expect(done.answers.slice(1).every((a) => a.timedOut && !a.correct && a.given === null)).toBe(
      true,
    );
    expect(isFinished(done)).toBe(true);
    expect(score(done)).toEqual({ correct: 1, total: 3 });
  });
  test('answers and timeouts after the quiz finished are ignored', () => {
    const { session, questions } = make();
    const done = expireTotal(session);
    expect(submitAnswer(done, questions[0].correctId, 1, questions[0].id)).toBe(done);
    expect(submitTimeout(done, questions[0].id)).toBe(done);
    expect(expireTotal(done)).toBe(done);
  });
});

describe('sudden death', () => {
  test('a wrong answer ends the quiz; the score total is the streak length', () => {
    const { session, questions } = make({ suddenDeath: true, count: 5 });
    const s1 = submitAnswer(session, questions[0].correctId, 10, questions[0].id);
    expect(isFinished(s1)).toBe(false);
    const s2 = submitAnswer(s1, wrongOptionOf(questions[1]), 10, questions[1].id);
    expect(isFinished(s2)).toBe(true);
    expect(currentQuestion(s2)).toBeNull();
    expect(score(s2)).toEqual({ correct: 1, total: 2 });
  });
  test('a timeout also ends a sudden-death quiz', () => {
    const { session, questions } = make({
      suddenDeath: true,
      timer: { mode: 'perQuestion', seconds: 10 },
    });
    expect(isFinished(submitTimeout(session, questions[0].id))).toBe(true);
  });
  test('all correct answers run through to the cap', () => {
    const { session: first, questions } = make({ suddenDeath: true, count: 3 });
    let session = first;
    for (const q of questions) session = submitAnswer(session, q.correctId, 1, q.id);
    expect(isFinished(session)).toBe(true);
    expect(score(session)).toEqual({ correct: 3, total: 3 });
  });
});

describe('remainingMs', () => {
  test('null when the timer is off', () => {
    expect(remainingMs(make().session, 5000)).toBeNull();
  });
  test('total timer counts from startedAt and never goes below 0', () => {
    const { session } = make({ timer: { mode: 'total', seconds: 60 } }, 1000);
    expect(remainingMs(session, 1000 + 15000)).toBe(45000);
    expect(remainingMs(session, 1000 + 61000)).toBe(0);
  });
  test('per-question timer counts from questionStartedAt and resets on startQuestion', () => {
    const { session } = make({ timer: { mode: 'perQuestion', seconds: 20 } }, 1000);
    expect(remainingMs(session, 1000 + 5000)).toBe(15000);
    const next = startQuestion(session, 30000);
    expect(remainingMs(next, 30000 + 1000)).toBe(19000);
  });
});

describe('delayClock', () => {
  test('moves both timestamps later by the waited time and keeps answers and config', () => {
    const { session, questions } = make({ timer: { mode: 'total', seconds: 60 } }, 1000);
    const answered = submitAnswer(session, questions[0].correctId, 10, questions[0].id);
    const delayed = delayClock(answered, 40_000);
    expect(delayed.startedAt).toBe(41_000);
    expect(delayed.questionStartedAt).toBe(41_000);
    expect(delayed.answers).toBe(answered.answers);
    expect(delayed.config).toBe(answered.config);
    expect(remainingMs(delayed, 41_000)).toBe(60_000);
  });
  test('a zero delay changes nothing', () => {
    const { session } = make();
    expect(delayClock(session, 0)).toEqual(session);
  });
});
