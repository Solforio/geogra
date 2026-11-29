# GeoGra M1 — Skeleton, Data, CI/Deploy, Basic Quiz — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A deployed, mobile-first Svelte app on GitHub Pages where the user can play 10-question multiple-choice quizzes on capitals and flags (country↔capital, flag↔country) in Italian or English, backed by a committed, validated dataset of the 197 default countries.

**Architecture:** Pure, framework-free logic in `src/core` (seedable RNG, text normalization, question generation, quiz session) tested with Vitest; a data pipeline (`scripts/data`) that fetches sources manually into committed snapshots and builds a committed `src/data/world.json`; a thin Svelte 5 UI with a hash router. Questions store only country IDs (never translated text) so they are language-independent and reproducible from a seed. CI (lint + test + build + deploy) is added right after the scaffold so base-path bugs surface in M1.

**Tech Stack:** Svelte 5, Vite, TypeScript, Vitest (+ jsdom, @testing-library/svelte), ESLint, Prettier, tsx (scripts), zod (pipeline validation only), flag-icons (devDependency, MIT), GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-11-29-geogra-design.md` (M1 section of the roadmap, plus data model and data pipeline sections).

## Global Constraints

- Stack: Svelte 5 + Vite + TypeScript; Vitest for tests; logic in `src/core` has no Svelte or DOM imports.
- Repo: `https://github.com/Solforio/geogra`, published as a project page; base path comes from env var `BASE_PATH` (default `/`), used in Vite `base`; asset URLs use `import.meta.env.BASE_URL`.
- Router is hash-based (`#/…`); no server-side route handling.
- No `Math.random` anywhere in `src/core` (ESLint rule); all randomness through `core/rng`.
- No hardcoded user-visible strings: every UI string goes through i18n; default locale `it`, alternative `en`; adding a language = adding a JSON file.
- README, code comments, docs, commit messages in English; app content in it/en.
- Country `id` = ISO 3166-1 alpha-3 (Kosovo uses `XKX`); stable forever.
- Default pool = 193 UN members + Vatican (`VAT`) + Palestine (`PSE`) + Taiwan (`TWN`) + Kosovo (`XKX`) = **197** entries. Dependencies and de-facto entities are NOT in the M1 dataset (they arrive in M2 with the include-dependencies toggle).
- No external API calls at runtime; the CI never fetches data; `npm run data:fetch` is manual and its output is committed.
- Data sources and licenses are recorded in `data/LICENSES.md`; contested cases in `data/DATA_DECISIONS.md`.
- Never send personal details (name, email) in network requests from scripts; use a generic User-Agent such as `geogra-data-pipeline`.
- Every commit message ends with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- First push to the remote and enabling Pages are outward-facing: ask the user before doing them (Task 2 and Task 12).

## Review Focus

Failure modes the spec implies but the feature tasks would not otherwise exercise (each is pinned by a test in the owning task):

1. Requested question count larger than the eligible pool → clamp, no duplicate subjects (Task 10).
2. Fewer distractors available in the subject's subregion/continent than `optionCount - 1` → widen to the whole pool, never duplicate options or share labels (Task 9).
3. Switching language mid-quiz → questions and answers unchanged, only labels re-render (Task 9 serialization test, Task 8).
4. `localStorage` unavailable/throwing (private mode, blocked site data) → app still renders, locale falls back to `it` (Task 8).
5. Reloading or deep-linking `#/quiz` or `#/summary` with no active session → redirect to `#/` instead of a blank/crashed screen (Task 11).

---

## File Structure

```
.github/workflows/ci.yml
.nvmrc  .gitignore  .prettierrc  eslint.config.js  tsconfig.json  vite.config.ts  vitest.config.ts  package.json  index.html
README.md
data/
  sources/mledoze-countries.json  sources/wikidata-countries.json     (committed snapshots)
  overrides/overrides.json  overrides/aliases.json
  LICENSES.md  DATA_DECISIONS.md
scripts/data/
  fetch-sources.ts      # network, manual
  build-dataset.ts      # pure functions: buildCountries, assignDifficulty, datasetHash
  build.ts              # CLI: reads snapshots, writes src/data/world.json + public/flags
public/flags/{id}.svg
src/
  main.ts  App.svelte  app.css
  core/rng.ts  core/text.ts
  core/questions/{types.ts,registry.ts,distractors.ts,generate.ts}
  core/quiz/{engine.ts,session.ts}
  data/{types.ts,world.json,index.ts}
  i18n/{it.json,en.json,index.ts,locale.svelte.ts}
  ui/{router.svelte.ts,state.svelte.ts,flag.ts,Home.svelte,Quiz.svelte,Summary.svelte,Flag.svelte}
tests/
  fixtures/{mledoze.sample.json,wikidata.sample.json}
  core/*.test.ts  data/*.test.ts  i18n/*.test.ts  ui/*.test.ts
```

