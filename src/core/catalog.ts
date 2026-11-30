import type { AnswerModeId, QuestionTypeId } from './questions/types';
import { defaultSettings, normalizeSettings, type QuizSettings } from './quiz/settings';

export type CatalogId =
  'capitals' | 'flags' | 'shapes' | 'map' | 'neighbors' | 'continents' | 'mixed';

export interface CatalogEntry {
  id: CatalogId;
  typeIds: QuestionTypeId[];
  /** Selectable answer-mode sets; the first one is the default. */
  modes: AnswerModeId[][];
  /** The quiz needs the world map (loaded lazily). */
  usesMap: boolean;
}

const MCQ_OR_TYPED: AnswerModeId[][] = [['mcq'], ['typed']];

/** Quizzes shown on Home, in display order. Titles/descriptions: i18n `catalog.<id>.*`. */
export const catalog: readonly CatalogEntry[] = [
  {
    id: 'capitals',
    typeIds: ['capital-of', 'country-of-capital'],
    modes: MCQ_OR_TYPED,
    usesMap: false,
  },
  {
    id: 'flags',
    typeIds: ['flag-to-country', 'country-to-flag'],
    modes: MCQ_OR_TYPED,
    usesMap: false,
  },
  { id: 'shapes', typeIds: ['shape-to-country'], modes: MCQ_OR_TYPED, usesMap: true },
  { id: 'map', typeIds: ['locate-on-map'], modes: [['map']], usesMap: true },
  { id: 'neighbors', typeIds: ['neighbor-of'], modes: MCQ_OR_TYPED, usesMap: false },
  { id: 'continents', typeIds: ['continent-of'], modes: MCQ_OR_TYPED, usesMap: false },
  {
    id: 'mixed',
    typeIds: ['capital-of', 'country-of-capital', 'flag-to-country', 'country-to-flag'],
    modes: [['mcq']],
    usesMap: false,
  },
];

export const ROUND_SIZES: readonly (10 | 25 | 50 | 'all')[] = [10, 25, 50, 'all'];

export function getCatalogEntry(id: string): CatalogEntry | undefined {
  return catalog.find((e) => e.id === id);
}

/** Settings for a catalog quiz: defaults plus the entry's types, chosen answer modes and round size. */
export function catalogSettings(
  entry: CatalogEntry,
  count: number | 'all',
  modeIndex = 0,
): QuizSettings {
  const modes = entry.modes[modeIndex] ?? entry.modes[0];
  return normalizeSettings({
    ...structuredClone(defaultSettings),
    typeIds: [...entry.typeIds],
    answerModes: [...modes],
    count,
  });
}
