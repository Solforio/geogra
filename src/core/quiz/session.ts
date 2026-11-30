import { datasetVersion } from '../../data';
import { validateAnswer } from '../answers/modes';
import type { Question } from '../questions/types';
import type { QuizConfig } from './engine';

export interface AnswerRecord {
  questionId: string;
  /** Country id (mcq), typed text, 'true' | 'false' (boolean), or null when the time ran out. */
  given: string | null;
  correct: boolean;
  ms: number;
  timedOut: boolean;
  /** Filled in when the total timer ended the quiz: the player never saw this question. */
  unseen?: boolean;
}

export interface QuizSession {
  /** Immutable: `delayClock` moves startedAt, never this. Used to record and de-duplicate history. */
  id: string;
  config: QuizConfig;
  questions: Question[];
  answers: AnswerRecord[];
  startedAt: number;
  /** Start of the current question (for the per-question timer). */
  questionStartedAt: number;
  datasetVersion: string;
}

export function createSession(config: QuizConfig, questions: Question[], now: number): QuizSession {
  return {
    id: `${now.toString(36)}-${config.seed}`,
    config,
    questions,
    answers: [],
    startedAt: now,
    questionStartedAt: now,
    datasetVersion,
  };
}

export function isFinished(s: QuizSession): boolean {
  if (s.answers.length >= s.questions.length) return true;
  const last = s.answers[s.answers.length - 1];
  return s.config.suddenDeath && last !== undefined && !last.correct;
}

export function currentQuestion(s: QuizSession): Question | null {
  return isFinished(s) ? null : (s.questions[s.answers.length] ?? null);
}

export function startQuestion(s: QuizSession, now: number): QuizSession {
  return { ...s, questionStartedAt: now };
}

/**
 * Records an answer for `questionId`. Ignored (the same session object is returned) when that is not the
 * current question or the quiz is finished: this makes late clicks after a timeout harmless.
 */
export function submitAnswer(
  s: QuizSession,
  given: string,
  ms: number,
  questionId: string,
): QuizSession {
  const q = currentQuestion(s);
  if (!q || q.id !== questionId) return s;
  const correct = validateAnswer(q, given, { typoTolerance: s.config.typoTolerance });
  return {
    ...s,
    answers: [...s.answers, { questionId: q.id, given, correct, ms, timedOut: false }],
  };
}

/** The per-question time ran out: a wrong, timed-out answer. Same ignore rules as submitAnswer. */
export function submitTimeout(s: QuizSession, questionId: string): QuizSession {
  const q = currentQuestion(s);
  if (!q || q.id !== questionId) return s;
  const ms = s.config.timer.mode === 'perQuestion' ? s.config.timer.seconds * 1000 : 0;
  return {
    ...s,
    answers: [...s.answers, { questionId: q.id, given: null, correct: false, ms, timedOut: true }],
  };
}

/** The total time ran out: every remaining question counts as timed out and the quiz finishes. */
export function expireTotal(s: QuizSession): QuizSession {
  if (isFinished(s)) return s;
  const rest = s.questions.slice(s.answers.length).map((q): AnswerRecord => ({
    questionId: q.id,
    given: null,
    correct: false,
    ms: 0,
    timedOut: true,
    unseen: true,
  }));
  return { ...s, answers: [...s.answers, ...rest] };
}

/** Milliseconds left on the active timer, never below 0; null when the timer is off. */
export function remainingMs(s: QuizSession, now: number): number | null {
  const { mode, seconds } = s.config.timer;
  if (mode === 'off') return null;
  const start = mode === 'total' ? s.startedAt : s.questionStartedAt;
  return Math.max(0, start + seconds * 1000 - now);
}

export function score(s: QuizSession): { correct: number; total: number } {
  const correct = s.answers.filter((a) => a.correct).length;
  return { correct, total: s.config.suddenDeath ? s.answers.length : s.questions.length };
}

/** Moves both clocks later by `ms` (time spent waiting for something the player cannot act on, e.g. the map). */
export function delayClock(s: QuizSession, ms: number): QuizSession {
  return ms > 0
    ? { ...s, startedAt: s.startedAt + ms, questionStartedAt: s.questionStartedAt + ms }
    : s;
}
