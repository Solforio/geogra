import { compatibleModes } from '../answers/modes';
import { getAllCountries } from '../../data';
import type { Country } from '../../data/types';
import { generateQuestion } from '../questions/generate';
import { questionTypes } from '../questions/registry';
import type { AnswerModeId, Question, QuestionType } from '../questions/types';
import { createRng } from '../rng';
import { filterPool } from './filter';
import type { QuizSettings } from './settings';

export type QuizConfig = QuizSettings & { seed: string };

/** The filtered pool plus which subjects can be asked at all with these settings. */
function plan(config: QuizSettings, countries: readonly Country[]) {
  const pool = filterPool(countries, config.filter).sort((a, b) => (a.id < b.id ? -1 : 1));
  const modesFor = (type: QuestionType): AnswerModeId[] =>
    compatibleModes(type.id).filter((m) => config.answerModes.includes(m));
  // A type needs at least two eligible countries, otherwise its questions would have a single option.
  const workableTypes = config.typeIds
    .map((id) => questionTypes[id])
    .filter((t) => modesFor(t).length > 0 && pool.filter(t.eligible).length >= 2);
  const usableTypes = (subject: Country) =>
    workableTypes.filter((t) => (t.usable ? t.usable(subject, pool) : t.eligible(subject)));
  const candidates = pool.filter((c) => usableTypes(c).length > 0);
  return { pool, modesFor, usableTypes, candidates };
}

/** How many countries can be asked about with these settings (0 means no quiz can be built). */
export function countUsableSubjects(
  config: QuizSettings,
  countries: readonly Country[] = getAllCountries(),
): number {
  return plan(config, countries).candidates.length;
}

/**
 * Deterministic: the same config and dataset always produce the same questions in the same order.
 * The pool comes from `config.filter`; subjects are drawn without replacement and `count` is clamped
 * to the number of eligible subjects. Returns [] when nothing is usable.
 */
export function buildQuiz(
  config: QuizConfig,
  countries: readonly Country[] = getAllCountries(),
): Question[] {
  const { pool, modesFor, usableTypes, candidates } = plan(config, countries);
  if (candidates.length === 0 || (config.count !== 'all' && config.count <= 0)) return [];

  const rng = createRng(config.seed);
  const wanted = config.count === 'all' ? candidates.length : config.count;
  const subjects = rng.shuffle(candidates).slice(0, wanted);

  return subjects.map((subject, index) => {
    const type = rng.pick(usableTypes(subject));
    const modes = modesFor(type);
    const mode = modes.length > 1 ? rng.pick(modes) : modes[0];
    const q = generateQuestion(type, subject, pool, config.optionCount, rng, mode);
    return { id: `${index}:${type.id}:${subject.id}`, ...q };
  });
}
