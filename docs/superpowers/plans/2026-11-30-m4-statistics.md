# M4 – Statistics Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every finished quiz is saved on the device (IndexedDB); a Statistics screen shows accuracy and speed by question type, continent and country, the trend over time and the most-missed countries; the history can be exported, imported (validated) and erased.

**Architecture:** Pure, tested core in `src/core/stats/` (record model, aggregation, export/import codec with migrations); a thin IndexedDB adapter in `src/storage/history.ts` (never throws); recording hooks into `state.svelte.ts` when a session finishes; a lazy-free `Stats.svelte` screen on a new `#/stats` route. Aggregates are always derived from stored session records, never stored, so they cannot drift.

**Tech Stack:** Svelte 5 runes, TypeScript, Vitest + jsdom, `idb` (runtime, ~1 KB) and `fake-indexeddb` (dev only).

**Spec:** `C:\Users\giaco\.claude\plans\usa-advisor-quando-lo-fancy-quill.md` §4 M4 ("IndexedDB con schema versionato + migrazioni, storico, precisione per tipo/continente/paese, tempi, andamento, più sbagliati, export/import JSON validato"). Design decisions below are this plan's calls, recorded for review.

## Global Constraints

- 100% static, no network; all data stays in the browser (say so on the Stats screen).
- UI strings it/en, same key set in both (`src/i18n/it.json`, `en.json`); README/comments/commits in English.
- `schemaVersion` on every stored/exported record; DB version 1; unknown newer versions are skipped, never crash.
- Storage code never throws (blocked/private/corrupt storage degrades to "unavailable" or empty), like `src/storage/presets.ts`.
- No `Math.random`; ids derived from `startedAt` and `seed`.
- Gate per task: `npm test`, `npm run lint` green. Main JS gzip budget: stay under 80 KB (was 72.99 KB).
- Hash router; new route `/stats`; guards unchanged.

## Decisions (this plan's calls)

- Only **finished** sessions are saved (including sudden-death ends and total-time expiry); abandoned quizzes are not.
- `QuizSession` gets an immutable `id` (`${startedAt.toString(36)}-${seed}` computed once in `createSession`); `delayClock` moves `startedAt` but never the id. The record copies it, so the once-only guard, import dedupe and future M6 replays are stable.
- A record stores per-answer `typeId, mode, subjectId, correct, ms, timedOut`, not the config or the question list. Countries removed from a later dataset are ignored in per-country/continent views.
- Average time excludes timed-out answers.
- "Most missed": at least 2 attempts, sorted by wrong count then accuracy ascending, max 10.
- Export file = `{app:"geogra", kind:"history", schemaVersion:1, exportedAt, sessions}`; saved presets are **not** included (they live in localStorage; out of scope). Import merges by session id (idempotent), skips invalid records, rejects files over 5 MB.
- Clearing the history is a two-step inline confirmation (no `window.confirm`).

## Review Focus

- Import of a corrupt / non-JSON / wrong-`kind` / oversized file reports an error and changes nothing.
- Importing the same file twice leaves the history unchanged (dedupe by id).
- IndexedDB unavailable (Firefox private mode, blocked): quizzes still work, Stats shows an "unavailable" notice.
- A finished session is recorded exactly once even if Summary remounts or the user navigates Back/forward.
- A session finished with zero answers (never possible) or all timed out must not divide by zero.
- Records whose country id no longer exists are skipped in country/continent views, not crashing.

---

### Task 1: Record model and aggregation (pure)

**Files:**
- Create: `src/core/stats/record.ts`, `src/core/stats/aggregate.ts`
- Modify: `src/core/quiz/session.ts` (add `id: string` to `QuizSession`, set in `createSession`), plus any test fixture that builds a `QuizSession` literal
- Test: `tests/core/stats-record.test.ts`, `tests/core/stats-aggregate.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface AnswerSummary { typeId: QuestionTypeId; mode: AnswerModeId; subjectId: string; correct: boolean; ms: number; timedOut: boolean }
  export interface SessionRecord { schemaVersion: 1; id: string; startedAt: number; finishedAt: number; seed: string; datasetVersion: string; suddenDeath: boolean; answers: AnswerSummary[] }
  export function toRecord(s: QuizSession, finishedAt: number): SessionRecord | null   // null when s has no answers
  export interface Tally { attempts: number; correct: number; timedOut: number; answeredMs: number; answered: number }
  export const accuracy: (t: Tally) => number            // 0 when attempts is 0
  export const avgMs: (t: Tally) => number | null        // null when nothing was answered in time
  export function overall(r: SessionRecord[]): Tally & { sessions: number }
  export function byType(r: SessionRecord[]): Record<string, Tally>
  export function byCountry(r: SessionRecord[]): Record<string, Tally>
  export function byContinent(r: SessionRecord[], continentOf: (id: string) => string | undefined): Record<string, Tally>
  export function trend(r: SessionRecord[], last?: number): { finishedAt: number; accuracy: number }[]   // chronological, last default 20
  export function mostMissed(r: SessionRecord[], limit?: number, minAttempts?: number): { subjectId: string; attempts: number; wrong: number }[]
  ```
