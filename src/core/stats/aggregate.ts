import type { AnswerSummary, SessionRecord } from './record';

export interface Tally {
  attempts: number;
  correct: number;
  timedOut: number;
  /** Answers given in time, and their total duration (timed-out answers carry no meaningful time). */
  answered: number;
  answeredMs: number;
}

const empty = (): Tally => ({ attempts: 0, correct: 0, timedOut: 0, answered: 0, answeredMs: 0 });

function add(t: Tally, a: AnswerSummary): void {
  t.attempts++;
  if (a.correct) t.correct++;
  if (a.timedOut) t.timedOut++;
  else {
    t.answered++;
    t.answeredMs += a.ms;
  }
}

export const accuracy = (t: Tally): number => (t.attempts === 0 ? 0 : t.correct / t.attempts);
export const avgMs = (t: Tally): number | null =>
  t.answered === 0 ? null : t.answeredMs / t.answered;

function tallyBy(
  records: SessionRecord[],
  key: (a: AnswerSummary) => string | undefined,
): Record<string, Tally> {
  // No prototype: an id like "__proto__" must be an ordinary key, never Object.prototype.
  const out: Record<string, Tally> = Object.create(null);
  for (const r of records) {
    for (const a of r.answers) {
      const k = key(a);
      if (k === undefined) continue;
      add((out[k] ??= empty()), a);
    }
  }
  return out;
}

export function overall(records: SessionRecord[]): Tally & { sessions: number } {
  const t = empty();
  for (const r of records) for (const a of r.answers) add(t, a);
  return { ...t, sessions: records.length };
}

export const byType = (records: SessionRecord[]) => tallyBy(records, (a) => a.typeId);
export const byCountry = (records: SessionRecord[]) => tallyBy(records, (a) => a.subjectId);
export const byContinent = (
  records: SessionRecord[],
  continentOf: (id: string) => string | undefined,
) => tallyBy(records, (a) => continentOf(a.subjectId));

/** Accuracy of each session in chronological order, limited to the most recent `last`. */
export function trend(
  records: SessionRecord[],
  last = 20,
): { finishedAt: number; accuracy: number }[] {
  return [...records]
    .sort((x, y) => x.finishedAt - y.finishedAt)
    .slice(-last)
    .map((r) => ({
      finishedAt: r.finishedAt,
      accuracy:
        r.answers.length === 0 ? 0 : r.answers.filter((a) => a.correct).length / r.answers.length,
    }));
}

/** Countries answered wrong at least once, with enough attempts; most wrong answers first. */
export function mostMissed(
  records: SessionRecord[],
  limit = 10,
  minAttempts = 2,
): { subjectId: string; attempts: number; wrong: number }[] {
  return Object.entries(byCountry(records))
    .map(([subjectId, t]) => ({ subjectId, attempts: t.attempts, wrong: t.attempts - t.correct }))
    .filter((x) => x.wrong > 0 && x.attempts >= minAttempts)
    .sort(
      (x, y) =>
        y.wrong - x.wrong ||
        x.wrong / x.attempts - y.wrong / y.attempts ||
        (x.subjectId < y.subjectId ? -1 : 1),
    )
    .slice(0, limit);
}
