import { getCountries } from '../../data';
import type { Country } from '../../data/types';
import { generateQuestion } from '../questions/generate';
import { questionTypes } from '../questions/registry';
import type { Question, QuestionTypeId } from '../questions/types';
import { createRng } from '../rng';

export interface QuizConfig {
  seed: string;
  typeIds: QuestionTypeId[];
  count: number;
  optionCount: number;
}

/**
 * Deterministic: the same config and dataset always produce the same questions in the same order.
 * Subjects are drawn without replacement; `count` is clamped to the number of eligible subjects.
 */
export function buildQuiz(
  config: QuizConfig,
  countries: readonly Country[] = getCountries(),
): Question[] {
  const types = config.typeIds.map((id) => questionTypes[id]);
  if (types.length === 0 || config.count <= 0) return [];

  const pool = [...countries].sort((a, b) => (a.id < b.id ? -1 : 1));
  const rng = createRng(config.seed);
  const subjects = rng
    .shuffle(pool.filter((c) => types.some((t) => t.eligible(c))))
    .slice(0, config.count);

  return subjects.map((subject, index) => {
    const type = rng.pick(types.filter((t) => t.eligible(subject)));
    const q = generateQuestion(type, subject, pool, config.optionCount, rng);
    return { id: `${index}:${type.id}:${subject.id}`, ...q };
  });
}