- Consumes: `QuizSession`, `AnswerRecord` from `src/core/quiz/session.ts`; `Question` (typeId, subjectId, mode).

- [ ] **Step 1: Write failing tests** — `createSession` sets `id` and `delayClock` leaves it unchanged (add to the existing session tests); `toRecord` copies `s.id`, answers mapped from the session's questions by index (typeId/mode/subjectId from the question, correct/ms/timedOut from the answer), `null` for zero answers. Aggregates on a hand-built fixture of 3 records: tallies per type/country/continent, `avgMs` ignores timed-out answers and is `null` when all timed out, `accuracy` of an empty tally is 0, `trend` is chronological and capped at `last`, `mostMissed` honors `minAttempts` (default 2) and ordering, unknown continent (`continentOf` → undefined) skipped.
- [ ] **Step 2: Run to verify failure** — `npx vitest run tests/core/stats-record.test.ts tests/core/stats-aggregate.test.ts` → FAIL (modules missing).
- [ ] **Step 3: Implement** the two modules per the signatures above.
- [ ] **Step 4: Run to verify pass.**
- [ ] **Step 5: Commit** — `feat(stats): session records and aggregation`.

### Task 2: Export/import codec with migration and validation (pure)

**Files:**
- Create: `src/core/stats/codec.ts`
- Test: `tests/core/stats-codec.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
  export function migrateRecord(raw: unknown): SessionRecord | null    // dispatch on schemaVersion (v1 branch now, so v2 slots in later); validates shape, typeId and mode against the known sets; unknown/newer version → null
  export function exportHistory(sessions: SessionRecord[], now: number): string   // JSON text
  export type ImportResult = { ok: true; sessions: SessionRecord[]; skipped: number } | { ok: false; reason: 'too-large' | 'not-json' | 'wrong-file' }
  export function parseImport(text: string): ImportResult
  ```
- Consumes: `SessionRecord` (Task 1).

- [ ] **Step 1: Write failing tests** — round trip `parseImport(exportHistory(x))` equals `x`; invalid records (missing field, wrong types, `ms` negative/NaN, empty answers array, version 2) are counted in `skipped` while valid ones survive; `not-json`, `wrong-file` (`kind` or `app` mismatch, array at top level), `too-large` when `text.length > MAX_IMPORT_BYTES`; `migrateRecord(null)`/primitives → null; a record with unknown `typeId` or `mode` (`"foo"`) is skipped (validated against the known sets: the 8 question types, `mcq|typed|boolean|map`).
- [ ] **Step 2: Run to verify failure.**
- [ ] **Step 3: Implement** with hand-written validation (no zod at runtime); cap answers per record at 1000.
- [ ] **Step 4: Run to verify pass.**
- [ ] **Step 5: Commit** — `feat(stats): export/import codec with validation`.

### Task 3: IndexedDB history store

**Files:**
- Create: `src/storage/history.ts`
- Modify: `package.json` (add `idb` dependency, `fake-indexeddb` dev dependency)
- Test: `tests/storage/history.test.ts` (imports `fake-indexeddb/auto` first)

**Interfaces:**
- Consumes: `SessionRecord`, `migrateRecord` (Tasks 1–2).
- Produces:
  ```ts
  export async function listSessions(): Promise<{ ok: boolean; sessions: SessionRecord[] }>   // ok=false when storage is unavailable; sessions sorted by finishedAt ascending; corrupt rows skipped
  export async function saveSession(r: SessionRecord): Promise<boolean>        // put by id (idempotent)
  export async function saveMany(rs: SessionRecord[]): Promise<{ added: number; ok: boolean }>   // added = ids not already present
  export async function clearHistory(): Promise<boolean>
  export function resetHistoryForTests(): void   // drops the cached connection promise
  ```
  DB `geogra`, version 1, object store `sessions` with keyPath `id`.

- [ ] **Step 1: Write failing tests** — save then list round-trips; saving the same id twice keeps one row; `saveMany` returns the count of new ids only; clear empties; closing and reopening the connection keeps the rows; a corrupt row written directly into the store is skipped by `listSessions`; when `indexedDB` is `undefined` (delete `globalThis.indexedDB` in the test) every function resolves with the failure value and does not throw (put this case in its own file `tests/storage/history-unavailable.test.ts`, or restore `indexedDB` in `afterEach`, so other tests are not affected); opening twice reuses one connection.
- [ ] **Step 2: Run to verify failure.**
- [ ] **Step 3: Implement** with `openDB('geogra', 1, { upgrade })` cached in a module promise; every public function wrapped in try/catch; a failed open is not cached (so a retry works).
- [ ] **Step 4: Run to verify pass; run the whole suite.**
- [ ] **Step 5: Commit** — `feat(storage): IndexedDB history store`.

