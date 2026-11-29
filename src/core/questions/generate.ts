import type { Country } from '../../data/types';
import type { Rng } from '../rng';
import { pickDistractors } from './distractors';
import type { Question, QuestionType } from './types';

export function generateQuestion(
  type: QuestionType,
  subject: Country,
  pool: readonly Country[],
  optionCount: number,
  rng: Rng,
): Omit<Question, 'id'> {
  const wanted = Math.min(optionCount, pool.length);
  const distractors = pickDistractors(subject, pool, wanted - 1, type.optionKind, rng);
  return {
    typeId: type.id,
    subjectId: subject.id,
    promptKind: type.promptKind,
    optionKind: type.optionKind,
    optionIds: rng.shuffle([subject, ...distractors]).map((c) => c.id),
    correctId: subject.id,
  };
}
