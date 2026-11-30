import { describe, expect, test } from 'vitest';
import {
  exportHistory,
  MAX_IMPORT_BYTES,
  migrateRecord,
  parseImport,
} from '../../src/core/stats/codec';
import type { SessionRecord } from '../../src/core/stats/record';

const good = (id = 's1'): SessionRecord => ({
  schemaVersion: 1,
  id,
  startedAt: 1000,
  finishedAt: 2000,
  seed: 'abc',
  datasetVersion: 'v1',
  suddenDeath: false,
  answers: [
    {
      typeId: 'capital-of',
      mode: 'mcq',
      subjectId: 'ITA',
      correct: true,
      ms: 1500,
      timedOut: false,
    },
    {
      typeId: 'locate-on-map',
      mode: 'map',
      subjectId: 'FRA',
      correct: false,
      ms: 0,
      timedOut: true,
    },
  ],
});
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

describe('migrateRecord', () => {
  test('accepts a valid v1 record unchanged', () => {
    expect(migrateRecord(good())).toEqual(good());
  });
  test.each([null, undefined, 5, 'x', [], true])('rejects %j', (raw) => {
    expect(migrateRecord(raw)).toBeNull();
  });
  test('rejects missing or mistyped fields', () => {
    const noId = clone(good()) as Partial<SessionRecord>;
    delete noId.id;
    expect(migrateRecord(noId)).toBeNull();
    expect(migrateRecord({ ...good(), finishedAt: 'x' })).toBeNull();
    expect(migrateRecord({ ...good(), suddenDeath: 'no' })).toBeNull();
    expect(migrateRecord({ ...good(), answers: [] })).toBeNull();
    expect(migrateRecord({ ...good(), answers: 'x' })).toBeNull();
  });
  test('rejects bad answers: negative or NaN time, unknown type or mode', () => {
    const base = good().answers[0];
    for (const bad of [
      { ...base, ms: -1 },
      { ...base, ms: NaN },
      { ...base, typeId: 'foo' },
      { ...base, typeId: 'constructor' },
      { ...base, mode: 'foo' },
      { ...base, subjectId: '' },
      { ...base, correct: 1 },
    ]) {
      expect(migrateRecord({ ...good(), answers: [bad] })).toBeNull();
    }
  });
  test('rejects timestamps outside the valid Date range or out of order', () => {
    for (const bad of [
      { finishedAt: 1e20 },
      { startedAt: 8.64e15 + 1 },
      { startedAt: 3000, finishedAt: 2000 },
      { finishedAt: 2000.5 },
    ]) {
      expect(migrateRecord({ ...good(), ...bad })).toBeNull();
    }
  });
  test('rejects ids that could collide with object prototype keys', () => {
    for (const subjectId of ['__proto__', 'constructor', 'toString', 'ita', 'A'.repeat(20)]) {
      const base = good().answers[0];
      expect(migrateRecord({ ...good(), answers: [{ ...base, subjectId }] })).toBeNull();
    }
  });
  test('unknown or newer schema versions are skipped', () => {
    expect(migrateRecord({ ...good(), schemaVersion: 2 })).toBeNull();
    expect(migrateRecord({ ...good(), schemaVersion: undefined })).toBeNull();
  });
  test('caps answers per record', () => {
    const many = Array.from({ length: 1001 }, () => good().answers[0]);
    expect(migrateRecord({ ...good(), answers: many })).toBeNull();
  });
});

describe('export/import', () => {
  test('round trips', () => {
    const sessions = [good('a'), good('b')];
    const result = parseImport(exportHistory(sessions, 123));
    expect(result).toEqual({ ok: true, sessions, skipped: 0 });
  });
  test('the file declares app, kind, version and export time', () => {
    const file = JSON.parse(exportHistory([good()], 123));
    expect(file).toMatchObject({
      app: 'geogra',
      kind: 'history',
      schemaVersion: 1,
      exportedAt: 123,
    });
  });
  test('invalid records are skipped and counted, valid ones survive', () => {
    const file = JSON.stringify({
      app: 'geogra',
      kind: 'history',
      schemaVersion: 1,
      exportedAt: 1,
      sessions: [
        good('ok'),
        { ...good('bad'), answers: [] },
        { ...good('v2'), schemaVersion: 2 },
        7,
      ],
    });
    const result = parseImport(file);
    expect(result.ok && result.sessions.map((s) => s.id)).toEqual(['ok']);
    expect(result.ok && result.skipped).toBe(3);
  });
  test('duplicate ids inside one file keep the first', () => {
    const result = parseImport(exportHistory([good('a'), good('a')], 1));
    expect(result.ok && result.sessions).toHaveLength(1);
    expect(result.ok && result.skipped).toBe(1);
  });
  test('errors: not json, wrong file, too large', () => {
    expect(parseImport('{nope')).toEqual({ ok: false, reason: 'not-json' });
    expect(parseImport('[]')).toEqual({ ok: false, reason: 'wrong-file' });
    expect(parseImport(JSON.stringify({ app: 'other', kind: 'history', sessions: [] }))).toEqual({
      ok: false,
      reason: 'wrong-file',
    });
    expect(parseImport(JSON.stringify({ app: 'geogra', kind: 'presets', sessions: [] }))).toEqual({
      ok: false,
      reason: 'wrong-file',
    });
    expect(parseImport(JSON.stringify({ app: 'geogra', kind: 'history' }))).toEqual({
      ok: false,
      reason: 'wrong-file',
    });
    expect(parseImport(' '.repeat(MAX_IMPORT_BYTES + 1))).toEqual({
      ok: false,
      reason: 'too-large',
    });
  });
});
