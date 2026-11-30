import type { AnswerModeId, QuestionTypeId } from '../questions/types';
import type { QuizSession } from '../quiz/session';

export interface AnswerSummary {
  typeId: QuestionTypeId;
  mode: AnswerModeId;
  subjectId: string;
  correct: boolean;
  ms: number;
  timedOut: boolean;
}

/** What is kept of a finished quiz: enough for every statistic, nothing language dependent. */
export interface SessionRecord {
  schemaVersion: 1;
  id: string;
  startedAt: number;
  finishedAt: number;
  seed: string;
  datasetVersion: string;
  suddenDeath: boolean;
  answers: AnswerSummary[];
}

/** The record of a session, or null when nothing was answered. Questions never seen (timer expired) are left out. */
export function toRecord(s: QuizSession, finishedAt: number): SessionRecord | null {
  const seen = s.answers.map((a, i) => ({ a, q: s.questions[i] })).filter(({ a }) => !a.unseen);
  if (seen.length === 0) return null;
  return {
    schemaVersion: 1,
    id: s.id,
    startedAt: s.startedAt,
    finishedAt,
    seed: s.config.seed,
    datasetVersion: s.datasetVersion,
    suddenDeath: s.config.suddenDeath,
    answers: seen.map(({ a, q }) => ({
      typeId: q.typeId,
      mode: q.mode,
      subjectId: q.subjectId,
      correct: a.correct,
      ms: a.ms,
      timedOut: a.timedOut,
    })),
  };
}
