// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { buildQuiz, type QuizConfig } from '../../src/core/quiz/engine';
import { createSession } from '../../src/core/quiz/session';
import { defaultSettings } from '../../src/core/quiz/settings';
import { clearHistory, listSessions, resetHistoryForTests } from '../../src/storage/history';
import {
  answer,
  app,
  expire,
  historyState,
  reset,
  timeoutCurrent,
} from '../../src/ui/state.svelte';

let seedCounter = 0;
const config = (over: Partial<QuizConfig> = {}): QuizConfig => ({
  ...defaultSettings,
  seed: `rec${++seedCounter}`,
  typeIds: ['capital-of'],
  count: 3,
  ...over,
});
const start = (over: Partial<QuizConfig> = {}) => {
  const c = config(over);
  app.session = createSession(c, buildQuiz(c), Date.now());
  return app.session.questions;
};
const stored = async () => (await listSessions()).sessions;

beforeEach(async () => {
  await clearHistory();
  resetHistoryForTests();
  app.session = null;
  historyState.revision = 0;
});

describe('recording finished sessions', () => {
  test('a finished quiz is written once with all its answers', async () => {
    const qs = start();
    for (const q of qs) answer(q.correctId, 500, q.id);
    await vi.waitFor(async () => expect(await stored()).toHaveLength(1));
    const [r] = await stored();
    expect(r.answers).toHaveLength(3);
    expect(r.answers.every((a) => a.correct)).toBe(true);
    expect(r.id).toBe(app.session!.id);
    expect(historyState.revision).toBe(1);
  });

  test('answers after the end are ignored and write nothing more', async () => {
    const qs = start({ count: 2 });
    for (const q of qs) answer(q.correctId, 500, q.id);
    await vi.waitFor(() => expect(historyState.revision).toBe(1));
    answer(qs[0].correctId, 500, qs[0].id);
    timeoutCurrent(qs[0].id);
    await new Promise((r) => setTimeout(r, 30));
    expect(await stored()).toHaveLength(1);
    expect(historyState.revision).toBe(1);
  });

  test('an expired total timer records the timed-out answers', async () => {
    const qs = start();
    answer(qs[0].correctId, 500, qs[0].id);
    expire();
    await vi.waitFor(async () => expect(await stored()).toHaveLength(1));
    const [r] = await stored();
    expect(r.answers.map((a) => a.timedOut)).toEqual([false, true, true]);
  });

  test('sudden death ends the quiz and is recorded', async () => {
    const qs = start({ suddenDeath: true });
    const wrong = qs[0].optionIds.find((id) => id !== qs[0].correctId)!;
    answer(wrong, 400, qs[0].id);
    await vi.waitFor(async () => expect(await stored()).toHaveLength(1));
    const [r] = await stored();
    expect(r.suddenDeath).toBe(true);
    expect(r.answers).toHaveLength(1);
  });

  test('an abandoned quiz writes nothing', async () => {
    const qs = start();
    answer(qs[0].correctId, 500, qs[0].id);
    reset();
    await new Promise((r) => setTimeout(r, 30));
    expect(await stored()).toEqual([]);
    expect(historyState.revision).toBe(0);
  });
});

describe('storage failure', () => {
  test('does not break the quiz when IndexedDB is missing', async () => {
    const saved = globalThis.indexedDB;
    // @ts-expect-error simulate a browser without IndexedDB
    delete globalThis.indexedDB;
    try {
      resetHistoryForTests();
      const qs = start({ count: 1 });
      expect(() => answer(qs[0].correctId, 100, qs[0].id)).not.toThrow();
      await new Promise((r) => setTimeout(r, 30));
      expect(app.session!.answers).toHaveLength(1);
      expect(historyState.revision).toBe(0);
    } finally {
      globalThis.indexedDB = saved;
      resetHistoryForTests();
    }
  });
});
