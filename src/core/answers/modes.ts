import { getCountry } from '../../data';
import type { Question, QuestionTypeId } from '../questions/types';
import { checkTyped, type Tolerance } from './typed';

import type { AnswerModeId } from '../questions/types';

const ALL: AnswerModeId[] = ['mcq', 'typed', 'boolean'];

/** Which answer modes can be used with a question type (typed needs a text answer, so not for flags as answers). */
export function compatibleModes(typeId: QuestionTypeId): AnswerModeId[] {
  return typeId === 'country-to-flag' ? ALL.filter((m) => m !== 'typed') : [...ALL];
}

/** `given`: country id (mcq), free text (typed) or 'true' | 'false' (boolean). */
export function validateAnswer(
  q: Question,
  given: string,
  opts: { typoTolerance: Tolerance },
): boolean {
  switch (q.mode) {
    case 'mcq':
      return given === q.correctId;
    case 'boolean':
      return (given === 'true' || given === 'false') && (given === 'true') === q.expected;
    case 'typed':
      return checkTyped(
        given,
        getCountry(q.correctId),
        q.optionKind === 'capital' ? 'capital' : 'country',
        opts.typoTolerance,
      ).correct;
  }
}
