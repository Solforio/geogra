import { buildQuiz, type QuizConfig } from '../core/quiz/engine';
import { createSession, submitAnswer, type QuizSession } from '../core/quiz/session';
import type { QuestionTypeId } from '../core/questions/types';
import { navigate } from './router.svelte';

export type QuizKind = 'capitals' | 'flags' | 'mixed';

export const app = $state<{ session: QuizSession | null }>({ session: null });

const TYPES: Record<QuizKind, QuestionTypeId[]> = {
  capitals: ['capital-of', 'country-of-capital'],
  flags: ['flag-to-country', 'country-to-flag'],
  mixed: ['capital-of', 'country-of-capital', 'flag-to-country', 'country-to-flag'],
};

function randomSeed(): string {
  return Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) => n.toString(36)).join('');
}

export function startQuiz(kind: QuizKind, seed: string = randomSeed()): void {
  const config: QuizConfig = { seed, typeIds: TYPES[kind], count: 10, optionCount: 4 };
  app.session = createSession(config, buildQuiz(config), Date.now());
  navigate('/quiz');
}

export function answer(chosenId: string, ms: number): void {
  if (app.session) app.session = submitAnswer(app.session, chosenId, ms);
}

export function reset(): void {
  app.session = null;
  navigate('/');
}
