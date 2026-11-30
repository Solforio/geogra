import { describe, expect, test } from 'vitest';
import { buildQuiz, type QuizConfig } from '../../src/core/quiz/engine';
import {
  createSession,
  delayClock,
  expireTotal,
  submitAnswer,
  submitTimeout,
} from '../../src/core/quiz/session';
import { defaultSettings } from '../../src/core/quiz/settings';
import { toRecord } from '../../src/core/stats/record';

const config: QuizConfig = { ...defaultSettings, seed: 'rec', typeIds: ['capital-of'], count: 3 };
const make = () => {
  const questions = buildQuiz(config);
  return { questions, session: createSession(config, questions, 5000) };
};

describe('session id', () => {
  test('is set once from start time and seed', () => {
    const { session } = make();
    expect(session.id).toBe(`${(5000).toString(36)}-rec`);
  });
  test('delayClock leaves the id unchanged', () => {
    const { session } = make();
    expect(delayClock(session, 900).id).toBe(session.id);
  });
});

describe('toRecord', () => {
  test('is null when nothing was answered', () => {
    expect(toRecord(make().session, 9000)).toBeNull();
  });
  test('copies id and maps answers from their questions', () => {
    const { session: s0, questions } = make();
    let s = submitAnswer(s0, questions[0].correctId, 1200, questions[0].id);
    s = submitTimeout(s, questions[1].id);
    const r = toRecord(s, 9000)!;
    expect(r.schemaVersion).toBe(1);
    expect(r.id).toBe(s.id);
    expect(r.finishedAt).toBe(9000);
    expect(r.startedAt).toBe(5000);
    expect(r.seed).toBe('rec');
    expect(r.suddenDeath).toBe(false);
    expect(r.answers).toEqual([
      {
        typeId: 'capital-of',
        mode: questions[0].mode,
        subjectId: questions[0].subjectId,
        correct: true,
        ms: 1200,
        timedOut: false,
      },
      {
        typeId: 'capital-of',
        mode: questions[1].mode,
        subjectId: questions[1].subjectId,
        correct: false,
        ms: 0,
        timedOut: true,
      },
    ]);
  });
  test('questions the player never saw (total timer expired) are not recorded', () => {
    const { session, questions } = make();
    const answered = submitAnswer(session, questions[0].correctId, 800, questions[0].id);
    const r = toRecord(expireTotal(answered), 9000)!;
    expect(r.answers).toHaveLength(1);
    expect(r.answers[0].correct).toBe(true);
  });
  test('nothing is recorded when the timer expired before any answer', () => {
    expect(toRecord(expireTotal(make().session), 9000)).toBeNull();
  });
});
