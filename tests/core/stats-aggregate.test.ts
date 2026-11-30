import { describe, expect, test } from 'vitest';
import {
  accuracy,
  avgMs,
  byContinent,
  byCountry,
  byType,
  mostMissed,
  overall,
  trend,
} from '../../src/core/stats/aggregate';
import type { AnswerSummary, SessionRecord } from '../../src/core/stats/record';

const a = (
  subjectId: string,
  correct: boolean,
  ms = 1000,
  typeId: AnswerSummary['typeId'] = 'capital-of',
  timedOut = false,
): AnswerSummary => ({ typeId, mode: 'mcq', subjectId, correct, ms, timedOut });
const rec = (id: string, finishedAt: number, answers: AnswerSummary[]): SessionRecord => ({
  schemaVersion: 1,
  id,
  startedAt: finishedAt - 100,
  finishedAt,
  seed: id,
  datasetVersion: 'v',
  suddenDeath: false,
  answers,
});

const records = [
  rec('s1', 100, [
    a('ITA', true, 1000),
    a('FRA', false, 3000),
    a('DEU', true, 2000, 'flag-to-country'),
  ]),
  rec('s2', 300, [a('FRA', false, 0, 'capital-of', true), a('JPN', true, 500)]),
  rec('s3', 200, [a('FRA', true, 1000), a('ITA', true, 1000, 'flag-to-country')]),
];

describe('tallies', () => {
  test('accuracy of an empty tally is 0 and avgMs is null', () => {
    const empty = { attempts: 0, correct: 0, timedOut: 0, answered: 0, answeredMs: 0 };
    expect(accuracy(empty)).toBe(0);
    expect(avgMs(empty)).toBeNull();
  });
  test('overall counts sessions, attempts and correct answers', () => {
    const o = overall(records);
    expect(o.sessions).toBe(3);
    expect(o.attempts).toBe(7);
    expect(o.correct).toBe(5);
    expect(o.timedOut).toBe(1);
  });
  test('avgMs ignores timed-out answers', () => {
    const t = byCountry(records).FRA;
    expect(t.attempts).toBe(3);
    expect(avgMs(t)).toBe(2000); // (3000 + 1000) / 2
  });
  test('avgMs is null when every answer timed out', () => {
    const only = [rec('x', 1, [a('FRA', false, 0, 'capital-of', true)])];
    expect(avgMs(byCountry(only).FRA)).toBeNull();
    expect(accuracy(byCountry(only).FRA)).toBe(0);
  });
  test('byType groups by question type', () => {
    const t = byType(records);
    expect(t['capital-of'].attempts).toBe(5);
    expect(t['flag-to-country'].attempts).toBe(2);
    expect(accuracy(t['flag-to-country'])).toBe(1);
  });
  test('byContinent skips countries with an unknown continent', () => {
    const cont = (id: string) => ({ ITA: 'Europe', FRA: 'Europe', DEU: 'Europe', JPN: 'Asia' })[id];
    const c = byContinent([rec('y', 1, [a('ITA', true), a('XXX', false)])], cont);
    expect(Object.keys(c)).toEqual(['Europe']);
    expect(c.Europe.attempts).toBe(1);
    const all = byContinent(records, cont);
    expect(all.Asia.attempts).toBe(1);
    expect(all.Europe.attempts).toBe(6);
  });
});

describe('hostile keys', () => {
  test('a prototype-like subject id never touches Object.prototype', () => {
    const polluted = [rec('p', 1, [a('__proto__', false), a('constructor', false)])];
    byCountry(polluted);
    byContinent(polluted, () => '__proto__');
    mostMissed(polluted, 10, 1);
    expect(({} as Record<string, unknown>).attempts).toBeUndefined();
    expect(Object.keys(byCountry(polluted)).sort()).toEqual(['__proto__', 'constructor']);
  });
});

describe('trend', () => {
  test('is chronological with accuracy per session', () => {
    expect(trend(records)).toEqual([
      { finishedAt: 100, accuracy: 2 / 3 },
      { finishedAt: 200, accuracy: 1 },
      { finishedAt: 300, accuracy: 0.5 },
    ]);
  });
  test('keeps only the last N sessions', () => {
    expect(trend(records, 2).map((p) => p.finishedAt)).toEqual([200, 300]);
  });
});

describe('mostMissed', () => {
  test('needs two attempts by default, orders by wrong count', () => {
    expect(mostMissed(records)).toEqual([{ subjectId: 'FRA', attempts: 3, wrong: 2 }]);
  });
  test('respects limit and minAttempts', () => {
    const m = mostMissed(records, 10, 1);
    expect(m.map((x) => x.subjectId)).toEqual(['FRA']);
    const withWrong = [
      rec('z', 1, [a('ITA', false), a('ITA', false), a('FRA', false), a('FRA', true)]),
    ];
    expect(mostMissed(withWrong, 1).map((x) => x.subjectId)).toEqual(['ITA']);
  });
});
