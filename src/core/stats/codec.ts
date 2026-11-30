import { questionTypes } from '../questions/registry';
import type { AnswerModeId } from '../questions/types';
import type { AnswerSummary, SessionRecord } from './record';

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
const MAX_ANSWERS = 1000;
const MODES: readonly string[] = ['mcq', 'typed', 'boolean', 'map'] satisfies AnswerModeId[];

const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const isTime = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x >= 0;
/** A moment that `new Date()` can represent (anything else would throw when shown). */
const isStamp = (x: unknown): x is number =>
  typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= 8.64e15;
/** Country ids are short upper-case codes; this also keeps `__proto__` and friends out of the tallies. */
const isCountryId = (x: unknown): x is string =>
  typeof x === 'string' && /^[A-Z0-9-]{2,8}$/.test(x);
const isText = (x: unknown): x is string => typeof x === 'string' && x.length > 0;

function readAnswer(raw: unknown): AnswerSummary | null {
  if (!isObject(raw)) return null;
  const { typeId, mode, subjectId, correct, ms, timedOut } = raw;
  if (!isText(typeId) || !Object.hasOwn(questionTypes, typeId)) return null;
  if (!isText(mode) || !MODES.includes(mode)) return null;
  if (!isCountryId(subjectId) || typeof correct !== 'boolean' || typeof timedOut !== 'boolean')
    return null;
  if (!isTime(ms)) return null;
  return { typeId, mode, subjectId, correct, ms, timedOut } as AnswerSummary;
}

function readV1(raw: Record<string, unknown>): SessionRecord | null {
  const { id, startedAt, finishedAt, seed, datasetVersion, suddenDeath, answers } = raw;
  if (!isText(id) || typeof seed !== 'string' || typeof datasetVersion !== 'string') return null;
  if (!isStamp(startedAt) || !isStamp(finishedAt) || startedAt > finishedAt) return null;
  if (typeof suddenDeath !== 'boolean') return null;
  if (!Array.isArray(answers) || answers.length === 0 || answers.length > MAX_ANSWERS) return null;
  const read = answers.map(readAnswer);
  if (read.some((a) => a === null)) return null;
  return {
    schemaVersion: 1,
    id,
    startedAt,
    finishedAt,
    seed,
    datasetVersion,
    suddenDeath,
    answers: read as AnswerSummary[],
  };
}

/** Validates a stored or imported record, upgrading old versions; null when invalid or from a newer app. */
export function migrateRecord(raw: unknown): SessionRecord | null {
  if (!isObject(raw)) return null;
  switch (raw.schemaVersion) {
    case 1:
      return readV1(raw);
    default:
      return null;
  }
}

export function exportHistory(sessions: SessionRecord[], now: number): string {
  return JSON.stringify({
    app: 'geogra',
    kind: 'history',
    schemaVersion: 1,
    exportedAt: now,
    sessions,
  });
}

export type ImportResult =
  | { ok: true; sessions: SessionRecord[]; skipped: number }
  | { ok: false; reason: 'too-large' | 'not-json' | 'wrong-file' };

export function parseImport(text: string): ImportResult {
  if (text.length > MAX_IMPORT_BYTES) return { ok: false, reason: 'too-large' };
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'not-json' };
  }
  if (
    !isObject(file) ||
    file.app !== 'geogra' ||
    file.kind !== 'history' ||
    !Array.isArray(file.sessions)
  )
    return { ok: false, reason: 'wrong-file' };
  const seen = new Set<string>();
  const sessions: SessionRecord[] = [];
  let skipped = 0;
  for (const raw of file.sessions) {
    const r = migrateRecord(raw);
    if (r && !seen.has(r.id)) {
      seen.add(r.id);
      sessions.push(r);
    } else skipped++;
  }
  return { ok: true, sessions, skipped };
}
