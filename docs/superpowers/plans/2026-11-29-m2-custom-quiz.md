# GeoGra M2 — Custom Quiz — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A configuration screen that lets the user build a custom quiz (question types, answer modes mcq/typed/true-false, count, continent/region/subregion + difficulty filters, include-dependencies option, timer total/per-question, immediate/end feedback, sudden-death, typo tolerance), save/load presets (3 built-in + user-saved), and a summary with correction and a country info card.

**Architecture:** Same layering as M1: pure logic in `src/core` (filters, typed-answer matching, answer-mode plugins, session with timers), data pipeline extended with dependencies, thin Svelte UI. Questions still store ids only (language independent, reproducible from `seed`). Default-config quizzes must keep generating exactly what M1 generated (the M1 golden test stays green).

**Tech Stack:** unchanged (Svelte 5, Vite, TypeScript, Vitest + jsdom + @testing-library/svelte, zod in scripts).

**Spec:** `docs/superpowers/specs/2026-11-29-geogra-design.md` (M2 line of the roadmap, data model, typed-answer and timer requirements). Builds on `docs/superpowers/plans/2026-11-29-m1-skeleton-and-basic-quiz.md` (done and deployed).

## Global Constraints

- Everything from the M1 plan still applies: Svelte 5 + Vite + TS; logic in `src/core` has no Svelte/DOM imports; no `Math.random` in `src/core`; no hardcoded user-visible strings (all via `src/i18n` it/en with identical key sets); hash router; base path via `BASE_PATH`/`import.meta.env.BASE_URL`; README/comments/commit messages in English; commit messages end with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Default pool stays the 197 sovereign/recognized entries; dependencies are included only when the filter says so.
- Questions never store translated text (ids, ids-or-text answers only in the session).
- Answer modes: multiple choice with 2–6 options, typed (Levenshtein tolerance configurable, accents/case/aliases normalized), true/false. Typed is not offered for `country-to-flag`.
- Presets live in `localStorage` (key `geogra.presets`, `schemaVersion` 1) behind try/catch; IndexedDB arrives in M4.
- Accessibility: feedback never relies on color alone; every control has a text or aria label; the timer is exposed with `role="timer"` and does not announce every tick.
- No network calls at runtime; `npm run data:fetch` stays manual (it is re-run once in Task 1).
- Pushing to `main` deploys; ask the user before pushing (Task 11).

## M2 decisions (my calls, editable)

- **Sudden death** ("senza errori / a oltranza"): the quiz ends at the first wrong or timed-out answer; `count` is only the cap. Score shown as the streak.
- **De-facto entities** (Western Sahara, Somaliland, Northern Cyprus) stay out of M2 (no flags/maps yet); only dependencies are added.
- **Dependencies:** 45 territories, whitelisted in `data/overrides/dependencies.json` with their sovereign state; uninhabited/no-capital ones (ATA, BVT, HMD, SGS, UMI, ATF, IOT) and ESH are excluded. Difficulty is ranked separately inside the dependency group so sovereign difficulties do not change.
- **Capital questions skip countries whose capital has the same name as the country** (DJI, LUX, MCO, PAN, SGP, SMR, VAT): they are still used for flag questions.
- **Timers:** total timer keeps running during feedback; per-question timer stops when the question is answered and restarts on "next". Expired question = wrong, marked timed-out. Expired total timer ends the quiz; unanswered questions count as wrong.
- **Feedback `end`:** no per-question feedback, auto-advance; correction shown in the summary. Sudden death shows immediate feedback regardless of the setting.
- Region/subregion names stay in the dataset language (English); continents and statuses are translated.

## Review Focus

Failure modes the feature tasks would not otherwise exercise (each pinned by a test in the owning task):

1. Typed answers one edit away from a *different* valid entity (Niger/Nigeria, Iran/Iraq, Austria/Australia, Guinea family), plus article and apostrophe variants ("Avana" for "L'Avana") and ø/ł letters (Task 3).
2. Filters that leave a tiny or empty pool (e.g. Oceania + difficulty 1; nothing selected = no restriction): count and options clamp, start is disabled below 2 countries, no crash on `[]` (Tasks 2, 5, 8).
3. Timer races: answer and expiry at the same moment, a late answer for an already timed-out question, total expiry mid-question, answers after the quiz finished (Task 6, Task 9).
4. Saved presets corrupt, blocked, or from a future schema: fall back to built-ins, never crash, missing fields get defaults (Task 7).
5. Empty/whitespace typed input, pasted text with other case/accents, Enter pressed twice → exactly one recorded answer (Task 9).

---

## File Structure (new/changed)

```
data/overrides/dependencies.json                 # {id: sovereignId} whitelist (45)
scripts/data/{build-dataset,fetch-sources,build}.ts   # dependencies support
src/data/{index,types}.ts                        # getAllCountries/getDependencies, Country.sovereignId
src/core/quiz/{filter,engine,session,settings}.ts
src/core/answers/{typed,modes}.ts
src/core/questions/{types,registry,generate}.ts
src/core/presets.ts                              # built-ins + pure migration
src/storage/presets.ts                           # localStorage load/save/delete
src/ui/{router.svelte.ts,state.svelte.ts,question-text.ts,Config.svelte,Quiz.svelte,Summary.svelte,CountryCard.svelte,Countdown.svelte,Home.svelte}
src/i18n/{it,en}.json
tests/{core,data,ui,storage}/…
```