---

### Task 1: Scaffold, tooling and base path

**Files:**
- Create: `package.json`, `.nvmrc` (`22`), `.gitignore`, `.prettierrc`, `eslint.config.js`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/main.ts`, `src/App.svelte`, `src/app.css`, `tests/core/smoke.test.ts`

**Interfaces:**
- Produces: npm scripts `dev`, `build`, `preview`, `build:pages` (`cross-env BASE_PATH=/geogra/ vite build`), `preview:pages` (`cross-env BASE_PATH=/geogra/ vite preview`), `lint`, `format`, `test`, `data:fetch`, `data:build`; Vite `base` = `process.env.BASE_PATH ?? '/'`; ESLint rule forbidding `Math.random` in `src/core/**`; Vitest configured for Svelte 5 runes and component mounting.
- **Windows note:** never pass `BASE_PATH=/geogra/` inline from Git Bash (MSYS rewrites path-like env values into `C:/Program Files/Git/geogra/`) and inline `VAR=x cmd` does not work in PowerShell. Local verification always uses `build:pages` / `preview:pages` (cross-env). Only the Linux CI uses the inline form.

- [ ] **Step 1: Write the failing tests** — `tests/core/smoke.test.ts` asserts `1 + 1 === 2` (proves the runner is wired); `tests/core/base.test.ts` `base path is read from BASE_PATH` imports the Vite config factory and asserts `config.base === '/geogra/'` when `process.env.BASE_PATH = '/geogra/'` and `'/'` when unset; `tests/ui/mount.test.ts` mounts a trivial `tests/ui/Hello.svelte` (renders `<p>hi</p>` using a `$state` rune) with `@testing-library/svelte` and asserts the text is in the document (proves runes + jsdom + browser conditions work before Tasks 8 and 11 depend on them).
- [ ] **Step 2: Run** `npx vitest run` → FAIL (no config yet).
- [ ] **Step 3: Scaffold without `npm create vite`** (the folder is non-empty because `docs/` exists, so the CLI would prompt/hang): generate the template into a scratch subfolder (`npm create vite@latest <scratch>/tmp -- --template svelte-ts` in the scratchpad directory) and copy only the files you need, or write the config files directly; do not carry over `vite.svg`, `src/lib/Counter.svelte`, or the template README. Use Svelte 5. Add dev deps: vitest, jsdom, @testing-library/svelte, @sveltejs/vite-plugin-svelte, eslint + typescript-eslint + eslint-plugin-svelte, prettier + prettier-plugin-svelte, tsx, zod, flag-icons, cross-env. `vitest.config.ts`: svelte plugin, `resolve.conditions: ['browser']`, `environment: 'node'` by default with `environmentMatchGlobs`/per-file `// @vitest-environment jsdom` (or `test.projects`) so `tests/ui/**` and `tests/i18n/**` run in jsdom. Export `defineConfig(() => ({ base: process.env.BASE_PATH ?? '/', … }))` from `vite.config.ts` so the base test can call it. In `eslint.config.js` add `no-restricted-properties` for `Math.random` scoped to `src/core/**`. `App.svelte` renders only a placeholder `<h1>GeoGra</h1>` for now (replaced in Task 11).
- [ ] **Step 4: Verify** `npm run lint`, `npm test`, and `npm run build:pages` all succeed, and `dist/index.html` references `/geogra/assets/…`. Expected: PASS, and the asset paths start with `/geogra/` (not a `C:/…` path).
- [ ] **Step 5: Create the local repo and commit** — `git init -b main`, add remote `https://github.com/Solforio/geogra.git` (do not push yet), `git add -A && git commit -m "chore: scaffold Svelte 5 + Vite + TS with Vitest, ESLint, base path"`.

---

### Task 2: CI and GitHub Pages deploy (with README skeleton)

**Files:**
- Create: `.github/workflows/ci.yml`, `README.md`

**Interfaces:**
- Consumes: scripts from Task 1.
- Produces: workflow with job `check` (checkout@v4, setup-node@v4 using `.nvmrc` and npm cache, `npm ci`, `npm run lint`, `npm test`, `BASE_PATH=/${{ github.event.repository.name }}/ npm run build`) on push to `main` and on pull requests; job `deploy` (main only, `needs: check`, permissions `pages: write`, `id-token: write`, environment `github-pages`) using `actions/upload-pages-artifact@v3` on `dist` and `actions/deploy-pages@v4`.

- [ ] **Step 1: Write `.github/workflows/ci.yml`** as specified above; `check` also uploads the Pages artifact only when on `main`. Before pinning, look up the current major of each action (`gh api repos/actions/checkout/releases/latest --jq .tag_name`, same for `setup-node`, `upload-pages-artifact`, `deploy-pages`) and use those; the versions named above are from memory and old Pages action majors have been hard-deprecated before.
- [ ] **Step 2: Write `README.md`** in English: what GeoGra is, scripts table, how base path/`BASE_PATH` works, how to run `data:fetch`/`data:build`, deployment note ("Settings → Pages → Source: GitHub Actions").
- [ ] **Step 3: Validate the workflow locally** with `npx --yes action-validator .github/workflows/ci.yml` (or `actionlint` if available). Expected: no errors.
- [ ] **Step 4: Commit** `ci: add lint/test/build/deploy workflow for GitHub Pages`.
- [ ] **Step 5: Ask the user** for permission to push `main` and to set Pages source to "GitHub Actions" (they must do the settings change in the repo UI). Push only after a yes; then confirm the `check` job is green with `gh run watch` (or in the Actions tab). The `deploy` job will succeed only once Pages is enabled.

---

### Task 3: Seedable RNG

**Files:**
- Create: `src/core/rng.ts`
- Test: `tests/core/rng.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface Rng {
    next(): number;                                 // [0, 1)
    int(maxExclusive: number): number;              // 0 ≤ n < maxExclusive
    pick<T>(items: readonly T[]): T;
    shuffle<T>(items: readonly T[]): T[];           // new array, Fisher–Yates
  }
  export function createRng(seed: string | number): Rng;
  ```

- [ ] **Step 1: Write the failing tests:** (a) same seed → identical first 10 `next()` values; (b) different seeds → different sequences; (c) `int(n)` always in range over 1000 draws for n = 1, 2, 197; (d) `shuffle` returns a permutation, does not mutate input, and is reproducible for a seed; (e) `pick([])` throws; (f) **golden test**: the first 5 values of `createRng('geogra').int(1000)` equal a hard-coded array (record it once after step 3; it pins determinism forever, because shared challenge links depend on it).
- [ ] **Step 2: Run** `npx vitest run tests/core/rng.test.ts` → FAIL.
- [ ] **Step 3: Implement** `createRng` in `src/core/rng.ts`: hash string seeds to a 32-bit state (xmur3), generate with mulberry32.
- [ ] **Step 4: Run** → PASS; paste the observed golden values into the test and re-run.
- [ ] **Step 5: Commit** `feat(core): add seedable rng`.

---

### Task 4: Text normalization and Levenshtein

**Files:**
- Create: `src/core/text.ts`
- Test: `tests/core/text.test.ts`

**Interfaces:**
- Produces: `normalize(input: string): string` and `levenshtein(a: string, b: string): number`.

- [ ] **Step 1: Write the failing tests** (exact expectations): `normalize("Côte d'Ivoire") === "cote divoire"`; `normalize("  São   Tomé e Príncipe ") === "sao tome e principe"`; `normalize("Łódź") === "lodz"`; `normalize("København") === "kobenhavn"`; `normalize("Straße") === "strasse"`; `normalize("Đà Nẵng") === "da nang"`; `normalize("Guinea-Bissau") === "guinea bissau"`; `levenshtein("niger","nigeria") === 2`; `levenshtein("","abc") === 3`; `levenshtein("iran","iran") === 0`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** `normalize`: NFD + strip combining marks, explicit map for `ø→o ł→l æ→ae œ→oe ß→ss đ→d ð→d þ→th`, lowercase, remove apostrophes (`'` and `’`), hyphens/other punctuation → single space, collapse whitespace, trim. `levenshtein`: standard two-row DP.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(core): add text normalization and levenshtein`.

---

### Task 5: Dataset types and pure build functions

**Files:**
- Create: `src/data/types.ts`, `scripts/data/build-dataset.ts`, `tests/fixtures/mledoze.sample.json`, `tests/fixtures/wikidata.sample.json`
- Test: `tests/data/build-dataset.test.ts`

**Interfaces:**
- Produces (`src/data/types.ts`):
  ```ts
  export type Locale = 'it' | 'en';
  export type LocalizedName = Record<Locale, string>;
  export type Continent = 'africa' | 'asia' | 'europe' | 'north-america' | 'south-america' | 'oceania';
  export type Status = 'un_member' | 'observer' | 'partially_recognized' | 'dependency' | 'de_facto';
  export interface Capital { names: LocalizedName; primary: boolean }
  export interface Country {
    id: string; iso2: string; status: Status; continent: Continent;
    region: string; subregion: string; names: LocalizedName; capitals: Capital[];
    aliases: Record<Locale, string[]>; population: number; area: number;
    difficulty: 1 | 2 | 3 | 4 | 5;
  }
  export interface Dataset { version: string; countries: Country[] }
  ```
  Later milestones extend `Country` (languages, currencies, tld, callingCodes, drivingSide, borders, latlng) by extending the pipeline.
- Produces (`scripts/data/build-dataset.ts`):
  ```ts
  export function assignDifficulty(items: { id: string; sitelinks: number }[]): Record<string, 1|2|3|4|5>;
  export function buildCountries(sources: { mledoze: unknown[]; wikidata: unknown[]; overrides: Overrides; aliases: AliasMap }): Country[];
  export function datasetHash(countries: Country[]): string;     // short stable hex of canonical JSON
  ```

- [ ] **Step 1: Write the failing tests** against small fixtures (≈6 countries incl. one UN member, Vatican, Taiwan, Kosovo, a country with 2 capitals, one dependency that must be dropped):
  - `assignDifficulty`: with 10 items of strictly decreasing sitelinks, ids ranked 1–2 get difficulty 1, 9–10 get 5; ties are broken by id; missing sitelinks count as 0.
  - `buildCountries` keeps only `unMember` entries plus the four overrides (`VAT`, `PSE`, `TWN`, `XKX`) and drops dependencies; status is `un_member` for UN members, `observer` for `VAT`/`PSE`, `partially_recognized` for `TWN`/`XKX`.
  - Italian country name comes from mledoze `translations.ita.common`; English from `name.common`; aliases from the alias map are merged with the official names deduplicated.
  - A country with two capitals produces `capitals` with exactly one `primary: true`; an override can set the primary.
  - Transcontinental overrides apply (`RUS`→`europe`, `TUR`→`asia`, `KAZ`→`asia`, `EGY`→`africa`, `AZE`/`GEO`/`ARM`→`asia`, `CYP`→`europe`).
  - Output is sorted by `id`; `datasetHash` is identical for identical input and differs when any name changes.
- [ ] **Step 2: Run** `npx vitest run tests/data/build-dataset.test.ts` → FAIL.
- [ ] **Step 3: Implement** the three functions. Validate the output of `buildCountries` with a zod schema defined in the same file (zod stays in scripts, never bundled). Mapping of mledoze `region`/`subregion` to `region`/`subregion`; continent from mledoze plus the override table above (my call: six continents, Antarctica excluded).
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(data): dataset types and pure build functions`.

---

### Task 6: Fetch real sources, generate dataset and flags, document data

**Files:**
- Create: `scripts/data/fetch-sources.ts`, `scripts/data/build.ts`, `data/sources/mledoze-countries.json`, `data/sources/wikidata-countries.json`, `data/overrides/overrides.json`, `data/overrides/aliases.json`, `data/LICENSES.md`, `data/DATA_DECISIONS.md`, `src/data/world.json`, `public/flags/*.svg` (197)
- Test: `tests/data/world.test.ts`

**Interfaces:**
- Consumes: `buildCountries`, `datasetHash` (Task 5).
- Produces: `src/data/world.json` shaped as `Dataset`; `public/flags/{id}.svg` (flag-icons 4x3, copied by `build.ts` using each country's `iso2`).

- [ ] **Step 1: Write the failing test** `tests/data/world.test.ts` over the real `src/data/world.json`:
  - exactly 197 countries; exactly 193 with `status === 'un_member'`; contains `VAT`, `PSE`, `TWN`, `XKX`; ids unique and match `/^[A-Z]{3}$/`.
  - every country has non-empty `names.it` and `names.en`, ≥1 capital with non-empty it/en names and exactly one primary, a `continent`, `difficulty` in 1–5.
  - Spot checks: `MMR` has an alias containing `Birmania` (it) and `Myanmar`/`Burma` (en); `CIV` has `Costa d'Avorio` (it name) and aliases including `Côte d'Ivoire`; `ZAF` has 3 capitals with primary `Pretoria`; `NRU` has a capital (`Yaren`).
  - **Capitals are current, not historical:** primary capital en name of `DEU` is `Berlin`, `NGA` `Abuja`, `KAZ` `Astana`, `BRA` `Brasília`, `MMR` `Naypyidaw` (former capitals such as Bonn, Lagos, Almaty, Rio, Yangon must not appear as primary, and ideally not at all).
  - **One row per ISO3:** ids are unique, and `NLD`, `DNK`, `NZL` each appear exactly once with a single population value.
  - every country has an SVG at `public/flags/{id}.svg`.
- [ ] **Step 2: Run** → FAIL (no data yet).
- [ ] **Step 3: Implement `fetch-sources.ts`** (`npm run data:fetch`, network allowed, generic User-Agent): download mledoze `countries.json` and run one Wikidata SPARQL query returning, per country matched on ISO alpha-3 (`P298`, with a documented fallback for Kosovo): QID, sitelink count, population, and capital labels (`P36`) in `it` and `en`. Query must avoid row multiplication: capitals via `p:P36/ps:P36` with `FILTER NOT EXISTS { ?st pq:P582 ?end }` (drops former capitals such as Bonn, Lagos, Almaty, Rio); population = value with the latest `pq:P585` point in time; restrict to sovereign-state items so `P298` held by both a country and a "Kingdom of …" item (NLD, DNK, NZL) yields one row. Write both snapshots to `data/sources/` with a `fetchedAt` field.
- [ ] **Step 3b: Check Kosovo's `cca3` in the downloaded mledoze snapshot** (it may be `UNK` rather than `XKX`). If it differs, add an explicit id remap to `XKX` in `buildCountries` (and use the real value in the Task 5 fixture, which is updated in this step so the test covers it).
- [ ] **Step 4: Implement `build.ts`** (`npm run data:build`, offline): read snapshots + overrides + aliases, call `buildCountries`, write `src/data/world.json` (`version = datasetHash`), copy flag SVGs. Create `overrides.json` (status for `VAT`/`PSE`/`TWN`/`XKX`, transcontinental continents, multi-capital primaries, Nauru→Yaren, Kosovo/Taiwan fields missing in sources) and `aliases.json` (start with Birmania/Myanmar/Burma, Costa d'Avorio/Côte d'Ivoire/Ivory Coast, Swaziland/Eswatini, Cabo Verde/Capo Verde, Timor Est/Timor-Leste, USA/Stati Uniti, UK/Regno Unito, Czechia/Cechia/Repubblica Ceca, North Macedonia/Macedonia, plus any others you notice while reviewing).
- [ ] **Step 5: Run** `npm run data:fetch && npm run data:build && npx vitest run tests/data/world.test.ts` → PASS. Fix data via overrides (never by editing `world.json` by hand) until it passes.
- [ ] **Step 6: Write `data/LICENSES.md`** after reading each source's actual license (mledoze/countries — believed ODbL, flag-icons MIT, Natural Earth public domain not used yet, Wikidata CC0) with attribution text; write `data/DATA_DECISIONS.md` covering: the 197-country scope, Taiwan/Kosovo/Palestine/Vatican status labels, primary-capital choices for multi-capital countries (Israel, Palestine, Bolivia, South Africa, Nauru, Netherlands, Eswatini, Sri Lanka, Malaysia, Côte d'Ivoire, Benin, Chile, Tanzania) marked as editable calls, continent choices for transcontinental states, and the measured total size of `public/flags/` (needed for the M7 precache decision).
- [ ] **Step 7: Commit** `feat(data): committed dataset snapshot, flags and data docs` (snapshots and generated files are committed).

---

### Task 7: Data loader

**Files:**
- Create: `src/data/index.ts`
- Test: `tests/data/index.test.ts`

**Interfaces:**
- Consumes: `src/data/world.json` (Task 6), types (Task 5).
- Produces:
  ```ts
  export const datasetVersion: string;
  export function getCountries(): readonly Country[];        // sorted by id, 197 entries
  export function getCountry(id: string): Country;           // throws on unknown id
  export function primaryCapital(country: Country): Capital;
  ```

- [ ] **Step 1: Write the failing tests:** `getCountries()` length 197 and sorted by id; `getCountry('ITA').names.en === 'Italy'`; `getCountry('XXX')` throws; `primaryCapital(getCountry('ZAF')).names.en === 'Pretoria'`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** by importing `world.json` (with `resolveJsonModule`), freezing the array and building an id index once.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(data): typed dataset loader`.

---

### Task 8: i18n (it/en) and locale state

**Files:**
- Create: `src/i18n/it.json`, `src/i18n/en.json`, `src/i18n/index.ts`, `src/i18n/locale.svelte.ts`
- Test: `tests/i18n/i18n.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // index.ts (pure)
  export function translate(locale: Locale, key: string, params?: Record<string, string | number>): string;
  export function countryName(c: Country, locale: Locale): string;
  export function capitalName(c: Country, locale: Locale): string;   // primary capital
  // locale.svelte.ts
  export const localeState: { current: Locale };                    // $state, default 'it'
  export function setLocale(l: Locale): void;                       // persists, never throws
  export function t(key: string, params?: Record<string, string | number>): string; // uses localeState
  ```
  Required keys for M1 (both files): `app.title`, `home.subtitle`, `home.capitals`, `home.flags`, `home.mixed`, `home.language`, `quiz.progress` (`{current}`/`{total}`), `quiz.question.capitalOf` (`{country}`), `quiz.question.countryOfCapital` (`{capital}`), `quiz.question.flagToCountry`, `quiz.question.countryToFlag` (`{country}`), `quiz.flagAlt`, `quiz.correct`, `quiz.wrong` (`{answer}`), `quiz.next`, `quiz.finish`, `summary.title`, `summary.score` (`{correct}`/`{total}`), `summary.mistakes`, `summary.playAgain`, `summary.yourAnswer`, `summary.correctAnswer`, `nav.home`.

- [ ] **Step 1: Write the failing tests:** `translate('it','summary.score',{correct:7,total:10})` interpolates; missing key in `it` falls back to `en`, missing in both returns the key; **key parity** — `it.json` and `en.json` have identical key sets; `countryName(MMR,'it')==='Birmania'`-style check against the dataset (use `CIV` → `Costa d'Avorio` in `it`, `Ivory Coast` or `Côte d'Ivoire` per dataset in `en`); **localStorage blocked** — with `Storage.prototype.getItem/setItem` mocked to throw, importing the locale module and calling `setLocale('en')` does not throw and `localeState.current === 'en'`, and on a fresh load defaults to `'it'`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** Persist under localStorage key `geogra.locale` inside try/catch on every read/write; initial locale = stored value if valid else `it`; set `document.documentElement.lang` on change.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(i18n): it/en translations, locale state, name helpers`.

---

### Task 9: Question types, registry, distractors, generator

**Files:**
- Create: `src/core/questions/types.ts`, `src/core/questions/registry.ts`, `src/core/questions/distractors.ts`, `src/core/questions/generate.ts`
- Test: `tests/core/questions.test.ts`

**Interfaces:**
- Consumes: `Rng` (Task 3), `Country`, `primaryCapital`, `getCountries` (Tasks 5, 7).
- Produces:
  ```ts
  export type QuestionTypeId = 'capital-of' | 'country-of-capital' | 'flag-to-country' | 'country-to-flag';
  export type Kind = 'country' | 'capital' | 'flag';
  export interface QuestionType { id: QuestionTypeId; promptKind: Kind; optionKind: Kind; eligible(c: Country): boolean }
  export interface Question {
    id: string;                 // `${index}:${typeId}:${subjectId}` assigned by the engine
    typeId: QuestionTypeId; subjectId: string; promptKind: Kind; optionKind: Kind;
    optionIds: string[];        // country ids, shuffled, includes correctId, length = effective optionCount
    correctId: string;
  }
  export const questionTypes: Record<QuestionTypeId, QuestionType>;
  export function pickDistractors(subject: Country, pool: readonly Country[], count: number, optionKind: Kind, rng: Rng): Country[];
  export function generateQuestion(type: QuestionType, subject: Country, pool: readonly Country[], optionCount: number, rng: Rng): Omit<Question, 'id'>;
  ```
  Semantics: `capital-of` prompt=country, options=capitals; `country-of-capital` prompt=capital, options=countries; `flag-to-country` prompt=flag, options=countries; `country-to-flag` prompt=country, options=flags. A question stores IDs only; labels are resolved by the UI per locale.

- [ ] **Step 1: Write the failing tests:**
  - every type is `eligible` for every one of the 197 real countries (data completeness).
  - `generateQuestion` returns `optionIds` containing `correctId === subject.id`, no duplicates, length `optionCount` (4 and also 2 and 6).
  - Distractors prefer the same subregion: for `subject = ITA`, `optionCount = 4`, at least 3 of 3 distractors are in `ITA`'s subregion over 50 seeds (Southern Europe has ≥ 3 other members).
  - **Shortage:** with a synthetic pool of 3 countries and `optionCount = 6`, options are clamped to 3, no duplicates; with a pool where the subregion has only the subject, distractors come from the same continent, then the whole pool.
  - No two options share a label in any locale: for `optionKind: 'capital'` compare the normalized primary capital names (it and en) pairwise — build a synthetic pool containing two countries with identical capital names and assert only one of them can appear.
  - **Language independence:** `JSON.stringify` of 20 generated questions is identical regardless of `localeState` (generation never reads locale) — assert by generating twice with `localeState.current` set to `it` then `en`.
  - Same seed → identical question; different seeds → usually different option order.
- [ ] **Step 2: Run** `npx vitest run tests/core/questions.test.ts` → FAIL.
- [ ] **Step 3: Implement.** `pickDistractors`: build tiers (same subregion → same continent → all), exclude subject and any candidate whose label collides with an already-chosen option, shuffle each tier with `rng`, take until `count`. `generateQuestion`: `effective = min(optionCount, pool.length)`, options = shuffle([subject, ...distractors]). `core` must not import i18n; label collision uses `normalize` from Task 4 on both locales' primary capital names.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(core): question types, distractors and generator`.

---

### Task 10: Quiz engine and session

**Files:**
- Create: `src/core/quiz/engine.ts`, `src/core/quiz/session.ts`
- Test: `tests/core/quiz.test.ts`

**Interfaces:**
- Consumes: Tasks 3, 7, 9.
- Produces:
  ```ts
  export interface QuizConfig { seed: string; typeIds: QuestionTypeId[]; count: number; optionCount: number }
  export function buildQuiz(config: QuizConfig, countries?: readonly Country[]): Question[];   // default pool = getCountries()
  export interface AnswerRecord { questionId: string; chosenId: string; correct: boolean; ms: number }
  export interface QuizSession { config: QuizConfig; questions: Question[]; answers: AnswerRecord[]; startedAt: number; datasetVersion: string }
  export function createSession(config: QuizConfig, questions: Question[], now: number): QuizSession;
  export function submitAnswer(s: QuizSession, chosenId: string, ms: number): QuizSession;     // immutable; throws if finished
  export function currentQuestion(s: QuizSession): Question | null;
  export function isFinished(s: QuizSession): boolean;
  export function score(s: QuizSession): { correct: number; total: number };
  ```
  Engine rules: pool sorted by id; subjects drawn without replacement via `shuffle`; each subject gets a type chosen by `rng` among `typeIds` that are `eligible`; `count` clamped to the pool size; `id` = `${index}:${typeId}:${subjectId}`.

- [ ] **Step 1: Write the failing tests:** same config → deep-equal questions (golden: first question subject for `seed:'geogra'`, `count:10`, all four types is pinned after first run); no duplicate `subjectId`; `count: 500` returns exactly 197 questions with no duplicates (**clamp**); `count: 0` returns `[]`; only requested types appear; session flow — `submitAnswer` correct/incorrect updates `answers` and `score`, `currentQuestion` advances, `isFinished` true after the last answer, submitting after finish throws, original session object is not mutated.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** per the rules above; `datasetVersion` copied from the loader.
- [ ] **Step 4: Run** → PASS; record the golden subject.
- [ ] **Step 5: Commit** `feat(core): quiz engine and session`.

---

### Task 11: UI shell — router, Home, Quiz, Summary

**Files:**
- Create: `src/ui/router.svelte.ts`, `src/ui/state.svelte.ts`, `src/ui/flag.ts`, `src/ui/Flag.svelte`, `src/ui/Home.svelte`, `src/ui/Quiz.svelte`, `src/ui/Summary.svelte`
- Modify: `src/App.svelte`, `src/main.ts`, `src/app.css`
- Test: `tests/ui/flow.test.ts`

**Interfaces:**
- Consumes: Tasks 7, 8, 10.
- Produces:
  ```ts
  // router.svelte.ts
  export const router: { path: '/' | '/quiz' | '/summary' };          // derived from location.hash, unknown → '/'
  export function navigate(path: '/' | '/quiz' | '/summary'): void;   // sets location.hash
  // state.svelte.ts
  export const app: { session: QuizSession | null };
  export function startQuiz(kind: 'capitals' | 'flags' | 'mixed', seed?: string): void; // 10 questions, 4 options; seed default from crypto.getRandomValues; then navigate('/quiz')
  export function answer(chosenId: string, ms: number): void;
  export function reset(): void;
  // flag.ts
  export function flagUrl(id: string): string;                         // `${import.meta.env.BASE_URL}flags/${id}.svg`
  ```
  Kinds map to `typeIds`: capitals → `capital-of`, `country-of-capital`; flags → `flag-to-country`, `country-to-flag`; mixed → all four.

- [ ] **Step 1: Write the failing tests** (`@testing-library/svelte`, jsdom):
  - Home renders three start buttons and a language toggle; clicking the toggle switches visible text it→en.
  - Starting a `capitals` quiz with a fixed seed shows question 1 of 10, four option buttons; clicking the correct option shows text `quiz.correct` with a ✓ marker and `aria-live="polite"` feedback region; clicking a wrong one shows `quiz.wrong` with the right answer and a ✗ marker (not color only); options are disabled after answering; "next" appears; after the 10th answer "finish" navigates to `/summary`.
  - Summary shows `x/10` and lists mistakes with the user's answer and the correct one; "play again" returns to `/`.
  - **Deep link:** setting `location.hash = '#/quiz'` (and `'#/summary'`) with `app.session === null` redirects to `#/` (**Review Focus 5**); unknown hash → Home.
  - **Language switch mid-quiz:** change locale on question 3 → the same question and options render in the new language, `app.session` unchanged.
  - Flag question: `<img>` has `src` from `flagUrl`, `loading="lazy"`, and an `alt` that does not reveal the country (uses `quiz.flagAlt`).
- [ ] **Step 2: Run** `npx vitest run tests/ui/flow.test.ts` → FAIL.
- [ ] **Step 3: Implement** the modules and components. Mobile-first CSS with custom properties, `prefers-color-scheme: dark` palette, ≥44px touch targets, visible focus rings; focus moves to the feedback region after answering and to the question heading on the next question; option labels via `countryName`/`capitalName`/`Flag` depending on `optionKind`; `ms` measured with `performance.now()` in the component.
- [ ] **Step 4: Run** the new tests and the full suite `npm test` → PASS; `npm run lint` clean.
- [ ] **Step 5: Manual check** with `npm run build:pages` then `npm run preview:pages` (cross-env, see Task 1 Windows note): open `/geogra/`, play a capitals quiz and a flags quiz at a 375px viewport, toggle language and dark mode, reload on `/geogra/#/quiz`. Expected: flags load from `/geogra/flags/…`, reload redirects home.
- [ ] **Step 6: Commit** `feat(ui): hash router, home, quiz and summary screens`.

---

### Task 12: Deploy and M1 acceptance

**Files:**
- Modify: `README.md` (live URL, status of milestones, data/licensing notes)

- [ ] **Step 1: Confirm with the user** that Pages source is set to "GitHub Actions", then push `main` (the user already approved the first push in Task 2; ask again if it was skipped).
- [ ] **Step 2: Watch CI** (`gh run watch`): `check` and `deploy` must be green.
- [ ] **Step 3: Verify the live site** at `https://solforio.github.io/geogra/` (use the browser tool): home loads, a flags quiz shows images from `/geogra/flags/…` (no 404 in network), `#/quiz` reload redirects home, Italian/English toggle works, console has no errors.
- [ ] **Step 4: Update README** with the live URL and M1 status; commit `docs: M1 status and live URL`; push.
- [ ] **Step 5: Acceptance checklist (all must be true):** `npm run lint && npm test && npm run build` green in CI; 197-country dataset validated; both quiz families playable in it/en on mobile viewport; no `Math.random` in `src/core`; flag directory size recorded in `data/DATA_DECISIONS.md`; live site works under `/geogra/`.

---

## Self-Review Notes

- **Spec coverage (M1):** skeleton ✔ T1; CI/deploy with base path ✔ T2/T12; i18n it/en ✔ T8; data pipeline + licenses + decisions ✔ T5–T6; `core/rng` ✔ T3; `core/text` ✔ T4; capitals/flags quiz ✔ T9–T11; tests for rng, normalization, generators, distractors ✔. Deferred on purpose: dependencies/de-facto entities and sovereign links (M2 toggle), boundaries/mapshaper (M3), difficulty filter UI (M2), `similarFlags` (M7).
- **Type consistency:** `Rng`, `Country`, `Kind`, `Question`, `QuizConfig`, `QuizSession` signatures are defined once in the producing task and referenced by name afterwards.
- **Decisions that are my calls (not user-approved):** `XKX` as Kosovo id; six continents with the listed transcontinental overrides; difficulty via Wikidata sitelink quintiles; primary capitals for contested/multi-capital states live in `overrides.json` and are listed in `DATA_DECISIONS.md` for the user to adjust; 10 questions × 4 options fixed in M1.