### Task 4: Record sessions when they finish

**Files:**
- Modify: `src/ui/state.svelte.ts`
- Test: `tests/ui/history-recording.test.ts`

**Interfaces:**
- Consumes: `toRecord`, `saveSession`, `isFinished`.
- Produces in `state.svelte.ts`:
  ```ts
  export const historyState: { revision: number }   // $state, bumped after every successful write, so Stats can refresh
  ```
  Recording is triggered from `answer`, `timeoutCurrent` and `expire` when the session has just become finished; a `WeakSet<QuizSession>`-free guard keyed by session id (`recordedIds: Set<string>`) ensures one write per session.

- [ ] **Step 1: Write failing tests** (fake-indexeddb): finishing a 3-question quiz writes exactly one record with 3 answers; a second `answer` call after finishing (ignored by the engine) does not write again; `expire()` records timed-out answers; a quiz abandoned with `reset()` writes nothing; storage failure (no `indexedDB`) does not throw and the quiz still reaches the summary.
- [ ] **Step 2: Run to verify failure.**
- [ ] **Step 3: Implement** `recordIfFinished()` (fire-and-forget; `finishedAt = Date.now()`), call it after the three state transitions.
- [ ] **Step 4: Run to verify pass; whole suite.**
- [ ] **Step 5: Commit** — `feat(stats): record finished sessions`.

### Task 5: Statistics screen and route

**Files:**
- Create: `src/ui/Stats.svelte`
- Modify: `src/ui/router.svelte.ts` (add `'/stats'`), `src/App.svelte`, `src/ui/Home.svelte` (button), `src/i18n/it.json`, `src/i18n/en.json`, `src/app.css`
- Test: `tests/ui/stats.test.ts`, extend `tests/ui/mount.test.ts` only if routing assertions live there

**Interfaces:**
- Consumes: `listSessions`, aggregates (Task 1), `historyState.revision`, `getCountry`/country names via existing `countryName`, `CountryCard` for most-missed rows.

- [ ] **Step 1: Write failing tests** — with seeded records: shows total sessions and overall accuracy; one table row per question type (label from the existing type i18n keys) with accuracy %, attempts and average time; per-continent table; most-missed list shows country names in the active locale and opens the country card; a recent-sessions list (newest first, max 20) shows date (`Intl.DateTimeFormat` in the active locale), score as correct/answers, the question types used (from `answers[].typeId`) and a sudden-death marker; the trend is an SVG `<polyline>` with a text alternative (`role="img"` + aria-label summarising first→last accuracy); empty history shows the empty message; storage unavailable shows the unavailable notice; Home has a Statistics button navigating to `#/stats`.
- [ ] **Step 2: Run to verify failure.**
- [ ] **Step 3: Implement** `Stats.svelte` with real `<table>`s (no colour-only encoding), the privacy note ("Data stays on this device"), heading focus on mount like Summary; route wiring and it/en keys (same set).
- [ ] **Step 4: Run to verify pass; `npm run lint`.**
- [ ] **Step 5: Commit** — `feat(ui): statistics screen`.

### Task 6: Export, import, clear + wrap-up

**Files:**
- Modify: `src/ui/Stats.svelte`, i18n files, `src/app.css`, `README.md`, `data/LICENSES.md` only if a license note is needed (no: `idb` is ISC, dev-only fake-indexeddb is Apache-2.0; list `idb` under dependencies in README)
- Test: `tests/ui/stats-io.test.ts`

- [ ] **Step 1: Write failing tests** — Export builds a Blob download (`URL.createObjectURL` stubbed) named `geogra-history-YYYY-MM-DD.json` whose content parses with `parseImport`; Import of a valid file (File object fed to the input) adds records and reports "N added, M skipped"; importing the same file again reports 0 added; a corrupt file shows the error and leaves the list unchanged; Clear requires a second confirming click, then empties the history and the screen shows the empty message.
- [ ] **Step 2: Run to verify failure.**
- [ ] **Step 3: Implement** the three actions (file input `accept="application/json"`, result announced in an `aria-live` region; read via `file.text()`).
- [ ] **Step 4: Run whole suite + `npm run lint` + `npm run build:pages`; record main JS gzip size (budget 80 KB).**
- [ ] **Step 5: Manual check at 375 px** with the built-in browser: finish a quiz → Stats shows it; export/import round trip; reload keeps data.
- [ ] **Step 6: Update README** (M4 done, M5 next) **and the Obsidian vault** (`vault/`, see project memory: milestone note, rulings, deferred minors, decisions), commit — `feat(stats): export, import and clear history`.
- [ ] **Step 7: Push only after the user's explicit yes**; then verify CI and the live site.