---

### Task 1: Dependencies in the dataset

**Files:**
- Create: `data/overrides/dependencies.json`
- Modify: `src/data/types.ts`, `src/data/index.ts`, `scripts/data/build-dataset.ts`, `scripts/data/fetch-sources.ts`, `scripts/data/build.ts`, `data/overrides/overrides.json`, `data/DATA_DECISIONS.md`, `data/LICENSES.md` (unchanged text, re-check), `tests/data/world.test.ts`, `tests/data/index.test.ts`, `tests/data/build-dataset.test.ts`
- Generated: `data/sources/*`, `src/data/world.json`, `public/flags/*`

**Interfaces:**
- Produces:
  ```ts
  // types.ts: Country gains `sovereignId?: string` (set iff status === 'dependency')
  // index.ts
  export function getCountries(): readonly Country[];       // UNCHANGED semantics: the 197 default entries (status !== 'dependency')
  export function getDependencies(): readonly Country[];    // the 45 dependencies, sorted by id
  export function getAllCountries(): readonly Country[];    // 242, sorted by id
  export function getCountry(id: string): Country;          // looks in all 242
  ```
  `buildCountries` sources gain `dependencies: Record<string, string>` (id → sovereignId); a country is included when UN member, override status in {observer, partially_recognized}, or listed in `dependencies`.

