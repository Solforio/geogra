import { getAllCountries, getCountry } from '../../data';
import { sharesPromptCapital } from '../questions/capitals';
import { isContinentName } from '../questions/continents';
import type { AnswerModeId, Question, QuestionTypeId } from '../questions/types';
import { checkTyped, type Tolerance } from './typed';

const ALL: AnswerModeId[] = ['mcq', 'typed', 'boolean'];

/** Which answer modes can be used with a question type (typed needs a text answer, so not for flags as answers). */
export function compatibleModes(typeId: QuestionTypeId): AnswerModeId[] {
  if (typeId === 'locate-on-map') return ['map'];
  return typeId === 'country-to-flag' ? ALL.filter((m) => m !== 'typed') : [...ALL];
}

/** `given`: an id (mcq), free text (typed) or 'true' | 'false' (boolean). */
export function validateAnswer(
  q: Question,
  given: string,
  opts: { typoTolerance: Tolerance },
): boolean {
  switch (q.mode) {
    case 'mcq':
    case 'map':
      return given === q.correctId;
    case 'boolean':
      return (given === 'true' || given === 'false') && (given === 'true') === q.expected;
    case 'typed': {
      if (q.typeId === 'continent-of') return isContinentName(given, q.correctId);
      if (q.typeId === 'neighbor-of') {
        // Any neighbor of the country is a right answer.
        return getCountry(q.subjectId).borders.some(
          (id) => checkTyped(given, getCountry(id), 'country', opts.typoTolerance).correct,
        );
      }
      const subject = getCountry(q.correctId);
      if (q.optionKind === 'capital') {
        return checkTyped(given, subject, 'capital', opts.typoTolerance).correct;
      }
      // "X is the capital of ?": every country that has capital X is a right answer.
      const targets =
        q.typeId === 'country-of-capital'
          ? [subject, ...getAllCountries().filter((c) => sharesPromptCapital(subject, c))]
          : [subject];
      return targets.some((c) => checkTyped(given, c, 'country', opts.typoTolerance).correct);
    }
  }
}
