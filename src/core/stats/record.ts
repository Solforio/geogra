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

/** The record of a session, or null when nothing was answered. */
export function toRecord(s: QuizSession, finishedAt: number): SessionRecord | null {
  if (s.answers.length === 0) return null;
  return {
    schemaVersion: 1,
    id: s.id,
    startedAt: s.startedAt,
    finishedAt,
    seed: s.config.seed,
    datasetVersion: s.datasetVersion,
    suddenDeath: s.config.suddenDeath,
    answers: s.answers.map((a, i) => ({
      typeId: s.questions[i].typeId,
      mode: s.questions[i].mode,
      subjectId: s.questions[i].subjectId,
      correct: a.correct,
      ms: a.ms,
      timedOut: a.timedOut,
    })),
  };
}
