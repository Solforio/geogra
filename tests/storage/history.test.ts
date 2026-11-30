import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { beforeEach, describe, expect, test } from 'vitest';
import type { SessionRecord } from '../../src/core/stats/record';
import {
  clearHistory,
  listSessions,
  resetHistoryForTests,
  saveMany,
  saveSession,
} from '../../src/storage/history';

const rec = (id: string, finishedAt: number): SessionRecord => ({
  schemaVersion: 1,
  id,
  startedAt: finishedAt - 10,
  finishedAt,
  seed: id,
  datasetVersion: 'v1',
  suddenDeath: false,
  answers: [
    {
      typeId: 'capital-of',
      mode: 'mcq',
      subjectId: 'ITA',
      correct: true,
      ms: 900,
      timedOut: false,
    },
  ],
});

beforeEach(async () => {
  await clearHistory();
  resetHistoryForTests();
});

describe('history store', () => {
  test('save then list round-trips, sorted by finish time', async () => {
    expect(await saveSession(rec('b', 200))).toBe(true);
    expect(await saveSession(rec('a', 100))).toBe(true);
    const { ok, sessions } = await listSessions();
    expect(ok).toBe(true);
    expect(sessions.map((s) => s.id)).toEqual(['a', 'b']);
    expect(sessions[0]).toEqual(rec('a', 100));
  });
  test('saving the same id twice keeps one row', async () => {
    await saveSession(rec('a', 100));
    await saveSession(rec('a', 100));
    expect((await listSessions()).sessions).toHaveLength(1);
  });
  test('saveMany counts only ids that were not present', async () => {
    await saveSession(rec('a', 100));
    const r = await saveMany([rec('a', 100), rec('b', 200), rec('c', 300)]);
    expect(r).toEqual({ added: 2, ok: true });
    expect((await listSessions()).sessions).toHaveLength(3);
  });
  test('clear empties the history', async () => {
    await saveSession(rec('a', 100));
    expect(await clearHistory()).toBe(true);
    expect((await listSessions()).sessions).toEqual([]);
  });
  test('closing and reopening the connection keeps the rows', async () => {
    await saveSession(rec('a', 100));
    resetHistoryForTests();
    expect((await listSessions()).sessions.map((s) => s.id)).toEqual(['a']);
  });
  test('a corrupt row is skipped when listing', async () => {
    await saveSession(rec('a', 100));
    const db = await openDB('geogra', 1);
    await db.put('sessions', { id: 'bad', schemaVersion: 1, answers: 'oops' });
    await db.put('sessions', { ...rec('future', 50), schemaVersion: 2 });
    db.close();
    expect((await listSessions()).sessions.map((s) => s.id)).toEqual(['a']);
  });
  test('concurrent first calls share one connection', async () => {
    resetHistoryForTests();
    const results = await Promise.all([
      saveSession(rec('a', 100)),
      saveSession(rec('b', 200)),
      listSessions(),
    ]);
    expect(results[0]).toBe(true);
    expect((await listSessions()).sessions).toHaveLength(2);
  });
});
