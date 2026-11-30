import { describe, expect, test } from 'vitest';
import type { SessionRecord } from '../../src/core/stats/record';
import {
  clearHistory,
  listSessions,
  resetHistoryForTests,
  saveMany,
  saveSession,
} from '../../src/storage/history';

const r: SessionRecord = {
  schemaVersion: 1,
  id: 'a',
  startedAt: 1,
  finishedAt: 2,
  seed: 'a',
  datasetVersion: 'v',
  suddenDeath: false,
  answers: [
    { typeId: 'capital-of', mode: 'mcq', subjectId: 'ITA', correct: true, ms: 1, timedOut: false },
  ],
};

describe('storage unavailable (no indexedDB)', () => {
  test('every function resolves with its failure value and never throws', async () => {
    resetHistoryForTests();
    expect(typeof indexedDB).toBe('undefined');
    expect(await listSessions()).toEqual({ ok: false, sessions: [] });
    expect(await saveSession(r)).toBe(false);
    expect(await saveMany([r])).toEqual({ added: 0, ok: false });
    expect(await clearHistory()).toBe(false);
  });
});
