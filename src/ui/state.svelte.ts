import { buildQuiz, type QuizConfig } from '../core/quiz/engine';
import {
  createSession,
  expireTotal,
  isFinished,
  delayClock as shiftSessionClock,
  startQuestion,
  submitAnswer,
  submitTimeout,
  type QuizSession,
} from '../core/quiz/session';
import { catalogSettings, getCatalogEntry } from '../core/catalog';
import type { Question } from '../core/questions/types';
import { defaultSettings, normalizeSettings, type QuizSettings } from '../core/quiz/settings';
import { toRecord } from '../core/stats/record';
import { saveSession } from '../storage/history';
import { loadWorldMap, type WorldMap } from '../map/world';
import { navigate } from './router.svelte';

export type QuizKind = 'capitals' | 'flags' | 'mixed';

/** Bumped after every history write, so screens showing statistics can refresh. */
export const historyState = $state({ revision: 0 });
const recordedIds: Record<string, true> = {};

/** Saves the session the moment it is finished, once; storage trouble never reaches the player. */
function recordIfFinished(): void {
  const s = app.session;
  if (!s || !isFinished(s) || recordedIds[s.id]) return;
  const record = toRecord(s, Date.now());
  if (!record) return;
  recordedIds[s.id] = true;
  void saveSession(record).then((ok) => {
    if (ok) historyState.revision++;
  });
}

export const app = $state<{ session: QuizSession | null }>({ session: null });

/** Settings edited on the config screen (kept while navigating). */
export const settingsState = $state<{ current: QuizSettings }>({
  current: structuredClone(defaultSettings),
});

function randomSeed(): string {
  return Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) => n.toString(36)).join('');
}

/** Starts a quiz from settings; returns false (and stays put) when no question can be built. */
export function startQuizWith(settings: QuizSettings, seed: string = randomSeed()): boolean {
  // Always normalized: an emptied or tiny timer field must never reach the session.
  const config: QuizConfig = { ...normalizeSettings(settings), seed };
  const questions = buildQuiz(config);
  if (questions.length === 0) return false;
  app.session = createSession(config, questions, Date.now());
  navigate('/quiz');
  return true;
}

/** Starts a catalog quiz with the chosen round size and answer mode; false when it cannot be built. */
export function startCatalogQuiz(
  id: string,
  count: number | 'all',
  modeIndex = 0,
  seed: string = randomSeed(),
): boolean {
  const entry = getCatalogEntry(id);
  if (!entry) return false;
  return startQuizWith(catalogSettings(entry, count, modeIndex), seed);
}

export function startQuiz(kind: QuizKind, seed: string = randomSeed()): void {
  startCatalogQuiz(kind, 10, 0, seed);
}

export function answer(given: string, ms: number, questionId: string): void {
  if (app.session) {
    app.session = submitAnswer(app.session, given, ms, questionId);
    recordIfFinished();
  }
}

/** Per-question time ran out for `questionId` (ignored if it is no longer the current question). */
export function timeoutCurrent(questionId: string): void {
  if (app.session) {
    app.session = submitTimeout(app.session, questionId);
    recordIfFinished();
  }
}

/** Total time ran out: remaining questions count as wrong and the quiz finishes. */
export function expire(): void {
  if (app.session) {
    app.session = expireTotal(app.session);
    recordIfFinished();
  }
}

/** The player moved to the next question: restart the per-question clock. */
export function advance(): void {
  if (app.session) app.session = startQuestion(app.session, Date.now());
}

export function reset(): void {
  app.session = null;
  navigate('/');
}

// ----- world map (loaded lazily, only for quizzes that need it) -----
export const mapState = $state<{
  status: 'idle' | 'loading' | 'ready' | 'error';
  world: WorldMap | null;
}>({
  status: 'idle',
  world: null,
});

const MAP_TYPES = new Set<string>(['shape-to-country', 'locate-on-map']);
export const questionNeedsMap = (q: Question): boolean => MAP_TYPES.has(q.typeId);
export const sessionNeedsMap = (s: QuizSession): boolean =>
  s.questions.some((q) => MAP_TYPES.has(q.typeId));

/** Loads the world topology if needed; sets `mapState` (never throws). */
export async function ensureMap(): Promise<void> {
  if (mapState.status === 'ready' || mapState.status === 'loading') return;
  mapState.status = 'loading';
  try {
    mapState.world = await loadWorldMap();
    mapState.status = 'ready';
  } catch {
    mapState.status = 'error';
  }
}

export function retryMap(): Promise<void> {
  if (mapState.status === 'error') mapState.status = 'idle';
  return ensureMap();
}

const armedIds: Record<string, true> = {};

/**
 * Called when the Quiz screen first appears for a session: everything since the session was
 * created (lazy chunk load, Retry) was waiting, not playing, so the clocks start now.
 * Coming back to an unfinished quiz later does not reset them.
 */
export function armClock(): void {
  const s = app.session;
  if (!s || armedIds[s.id] || s.answers.length > 0) return;
  armedIds[s.id] = true;
  delayClock(Date.now() - s.questionStartedAt);
}

/** The player waited `ms` for the map: neither timer may run during that time. */
export function delayClock(ms: number): void {
  if (app.session) app.session = shiftSessionClock(app.session, ms);
}