- [ ] **Step 1: Write the failing tests.** `build-dataset.test.ts`: with a fixture adding `GUM` (mledoze row exists in the M1 fixture) and `dependencies = { GUM: 'USA' }` plus `USA` in the fixture, `GUM` is built with `status: 'dependency'` and `sovereignId: 'USA'`; a dependency whose sovereign is missing from the output throws; dependencies get difficulty from a separate ranking (a sovereign's difficulty is identical with and without dependencies in the input). `world.test.ts` (replace the M1 count assertions): `world.countries` has 242 entries; exactly 197 with status !== 'dependency' and 193 `un_member`; 45 dependencies, each with `sovereignId` pointing to an existing non-dependency id, ≥1 capital with it/en names, an SVG in `public/flags`; spot checks `GRL` → sovereign `DNK`, capital en `Nuuk`; `PRI` → `USA` capital `San Juan`; `HKG` → `CHN`; `FLK` and `GUF` continent `south-america`; `MAC` has a capital (`Macao`, set by override); none of ATA, BVT, HMD, SGS, UMI, ATF, IOT, ESH is present; the M1 pinned primary capitals still hold, and `BEN` → `Porto-Novo`, `MYS` → `Kuala Lumpur`, `PSE` → `Ramallah`, `SWZ` → `Mbabane`, `YEM` → `Sanaa`, `ZAF` → `Pretoria` (these six are now pinned in `overrides.json` so a refetch cannot flip them). `index.test.ts`: `getCountries()` length 197, `getDependencies()` 45, `getAllCountries()` 242, `getCountry('GRL')` resolves, `getCountries()` contains no dependency.
- [ ] **Step 2: Run** `npx vitest run tests/data` → FAIL.
- [ ] **Step 3: Implement.** Write `dependencies.json` with exactly these 45 pairs: ABW:NLD, AIA:GBR, ALA:FIN, ASM:USA, BES:NLD, BLM:FRA, BMU:GBR, CCK:AUS, COK:NZL, CUW:NLD, CXR:AUS, CYM:GBR, FLK:GBR, FRO:DNK, GGY:GBR, GIB:GBR, GLP:FRA, GRL:DNK, GUF:FRA, GUM:USA, HKG:CHN, IMN:GBR, JEY:GBR, MAC:CHN, MAF:FRA, MNP:USA, MSR:GBR, MTQ:FRA, MYT:FRA, NCL:FRA, NFK:AUS, NIU:NZL, PCN:GBR, PRI:USA, PYF:FRA, REU:FRA, SHN:GBR, SJM:NOR, SPM:FRA, SXM:NLD, TCA:GBR, TKL:NZL, VGB:GBR, VIR:USA, WLF:FRA. Extend `fetch-sources.ts` so the Wikidata query also covers these ids (same two-query structure; mind the earlier 504: keep queries small, retry once) and re-run `npm run data:fetch`; inspect for former capitals and null labels like in M1 and fix by override (`MAC` capital Macao; `HKG` capital label if odd; `FLK`/`GUF` continent `south-america`; multi-capital dependencies pick the first). Add the six sovereign capital pins to `overrides.json`. Extend `build.ts`/`build-dataset.ts` as specified, write `src/data/index.ts` accessors, update `DATA_DECISIONS.md` (dependency policy, whitelist rationale, exclusions, separate difficulty ranking) and note flag assets size again.
- [ ] **Step 4: Run** `npm run data:build && npx vitest run` → PASS (the M1 golden tests must still pass: `getCountries()` is unchanged).
- [ ] **Step 5: Commit** `feat(data): add 45 dependencies with sovereign links`.

---

### Task 2: Pool filters

**Files:**
- Create: `src/core/quiz/filter.ts`
- Test: `tests/core/filter.test.ts`

**Interfaces:**
- Consumes: `Country`, `Continent` (Task 1 data).
- Produces:
  ```ts
  export interface PoolFilter {
    continents: Continent[];     // empty = no restriction
    regions: string[];           // empty = no restriction (matches Country.region)
    subregions: string[];        // empty = no restriction (matches Country.subregion)
    difficultyMin: 1|2|3|4|5;
    difficultyMax: 1|2|3|4|5;
    includeDependencies: boolean;
  }
  export const defaultFilter: PoolFilter;     // all empty, 1..5, includeDependencies false
  export function filterPool(countries: readonly Country[], f: PoolFilter): Country[];   // stable order of input
  export function filterOptions(countries: readonly Country[]): {
    continents: Continent[]; regions: { region: string; subregions: string[] }[];       // sorted, from the given countries
  };
  ```
  Continent, region and subregion criteria combine with AND across groups and OR within a group; `difficultyMin > difficultyMax` yields `[]`.

- [ ] **Step 1: Write the failing tests** against `getAllCountries()`: default filter on all countries returns exactly the 197 non-dependencies; `includeDependencies: true` returns 242; `continents: ['europe']` returns only European countries and matches a manual count; `continents: ['europe','oceania']` is the union; `continents: ['europe'], subregions: ['Southern Europe']` returns only Southern Europe countries; difficulty `1..1` returns only difficulty-1 countries (non-empty); `difficultyMin 5, difficultyMax 1` returns `[]`; `{continents:['oceania'], difficultyMin:1, difficultyMax:1}` returns a small list (document its length from the first run in the test, ≥ 1 or the empty case must not throw); order preserved; `filterOptions` returns the six continents and, for Europe, includes subregion `Southern Europe`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** both functions as pure array filters/groupings.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(core): pool filters`.

---

### Task 3: Typed-answer matching

**Files:**
- Create: `src/core/answers/typed.ts`
- Test: `tests/core/typed.test.ts`

**Interfaces:**
- Consumes: `normalize`, `levenshtein` (`src/core/text.ts`), `Country`, `getCountries`.
- Produces:
  ```ts
  export type TypedKind = 'country' | 'capital';
  export type Tolerance = 0 | 1 | 2;
  export function acceptedForms(c: Country, kind: TypedKind): string[];   // normalized, deduplicated
  export function checkTyped(
    input: string, target: Country, kind: TypedKind, tolerance: Tolerance, pool?: readonly Country[],  // default getCountries()
  ): { correct: boolean; exact: boolean };
  ```
  Rules: accepted forms for `country` = it/en names + aliases; for `capital` = every capital's it/en names. Each form also yields an article-free variant (strip a leading `il|lo|la|le|i|gli|l|the|el|al` word; for apostrophe elisions like `L'Avana`, split the apostrophe into a space *before* stripping so `avana` is accepted). Exact match on any normalized form → correct. Else if `tolerance > 0`: allowed distance = `min(tolerance, floor(length / 4))` (inputs shorter than 4 chars get 0); correct only when some accepted form of the target is within the allowed distance **and** no accepted form of any *other* pool country (same kind) is within distance ≤ the best target distance (ambiguity rejection). Empty/whitespace input is never correct.

- [ ] **Step 1: Write the failing tests** (names and values):
  - exact: `'italia'` for ITA country; `'ITALIA'`, `'  Italia '` accepted; `'Italy'` accepted (en); capital `'Roma'`/`'Rome'` for ITA.
  - aliases: `'Birmania'`, `'Myanmar'`, `'Burma'` for MMR; `"Cote d'Ivoire"`, `'Costa d Avorio'`, `'ivory coast'` for CIV.
  - articles/apostrophes: capital `'Avana'` and `"L'Avana"` for CUB; `'Cairo'` and `'Il Cairo'` for EGY; `'Hague'`/n/a skipped.
  - special letters: capital `'Kobenhavn'` and `'Copenaghen'` for DNK; `'Lodz'`-style via `normalize` (covered by M1) — assert `checkTyped('Reykjavik', ISL, 'capital', 0)` is correct (source label `Reykjavík`).
  - typos: tolerance 1: `'Frencia'`... use `'Francea'` for FRA accepted (distance 1), tolerance 0 rejects it; `'Germnia'` for DEU accepted at tolerance 1; length rule: a 3-letter target typo (`'Cua'` for CUB is not valid; use `'Ira'` for IRN at tolerance 2) is rejected because inputs under 4 chars get distance 0.
  - **ambiguity rejection:** `checkTyped('Niger', NGA, 'country', 2)` is NOT correct (exact form of NER); `'Nigeria'` for NER not correct; `'Iran'` for IRQ not correct and `'Irak'`-style near typos only accepted for the right target (`'Iraq'` for IRQ correct); `'Austria'` for AUS not correct and `'Australia'` for AUT not correct; `'Guinea Bisau'` for GNB accepted at tolerance 1 (nearest other entity `Guinea` is farther), `'Guinea'` for GNB not correct, `'Guinea Equatoriale'` for GNQ correct; `'Sudan'` for SSD not correct.
  - rejects empty and whitespace-only input; very long input (2000 chars) returns `correct: false` without throwing.
  - `exact` is true only for exact-form matches.
- [ ] **Step 2: Run** `npx vitest run tests/core/typed.test.ts` → FAIL.
- [ ] **Step 3: Implement** per the rules above (compute forms lazily and cache per `(countryId, kind)`; ambiguity check iterates the pool once).
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(core): typed answer matching with tolerance and ambiguity rejection`.

---

### Task 4: Answer modes, question model, validation

**Files:**
- Create: `src/core/answers/modes.ts`, `src/core/quiz/settings.ts`
- Modify: `src/core/questions/types.ts`, `src/core/questions/registry.ts`, `tests/core/questions.test.ts` (eligibility assertion)
- Test: `tests/core/modes.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces:
  ```ts
  // questions/types.ts
  export type AnswerModeId = 'mcq' | 'typed' | 'boolean';
  // Question gains: mode: AnswerModeId; candidateId?: string; expected?: boolean   (boolean mode only; typed/boolean have optionIds = [])
  // modes.ts
  export function compatibleModes(typeId: QuestionTypeId): AnswerModeId[];
  // capital-of, country-of-capital, flag-to-country: ['mcq','typed','boolean']; country-to-flag: ['mcq','boolean']
  export function validateAnswer(q: Question, given: string, opts: { typoTolerance: Tolerance }): boolean;
  // mcq: given === q.correctId; boolean: given 'true'|'false' → (given === 'true') === q.expected; typed: checkTyped(given, getCountry(q.correctId), kindOf(q), tolerance)
  // settings.ts
  export interface TimerSetting { mode: 'off' | 'total' | 'perQuestion'; seconds: number }
  export interface QuizSettings {
    typeIds: QuestionTypeId[]; answerModes: AnswerModeId[]; count: number | 'all'; optionCount: number; // 2..6
    filter: PoolFilter; timer: TimerSetting; feedback: 'immediate' | 'end'; suddenDeath: boolean; typoTolerance: Tolerance;
  }
  export const defaultSettings: QuizSettings;   // all four types, ['mcq'], count 10, optionCount 4, defaultFilter, timer off/30s, immediate, false, tolerance 1
  export function normalizeSettings(raw: unknown): QuizSettings;  // clamps/defaults any partial/invalid input (optionCount 2..6, seconds 5..600, count ≥1 or 'all', unknown ids dropped, empty typeIds/answerModes → defaults)
  ```
  `QuizConfig` (engine) becomes `QuizSettings & { seed: string }`.
  Eligibility: `capital-of` and `country-of-capital` `eligible(c)` is false when the normalized primary capital name equals the normalized country name in **both** locales (DJI, LUX, MCO, PAN, SGP, SMR, VAT).

- [ ] **Step 1: Write the failing tests:** `compatibleModes` values above; `validateAnswer` for each mode with literal questions (mcq correct/incorrect id; boolean `expected: true` with `'true'` correct and `'false'` incorrect, garbage like `'maybe'` incorrect; typed `'Roma'` correct for a `capital-of` ITA question at tolerance 1, `''` incorrect); `normalizeSettings({})` deep-equals `defaultSettings`; `normalizeSettings({optionCount: 99, timer:{mode:'total',seconds:1}, typeIds:['nope']})` → optionCount 6, seconds 5, typeIds default; the 7 same-name countries are ineligible for both capital types and eligible for flag types; update the M1 assertion "every type is eligible for every real country" to "every real country is eligible for every type except those 7 for the capital types".
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the modules; extend `Question` (existing M1 generator sets `mode: 'mcq'`).
- [ ] **Step 4: Run** `npm test` → PASS (M1 tests adapted only as stated).
- [ ] **Step 5: Commit** `feat(core): answer modes, settings, validation`.

---

### Task 5: Generators for typed/boolean and engine upgrade

**Files:**
- Modify: `src/core/questions/generate.ts`, `src/core/quiz/engine.ts`
- Test: `tests/core/quiz.test.ts` (extend), `tests/core/questions.test.ts` (extend)

**Interfaces:**
- Consumes: Tasks 2, 4.
- Produces:
  ```ts
  export function generateQuestion(type: QuestionType, subject: Country, pool: readonly Country[], optionCount: number, rng: Rng, mode?: AnswerModeId): Omit<Question,'id'>;  // mode default 'mcq'
  export function buildQuiz(config: QuizConfig, countries?: readonly Country[]): Question[];  // default countries = getAllCountries(); pool = filterPool(countries, config.filter)
  ```
  Behaviour: `mcq` unchanged. `typed`: `optionIds: []`, `mode: 'typed'`. `boolean`: `optionIds: []`, `candidateId` = subject with probability ½ (`rng.next() < 0.5`), else a plausible distractor from `pickDistractors(subject, pool, 1, optionKind, rng)` (falls back to the subject if none); `expected = candidateId === subject.id`. Engine: effective count = `count === 'all' ? pool.length : min(count, pool.length)`; subjects drawn exactly as in M1; per subject the type is picked among `typeIds` that are eligible **and** have a compatible mode in `answerModes` (rng only consumed when more than one candidate type, as in M1); the mode is picked among `answerModes ∩ compatibleModes(type)` and consumes rng **only when more than one mode remains**, so default settings (`['mcq']`) reproduce M1 exactly. `[]` when the pool, types or modes leave nothing.

- [ ] **Step 1: Write the failing tests:** the M1 golden test (`seed 'geogra'`, count 10, four types, default settings) still yields first question `0:country-of-capital:FJI` (adapt the config object to the new shape using `defaultSettings`); typed question has `optionIds: []` and mode `typed`; typed never produced for `country-to-flag` even when only that type is selected with modes `['typed','mcq']` (all become mcq); boolean question: `candidateId` ∈ pool, `expected === (candidateId === subjectId)`, over 200 seeds both `true` and `false` occur and false candidates share the subject's subregion in most cases (≥ 80%); mixed modes `['mcq','typed','boolean']` produce all three over 60 questions with a fixed seed; a filter `{continents:['europe']}` yields only European subjects and options; `count: 'all'` returns pool size; `count: 500` clamps; a filter that leaves 1 country returns 1 question with options clamped to 1 (no crash); empty pool → `[]`; `includeDependencies: true` can produce dependency subjects (e.g. `GRL`) while the default never does; same config → deep-equal questions.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** as specified.
- [ ] **Step 4: Run** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat(core): typed/boolean generation and filtered engine`.

---

### Task 6: Session — timers, sudden death, timeouts

**Files:**
- Modify: `src/core/quiz/session.ts`
- Test: `tests/core/session.test.ts` (new), `tests/core/quiz.test.ts` (adapt M1 session tests)

**Interfaces:**
- Consumes: `validateAnswer` (Task 4), `QuizConfig`.
- Produces:
  ```ts
  export interface AnswerRecord { questionId: string; given: string | null; correct: boolean; ms: number; timedOut: boolean }
  // QuizSession gains: questionStartedAt: number
  export function createSession(config: QuizConfig, questions: Question[], now: number): QuizSession;  // questionStartedAt = now
  export function startQuestion(s: QuizSession, now: number): QuizSession;                              // sets questionStartedAt
  export function submitAnswer(s: QuizSession, given: string, ms: number, questionId: string): QuizSession;
  // validates with config.typoTolerance; IGNORED (returns s unchanged) when questionId is not the current question or the quiz is finished
  export function submitTimeout(s: QuizSession, questionId: string): QuizSession;                       // given null, correct false, timedOut true, ms = per-question limit; same ignore rules
  export function expireTotal(s: QuizSession): QuizSession;                                             // records every remaining question as timedOut (ms 0)
  export function remainingMs(s: QuizSession, now: number): number | null;                              // null when timer off; total: startedAt+sec*1000-now; perQuestion: questionStartedAt+sec*1000-now; never < 0
  export function isFinished(s: QuizSession): boolean;                                                  // all answered OR (suddenDeath && last answer incorrect)
  export function score(s: QuizSession): { correct: number; total: number };                            // total = answers.length when suddenDeath else questions.length
  ```
  M1's `chosenId` becomes `given`; `submitAnswer` now takes the `questionId` guard (M1 UI/tests adapt in this task's commit; the UI is rewired in Task 9).

- [ ] **Step 1: Write the failing tests:** correct/incorrect for each mode with a built quiz; `submitAnswer` with a stale `questionId` returns the same session object; a late `submitAnswer` for a question already closed by `submitTimeout` is ignored (**timer race**); `submitTimeout` marks `given: null`, `timedOut: true`, `correct: false`; `expireTotal` mid-quiz fills the remaining questions as timed out, `isFinished` true, `score` counts them wrong; answers after finish are ignored (no throw); sudden death: first wrong answer finishes the quiz, `score.total === answers.length`, correct answers keep it going; timeout also ends a sudden-death quiz; `remainingMs` — off → `null`; total 60s: at `startedAt + 15000` → 45000, at `+61000` → 0; perQuestion 20s uses `questionStartedAt` and resets after `startQuestion`; sessions remain immutable.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the pure functions (no `Date.now()` inside core).
- [ ] **Step 4: Run** `npm test` → PASS after adapting the M1 UI call sites minimally (`chosenId`→`given`, `submitAnswer` arguments) so the suite compiles; full UI behaviour changes arrive in Task 9.
- [ ] **Step 5: Commit** `feat(core): session timers, sudden death, race-safe answers`.

---

### Task 7: Presets and storage

**Files:**
- Create: `src/core/presets.ts`, `src/storage/presets.ts`
- Test: `tests/core/presets.test.ts`, `tests/storage/presets.test.ts`

**Interfaces:**
- Consumes: `QuizSettings`, `normalizeSettings` (Task 4).
- Produces:
  ```ts
  export interface Preset { id: string; builtIn: boolean; nameKey?: string; name?: string; settings: QuizSettings }
  export const builtInPresets: Preset[];      // ids 'europe-capitals' (nameKey 'preset.europeCapitals'), 'africa-flags' ('preset.africaFlags'), 'world-challenge' ('preset.worldChallenge')
  export function migratePresets(raw: unknown): Preset[];   // pure; accepts {schemaVersion:1, presets:[…]}; anything else → []; invalid entries dropped; each settings passed through normalizeSettings
  // storage/presets.ts (never throws)
  export function loadSavedPresets(): Preset[];
  export function savePreset(name: string, settings: QuizSettings): Preset[];   // returns the new saved list; trims name, rejects empty (returns current list), id = `user-${counter/time based}`
  export function deletePreset(id: string): Preset[];
  ```
  Built-in definitions: `europe-capitals` = types capital-of + country-of-capital, modes mcq, `filter.continents ['europe']`, count 10. `africa-flags` = flag-to-country + country-to-flag, mcq, continents africa, count 10. `world-challenge` = all four types, modes mcq + typed, count 20, timer perQuestion 20s, whole world.

- [ ] **Step 1: Write the failing tests:** each built-in passes `normalizeSettings` unchanged (idempotent) and, via `buildQuiz`, yields exactly `count` questions of the right continent; `migratePresets(null)`, `'x'`, `{schemaVersion: 99, presets: []}`, `{schemaVersion:1, presets:'oops'}` → `[]`; entries missing fields are dropped or filled with defaults (a preset saved before a future field existed gets defaults); storage: save → load round-trip; saved names trimmed, empty name ignored; delete removes only that id; **corrupt JSON** in `localStorage['geogra.presets']` → `[]`; **blocked storage** (getItem/setItem throw) → load returns `[]`, save/delete do not throw and return the in-memory result without persisting; unknown future `schemaVersion` is ignored (and not overwritten until the user saves again).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the pure migration and the storage wrapper (JSON `{schemaVersion:1, presets:[{id,name,settings}]}`).
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: presets (built-in + saved) with versioned storage`.

---

### Task 8: Router and Config screen

**Files:**
- Create: `src/ui/Config.svelte`
- Modify: `src/ui/router.svelte.ts` (path `'/config'`), `src/App.svelte`, `src/ui/Home.svelte` (button `home.custom`), `src/ui/state.svelte.ts`, `src/i18n/{it,en}.json`, `src/app.css`
- Test: `tests/ui/config.test.ts`

**Interfaces:**
- Consumes: Tasks 2, 4, 5, 7.
- Produces:
  ```ts
  // router: type Path = '/' | '/config' | '/quiz' | '/summary'
  // state.svelte.ts
  export const settingsState: { current: QuizSettings };               // $state, initial defaultSettings
  export function startQuizWith(settings: QuizSettings, seed?: string): boolean;   // false (stays put) when buildQuiz returns []
  export function startQuiz(kind: 'capitals'|'flags'|'mixed', seed?: string): void; // as M1, via startQuizWith with default settings of that kind
  ```
  Config screen controls (all labeled, keyboard operable, mobile-first): question types (checkbox group), answer modes (checkbox group), count (number input + "all" checkbox), option count 2–6 (only visible when `mcq` selected), continents / regions / subregions multi-checkbox groups (regions/subregions derived from `filterOptions`, narrowed by selected continents), difficulty min/max selects, include-dependencies checkbox, timer mode radio + seconds input, feedback radio, sudden-death checkbox, typo tolerance select (only visible when `typed` selected), a live line `config.poolSize` ("{n} paesi / countries") from `filterPool`, preset select (built-in + saved) with "load", "save current as…" (name input) and "delete" for saved ones, and a Start button disabled while no type, no mode, or pool < 2.

- [ ] **Step 1: Write the failing tests** (jsdom): Home shows a `home.custom` button that navigates to `#/config`; Config renders the default settings (10 questions, four types, mcq) and a pool-size line equal to `filterPool(getAllCountries(), defaultFilter).length` (197); checking Europe changes the line to the European count; checking include-dependencies raises the count; unchecking every type disables Start; selecting a filter that leaves < 2 countries (Oceania + difficulty 1..1 if that yields < 2, otherwise Oceania + subregion with 1 member) disables Start and does not crash; loading `europe-capitals` sets the types, continent and count fields; saving a preset named `  Mio  ` stores `Mio` and it appears in the preset select after re-render and after a fresh mount (persisted); deleting it removes it; with `localStorage` blocked the screen still renders and saving does not throw; Start launches a session whose `config` equals the form settings (`app.session.config.typeIds`, `filter.continents`, `count`) and navigates to `#/quiz`; typo tolerance control only shows when `typed` is selected; option count only when `mcq` is selected; `#/config` is reachable by deep link and the guards still redirect `#/quiz`/`#/summary` without a session; i18n key parity holds.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the route, state and component; add all `config.*`, `preset.*`, `continent.*` (six continents), `home.custom` keys in both languages.
- [ ] **Step 4: Run** `npm test` and `npm run lint` → PASS.
- [ ] **Step 5: Commit** `feat(ui): custom quiz configuration screen with presets`.

---

### Task 9: Quiz screen — typed, true/false, timers, feedback modes

**Files:**
- Create: `src/ui/Countdown.svelte`, `src/ui/question-text.ts`
- Modify: `src/ui/Quiz.svelte`, `src/ui/state.svelte.ts` (`answer`, `timeoutCurrent`, `expire`, `advance`), `src/i18n/{it,en}.json`, `src/app.css`
- Test: `tests/ui/quiz-modes.test.ts`, adapt `tests/ui/flow.test.ts`

**Interfaces:**
- Consumes: Task 6 session API, Task 5 questions.
- Produces:
  ```ts
  // question-text.ts (shared with Summary)
  export function promptText(q: Question, locale: Locale): string;       // mcq/typed prompt as in M1; boolean statement per type (see below)
  export function promptFlagId(q: Question): string | null;              // flag to show with the prompt: flag-to-country → subject (typed/mcq), boolean flag-to-country → subject, boolean country-to-flag → candidate
  export function correctAnswerText(q: Question, locale: Locale): string;
  ```
  Boolean statements (it / en): capital-of `La capitale di {country} è {capital}?` / `The capital of {country} is {capital}?` (country = subject, capital = candidate's); country-of-capital `{capital} è la capitale di {country}?` / `Is {capital} the capital of {country}?` (capital = subject's, country = candidate); flag-to-country (flag of subject shown) `Questa è la bandiera di {country}?` / `Is this the flag of {country}?` (country = candidate); country-to-flag (flag of candidate shown) same text with country = subject.
  Quiz screen behaviours: mcq as M1; typed = a labeled text input (`autocomplete="off"`, `autocapitalize="off"`, `spellcheck="false"`) in a `<form>`, "Answer" submits (disabled while the trimmed input is empty), "Don't know" submits `''`; boolean = two buttons `quiz.true` / `quiz.false` with `data-option-id="true"|"false"`; `Countdown` renders `role="timer"` showing `m:ss` (updated every 250 ms, not an aria-live region) for the active timer; per-question expiry calls `timeoutCurrent`; total expiry calls `expire` and navigates to `#/summary`; feedback `immediate` as M1 (typed wrong shows the correct answer; timed out shows `quiz.timeUp`); feedback `end` and not sudden death → no feedback, auto-advance, status region says `quiz.recorded`; sudden death forces immediate feedback and, after a wrong/timed-out answer, the button reads `quiz.finish` and leads to the summary.

- [ ] **Step 1: Write the failing tests** (jsdom, `vi.useFakeTimers()` + `vi.setSystemTime`): typed correct answer with different case/accents (`'  roma '` for ITA capital) records `correct`; typed wrong shows the correct answer text; whitespace-only input keeps the submit button disabled and Enter does nothing; **Enter pressed twice** records exactly one answer; "Don't know" records `given ''` and wrong; boolean true/false buttons record per `expected`; per-question timer 20s: advancing fake time by 20 000 ms records a timed-out wrong answer, feedback shows `quiz.timeUp`, and a click on an option **after** expiry does not add a second record; answering at 19 900 ms then letting the timer fire at 20 000 ms records only the answer (**race**); total timer 30s expiring mid-quiz navigates to `#/summary` with remaining questions counted wrong; the `role="timer"` element exists only when a timer is on and is not `aria-live`; feedback `end`: no `role="status"` correctness text appears and the next question shows immediately, summary still lists corrections; sudden death: first wrong answer shows feedback then Finish → summary with streak score; language switch mid-typed-quiz keeps the question and re-renders the prompt; M1 flow tests adapted to the new session API still pass.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the components; timers use `setInterval` inside `$effect` with cleanup; time comes from `Date.now()` in the UI layer only, passed into the pure session functions.
- [ ] **Step 4: Run** `npm test` and `npm run lint` → PASS.
- [ ] **Step 5: Commit** `feat(ui): typed, true/false, timers and feedback modes in the quiz screen`.

---

### Task 10: Summary with correction, country card, polish

**Files:**
- Create: `src/ui/CountryCard.svelte`
- Modify: `src/ui/Summary.svelte`, `src/ui/Quiz.svelte` + `src/ui/Summary.svelte` (focus on mount), `index.html`/`src/main.ts` (`document.title` from i18n), `src/i18n/{it,en}.json`, `src/app.css`
- Test: `tests/ui/summary.test.ts`

**Interfaces:**
- Consumes: Task 9 helpers (`promptText`, `correctAnswerText`).
- Produces: `CountryCard` props `{ id: string; onclose: () => void }` rendered as a modal `<dialog>` (focus moves into it, Esc closes, focus returns to the opener) showing flag, name in the current language (and the other language), capitals, continent (translated), region/subregion, population (`Intl.NumberFormat(locale)`), area in km², status note (`status.*` keys; for dependencies `card.dependencyOf` with the sovereign's name).
  Summary: score line (streak wording for sudden death), then **every** answered/unanswered question as a row with ✓/✗/⏱ text marks (not color only), the prompt (`promptText`), "your answer" (typed text, option label, true/false, or `summary.noAnswer` when timed out/empty) and "correct answer"; each row has a button `summary.countryCard` opening the card; the `": "` separators move into i18n strings; `summary.noMistakes` kept when all correct.

- [ ] **Step 1: Write the failing tests:** all 10 rows appear (not only mistakes) with marks `✓`/`✗`/`⏱`; a typed wrong answer row shows the typed text and the correct answer; a timed-out row shows `summary.noAnswer`; the row heading is the **prompt**, not the answer (a `country-of-capital` mistake does not print the answer country as its title); clicking the card button opens a dialog containing the country's it and en names, capital, a formatted population, and for `GRL` (dependencies on) the sovereign `Danimarca`; closing returns focus to the button; Esc closes; sudden-death summary shows the streak; `document.title` follows the language; focus lands on the main heading on entering Quiz and Summary; i18n parity.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** (use native `<dialog>` + `showModal()`; jsdom needs a small polyfill in the test setup only if `showModal` is missing).
- [ ] **Step 4: Run** `npm test` and `npm run lint` → PASS.
- [ ] **Step 5: Commit** `feat(ui): full correction summary and country card`.

---

### Task 11: Wrap-up, CI tweak, deploy, acceptance

**Files:**
- Modify: `README.md` (M2 status), `.github/workflows/ci.yml` (concurrency), `data/DATA_DECISIONS.md` if needed

- [ ] **Step 1: CI tweak.** Change the workflow concurrency to `cancel-in-progress: ${{ github.event_name == 'pull_request' }}` so a Pages deploy is never cancelled mid-flight.
- [ ] **Step 2: Full local verification:** `npm run lint && npm test && npm run build:pages`; then `npm run preview:pages` and walk through in the browser pane at 375px: custom quiz (Europe, capitals, typed, tolerance 1), a timed quiz (per-question 5s, let it expire), a true/false quiz, sudden death, saving and reloading a preset, the summary and a country card (also dark mode). Stop the preview server afterwards.
- [ ] **Step 3: Ask the user** for permission to push, then push `main`; wait for CI + deploy with the same public-API polling as M1.
- [ ] **Step 4: Verify the live site** at `https://solforio.github.io/geogra/`: `#/config` loads, flags for a dependency (e.g. `GRL`) load from `/geogra/flags/GRL.svg`, a preset survives a reload, no console errors.
- [ ] **Step 5: Update README** (M2 done, M3 next), commit `docs: M2 status`, push.
- [ ] **Step 6: Acceptance checklist (all true):** CI green; 242-entry dataset validated with the 197-country default pool unchanged and the M1 golden test unchanged; all three answer modes playable; filters (continent/region/subregion/difficulty/dependencies) work and show the pool size; timers (total, per-question) and sudden death behave as specified; presets save/load/delete incl. blocked/corrupt storage; summary shows full correction and the country card; Review Focus tests all present and green.

---

## Self-Review Notes

- **Spec coverage (M2 + deferred M1 items):** custom quiz screen ✔ T8; timer total/per-question ✔ T6/T9; feedback immediate/end ✔ T9; sudden death ✔ T6/T9; presets ready + saved ✔ T7/T8; typed answers with normalization/aliases/Levenshtein ✔ T3; true/false ✔ T4/T5/T9; filters incl. multi continent/region/subregion + difficulty ✔ T2/T8; include-dependencies option ✔ T1/T2/T8; summary with correction + country card ✔ T10; M1 deferred minors folded in: summary heading, focus on entry, i18n colon/title, same-name capitals, empty-quiz crash (T5/T8 guard), CI concurrency, pinned primary capitals ✔. Not in M2 (per roadmap): maps/click-on-map/border shape (M3), statistics/IndexedDB (M4), SRS (M5), challenges (M6), PWA (M7), matching/drag answer mode (later), de-facto entities.
- **Type consistency:** `QuizSettings`, `QuizConfig = QuizSettings & {seed}`, `PoolFilter`, `AnswerModeId`, `Tolerance`, `AnswerRecord.given`, `submitAnswer(s, given, ms, questionId)` are defined once (T2/T4/T6) and reused by name.
- **Risk notes:** Task 1 re-runs the Wikidata fetch (504s and null labels happened in M1; the plan keeps queries small and fixes by override); the M1 golden test is the canary for accidental RNG-sequence changes in Task 5.
