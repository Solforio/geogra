import type { Country } from '../../data/types';

export type QuestionTypeId =
  'capital-of' | 'country-of-capital' | 'flag-to-country' | 'country-to-flag';

export type AnswerModeId = 'mcq' | 'typed' | 'boolean';

/** What a prompt or an option shows; resolved to text/image by the UI per locale. */
export type Kind = 'country' | 'capital' | 'flag';

export interface QuestionType {
  id: QuestionTypeId;
  promptKind: Kind;
  optionKind: Kind;
  eligible(c: Country): boolean;
}

/** Stores country ids only, never translated text, so it is language independent and reproducible. */
export interface Question {
  /** `${index}:${typeId}:${subjectId}`, assigned by the quiz engine. */
  id: string;
  typeId: QuestionTypeId;
  subjectId: string;
  promptKind: Kind;
  optionKind: Kind;
  mode: AnswerModeId;
  /** mcq only: country ids, shuffled, includes correctId. Empty for typed and boolean. */
  optionIds: string[];
  correctId: string;
  /** boolean only: the country shown in the statement, and whether the statement is true. */
  candidateId?: string;
  expected?: boolean;
}
