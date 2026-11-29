import type { Continent } from '../../data/types';
import type { Tolerance } from '../answers/typed';
import type { AnswerModeId, QuestionTypeId } from '../questions/types';
import { defaultFilter, type PoolFilter } from './filter';

export interface TimerSetting {
  mode: 'off' | 'total' | 'perQuestion';
  seconds: number;
}

export interface QuizSettings {
  typeIds: QuestionTypeId[];
  answerModes: AnswerModeId[];
  count: number | 'all';
  /** 2..6 (multiple choice only). */
  optionCount: number;
  filter: PoolFilter;
  timer: TimerSetting;
  feedback: 'immediate' | 'end';
  suddenDeath: boolean;
  typoTolerance: Tolerance;
}

const TYPE_IDS: QuestionTypeId[] = [
  'capital-of',
  'country-of-capital',
  'flag-to-country',
  'country-to-flag',
  'continent-of',
  'neighbor-of',
  'shape-to-country',
  'locate-on-map',
];
/** The default selection stays the four original types; map-free extras are opt-in. */
const DEFAULT_TYPE_IDS: QuestionTypeId[] = TYPE_IDS.slice(0, 4);
const MODE_IDS: AnswerModeId[] = ['mcq', 'typed', 'boolean', 'map'];
const CONTINENTS: Continent[] = [
  'africa',
  'asia',
  'europe',
  'north-america',
  'south-america',
  'oceania',
];

export const defaultSettings: QuizSettings = {
  typeIds: [...DEFAULT_TYPE_IDS],
  answerModes: ['mcq'],
  count: 10,
  optionCount: 4,
  filter: defaultFilter,
  timer: { mode: 'off', seconds: 30 },
  feedback: 'immediate',
  suddenDeath: false,
  typoTolerance: 1,
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const pickKnown = <T extends string>(v: unknown, known: readonly T[]): T[] =>
  Array.isArray(v) ? known.filter((k) => v.includes(k)) : [];
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
const clampInt = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v)
    ? Math.min(max, Math.max(min, Math.floor(v)))
    : fallback;

/** Turns any partial or invalid input into valid settings (defaults for what is missing or wrong). */
export function normalizeSettings(raw: unknown): QuizSettings {
  const r = isObject(raw) ? raw : {};
  const f = isObject(r.filter) ? r.filter : {};
  const t = isObject(r.timer) ? r.timer : {};
  const d = defaultSettings;

  const typeIds = pickKnown(r.typeIds, TYPE_IDS);
  const answerModes = pickKnown(r.answerModes, MODE_IDS);
  const count =
    r.count === 'all'
      ? 'all'
      : typeof r.count === 'number' && Number.isFinite(r.count) && Math.floor(r.count) >= 1
        ? Math.floor(r.count)
        : d.count;

  return {
    typeIds: typeIds.length ? typeIds : [...d.typeIds],
    answerModes: answerModes.length ? answerModes : [...d.answerModes],
    count,
    optionCount: clampInt(r.optionCount, 2, 6, d.optionCount),
    filter: {
      continents: pickKnown(f.continents, CONTINENTS),
      regions: strings(f.regions),
      subregions: strings(f.subregions),
      difficultyMin: clampInt(f.difficultyMin, 1, 5, 1) as PoolFilter['difficultyMin'],
      difficultyMax: clampInt(f.difficultyMax, 1, 5, 5) as PoolFilter['difficultyMax'],
      includeDependencies: f.includeDependencies === true,
    },
    timer: {
      mode: t.mode === 'total' || t.mode === 'perQuestion' ? t.mode : 'off',
      seconds: clampInt(t.seconds, 5, 600, d.timer.seconds),
    },
    feedback: r.feedback === 'end' ? 'end' : 'immediate',
    suddenDeath: r.suddenDeath === true,
    typoTolerance: (r.typoTolerance === 0 || r.typoTolerance === 2
      ? r.typoTolerance
      : 1) as Tolerance,
  };
}
