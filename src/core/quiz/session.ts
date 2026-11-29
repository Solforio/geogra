import { datasetVersion } from '../../data';
import type { Question } from '../questions/types';
import type { QuizConfig } from './engine';

export interface AnswerRecord {
  questionId: string;
  chosenId: string;
  correct: boolean;
  ms: number;
}

export interface QuizSession {
  config: QuizConfig;
  questions: Question[];
  answers: AnswerRecord[];
  startedAt: number;
  datasetVersion: string;
}

export function createSession(config: QuizConfig, questions: Question[], now: number): QuizSession {
  return { config, questions, answers: [], startedAt: now, datasetVersion };
}

export function currentQuestion(s: QuizSession): Question | null {
  return s.questions[s.answers.length] ?? null;
}

export function isFinished(s: QuizSession): boolean {
  return s.answers.length >= s.questions.length;
}

/** Returns a new session; the input is never mutated. */
export function submitAnswer(s: QuizSession, chosenId: string, ms: number): QuizSession {
  const q = currentQuestion(s);
  if (!q) throw new Error('Quiz already finished');
  const record: AnswerRecord = {
    questionId: q.id,
    chosenId,
    correct: chosenId === q.correctId,
    ms,
  };
  return { ...s, answers: [...s.answers, record] };
}

export function score(s: QuizSession): { correct: number; total: number } {
  return { correct: s.answers.filter((a) => a.correct).length, total: s.questions.length };
}
