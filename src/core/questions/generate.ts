import type { Country } from '../../data/types';
import type { Rng } from '../rng';
import { sharesPromptCapital } from './capitals';
import { pickDistractors } from './distractors';
import type { AnswerModeId, Question, QuestionType } from './types';

export function generateQuestion(
  type: QuestionType,
  subject: Country,
  pool: readonly Country[],
  optionCount: number,
  rng: Rng,
  mode: AnswerModeId = 'mcq',
): Omit<Question, 'id'> {
  // Options must also have the field this type needs (e.g. a capital): skip ineligible countries.
  // For "capital -> country" prompts, a country with the same capital name would be a second right answer.
  const candidates = pool
    .filter(type.eligible)
    .filter((c) => type.promptKind !== 'capital' || !sharesPromptCapital(subject, c));
  const base = {
    typeId: type.id,
    mode,
    subjectId: subject.id,
    promptKind: type.promptKind,
    optionKind: type.optionKind,
    correctId: subject.id,
  };

  if (mode === 'typed') return { ...base, optionIds: [] };

  if (mode === 'boolean') {
    // A true statement half of the time; otherwise a plausible (same region first) wrong candidate.
    const wantTrue = rng.next() < 0.5;
    const wrong = wantTrue
      ? undefined
      : pickDistractors(subject, candidates, 1, type.optionKind, rng)[0];
    const candidate = wrong ?? subject;
    return {
      ...base,
      optionIds: [],
      candidateId: candidate.id,
      expected: candidate.id === subject.id,
    };
  }

  const wanted = Math.min(optionCount, candidates.length);
  const distractors = pickDistractors(subject, candidates, wanted - 1, type.optionKind, rng);
  return {
    ...base,
    optionIds: rng.shuffle([subject, ...distractors]).map((c) => c.id),
  };
}
