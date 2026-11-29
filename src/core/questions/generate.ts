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
  // Options must also have the field this type needs (e.g. a capital): skip ineligible countries.
  const candidates = pool.filter(type.eligible);
  const wanted = Math.min(optionCount, candidates.length);
  const distractors = pickDistractors(subject, candidates, wanted - 1, type.optionKind, rng);
  return {
    typeId: type.id,
    mode: 'mcq',
    subjectId: subject.id,
    promptKind: type.promptKind,
    optionKind: type.optionKind,
    optionIds: rng.shuffle([subject, ...distractors]).map((c) => c.id),
    correctId: subject.id,
  };
}
