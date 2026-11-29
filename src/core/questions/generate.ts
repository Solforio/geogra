import type { Country } from '../../data/types';
import type { Rng } from '../rng';
import { sharesPromptCapital } from './capitals';
import { CONTINENT_IDS } from './continents';
import { pickDistractors } from './distractors';
import { poolNeighbors, poolNonNeighbors } from './neighbors';
import type { AnswerModeId, Question, QuestionType } from './types';

type Draft = Omit<Question, 'id'>;

/** "Which continent is X in?": options and statements use continent ids. */
function generateContinent(
  type: QuestionType,
  subject: Country,
  optionCount: number,
  rng: Rng,
  mode: AnswerModeId,
): Draft {
  const right = subject.continent;
  const others = CONTINENT_IDS.filter((c) => c !== right);
  const base = {
    typeId: type.id,
    mode,
    subjectId: subject.id,
    promptKind: type.promptKind,
    optionKind: type.optionKind,
    correctId: right,
  };
  if (mode === 'typed') return { ...base, optionIds: [] };
  if (mode === 'boolean') {
    const candidate = rng.next() < 0.5 ? right : rng.pick(others);
    return { ...base, optionIds: [], candidateId: candidate, expected: candidate === right };
  }
  const wanted = Math.min(optionCount, CONTINENT_IDS.length);
  return {
    ...base,
    optionIds: rng.shuffle([right, ...rng.shuffle(others).slice(0, wanted - 1)]),
  };
}

/** "Which country borders X?": one neighbor is the right option, distractors are non-neighbors. */
function generateNeighbor(
  type: QuestionType,
  subject: Country,
  pool: readonly Country[],
  optionCount: number,
  rng: Rng,
  mode: AnswerModeId,
): Draft {
  const neighbors = poolNeighbors(subject, pool);
  const nonNeighbors = poolNonNeighbors(subject, pool);
  const right = rng.pick(neighbors);
  const base = {
    typeId: type.id,
    mode,
    subjectId: subject.id,
    promptKind: type.promptKind,
    optionKind: type.optionKind,
    correctId: right.id,
  };
  if (mode === 'typed') return { ...base, optionIds: [] };
  if (mode === 'boolean') {
    const wrong =
      rng.next() < 0.5 ? undefined : pickDistractors(subject, nonNeighbors, 1, 'country', rng)[0];
    const candidate = wrong ?? right;
    return {
      ...base,
      optionIds: [],
      candidateId: candidate.id,
      expected: subject.borders.includes(candidate.id),
    };
  }
  const wanted = Math.min(optionCount, 1 + nonNeighbors.length);
  // Distractors are picked around the right neighbor so that no option shares its name with it.
  const distractors = pickDistractors(right, [right, ...nonNeighbors], wanted - 1, 'country', rng);
  return { ...base, optionIds: rng.shuffle([right, ...distractors]).map((c) => c.id) };
}

export function generateQuestion(
  type: QuestionType,
  subject: Country,
  pool: readonly Country[],
  optionCount: number,
  rng: Rng,
  mode: AnswerModeId = 'mcq',
): Draft {
  if (type.id === 'continent-of') return generateContinent(type, subject, optionCount, rng, mode);
  if (type.id === 'neighbor-of') {
    return generateNeighbor(type, subject, pool, optionCount, rng, mode);
  }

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

  if (mode === 'typed' || mode === 'map') return { ...base, optionIds: [] };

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
