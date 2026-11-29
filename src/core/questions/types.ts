import type { Country } from '../../data/types';

export type QuestionTypeId =
  | 'capital-of'
  | 'country-of-capital'
  | 'flag-to-country'
  | 'country-to-flag'
  | 'continent-of'
  | 'neighbor-of'
  | 'shape-to-country'
  | 'locate-on-map';

export type AnswerModeId = 'mcq' | 'typed' | 'boolean' | 'map';

/** What a prompt or an option shows; resolved to text/image by the UI per locale. */
export type Kind = 'country' | 'capital' | 'flag' | 'continent' | 'shape';

export interface QuestionType {
  id: QuestionTypeId;
  promptKind: Kind;
  optionKind: Kind;
  eligible(c: Country): boolean;
  /** Pool-aware eligibility, used instead of `eligible` for subjects when present (e.g. neighbors in the pool). */
  usable?(c: Country, pool: readonly Country[]): boolean;
}

/**
 * Stores ids only, never translated text, so it is language independent and reproducible.
 * `subjectId` is the country the question is about. `correctId` is the right answer: usually the subject's id,
 * but a continent id for `continent-of` and one neighbor for `neighbor-of`.
 */
export interface Question {
  /** `${index}:${typeId}:${subjectId}`, assigned by the quiz engine. */
  id: string;
  typeId: QuestionTypeId;
  subjectId: string;
  promptKind: Kind;
  optionKind: Kind;
  mode: AnswerModeId;
  /** mcq only: option ids (countries or continents), shuffled, includes correctId. Empty otherwise. */
  optionIds: string[];
  correctId: string;
  /** boolean only: the id shown in the statement (a country or a continent), and whether it is true. */
  candidateId?: string;
  expected?: boolean;
}
