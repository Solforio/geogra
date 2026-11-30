# M5 — Look & Quiz Catalog Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give GeoGra the look and structure of a quiz catalog (inspired by geographyquiz.io): navy/light palette, serif headings, a Home made of quiz cards, one page per quiz with a round-size picker, and lazy-loaded screens so the main bundle shrinks.

**Architecture:** A pure `core/catalog.ts` lists the catalog quizzes (type ids, answer modes, tags). A new hash route `#/play/<id>` shows a `Play` page that starts a quiz from a catalog entry with the chosen round size. Visual identity lives entirely in CSS tokens (`app.css`). Config, Stats, Quiz and Summary are loaded with dynamic `import()` behind a small lazy-route helper (done first, so the entry chunk only shrinks while the new UI is added).

**Tech Stack:** Svelte 5 (runes), Vite 8, TypeScript, Vitest + testing-library (unchanged; no new dependencies).

**Spec:** `docs/superpowers/specs/2026-11-29-geogra-design.md` (original design). This milestone is a user-directed roadmap change (2026-11-30): after studying geographyquiz.io the user chose "look and structure first"; the former M5 (SRS review) moves later. Rationale in `vault/Riferimento geographyquiz.io.md`. Existing behaviour (quiz engine, presets, stats, maps) must not change.

## Global Constraints

- English code, comments, commits, docs; UI strings in `src/i18n/it.json` and `en.json` (both, same keys).
- No new runtime dependencies. No external font/CDN requests (offline-first): serif headings use a system stack `'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif`.
- WCAG AA contrast (≥ 4.5:1 text, ≥ 3:1 large text/UI borders) in light and dark.
- `prefers-reduced-motion`: no transition/animation that is not already instant.
- Hash routing only. Deep links to unknown routes or unknown quiz ids fall back to Home.
- Determinism untouched: `golden.test.ts` must stay green; quizzes still start via `startQuizWith`.
- Main JS entry chunk (gzip): M4 baseline 79.2 KB; must end below it. Task 1 measures what sits in the entry chunk, then `npm run size` enforces a budget (set from the measurement, run in CI). The map chunk budget (125 KB) is untouched.
- Commit trailer: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## Review Focus

1. `#/play/<unknown>` and `#/play` (no id) show Home, not a blank page or exception.
2. A catalog entry whose pool/filters yield zero questions: Play shows an error message and stays put (no navigation, no crash).
3. Lazy chunk failing to load (offline, stale deploy): the user sees a message with a Retry button, not an endless blank screen.
4. Focus and screen readers after a route change: the new screen's `h1`/`h2` receives focus or the page announces it (keyboard users are not left on a vanished element).
5. 320 px wide phones: catalog grid is one column, nothing overflows horizontally; dark mode has no unreadable text on cards, topbar or chips.

## File Structure

- Modify `src/app.css`: new tokens, topbar, typography, cards, chips, hero; keep existing class names used by other screens.
- Create `src/core/catalog.ts`: catalog entries + `getCatalogEntry`, `catalogSettings`.
- Modify `src/ui/router.svelte.ts`: `/play` path with `router.arg`.
- Modify `src/ui/state.svelte.ts`: `startCatalogQuiz(id, count)`; keep `startQuiz` for compatibility (delegates to catalog).
- Create `src/ui/Play.svelte`, rewrite `src/ui/Home.svelte`, modify `src/App.svelte` (brand topbar, routes, lazy).
- Create `src/ui/lazy.svelte.ts`: lazy component loader with retry.
- Create `scripts/bundle-size.mjs`: gzip sizes + entry-chunk budget check (CI).
- Tests: `tests/ui/theme-contrast.test.ts`, `tests/core/catalog.test.ts`, `tests/ui/router-play.test.ts`, `tests/ui/play.test.ts`, `tests/ui/home.test.ts`, `tests/ui/lazy.test.ts`; update `tests/ui/flow.test.ts` and any test that clicks Home buttons or reads the Config/Stats/Quiz/Summary screens synchronously.

---

### Task 1: Lazy screens, lighter eager path, enforced bundle budget

**Files:**
- Create: `src/ui/lazy.svelte.ts`, `scripts/bundle-size.mjs`
- Modify: `src/App.svelte`, `src/ui/state.svelte.ts`, `package.json` (script `size`: `node scripts/bundle-size.mjs`), `.github/workflows/ci.yml` (run `npm run size` after the build step)
- Modify (read screens asynchronously: `await screen.findBy…` / `waitFor`): `tests/ui/card-map.test.ts`, `config.test.ts`, `flow.test.ts`, `maps-quiz.test.ts`, `quiz-modes.test.ts`, `stats-io.test.ts`, `stats.test.ts`, `summary.test.ts`
- Test: `tests/ui/lazy.test.ts`

**Interfaces:**
- Produces: `lazyScreen(loader: () => Promise<{ default: Component }>): { readonly component: Component | null; readonly failed: boolean; load(): Promise<void> }` — memoizes success; on rejection sets `failed` and allows `load()` again (Retry). `App.svelte` uses one per screen (Config, Stats, Quiz, Summary), shows a `role="status"` "Loading…" placeholder while loading and a `role="alert"` box with a Retry button on failure. Home and Play stay eager.
- `bundle-size.mjs`: prints gzip size of every `dist/assets/*.js`, identifies the entry chunk (the one referenced by `dist/index.html`) and exits 1 when it exceeds `ENTRY_BUDGET_KB` (constant in the script; set in Step 2 from the measurement).

- [ ] **Step 1: Measure first.** `npm run build`, then list what the entry chunk contains (e.g. `npx vite build --mode analyze` is not available: use `dist/assets/*.js` sizes plus grepping the chunk for `topojson`, `idb`, `d3-geo` markers). Record the baseline (expected ≈ 79.2 KB gzip) in the ledger.
- [ ] **Step 2: Write failing tests** for `lazyScreen`: `component` is null before `load()`, set after; a loader called twice is invoked once; a rejecting loader sets `failed` true and `component` null, a later successful `load()` clears `failed` and sets the component (fake loaders, no timers). App-level test: when the Stats loader rejects, `#/stats` shows an alert with a "Retry" button, and clicking it after the loader succeeds shows the Stats screen.
- [ ] **Step 3: Run** `npx vitest run tests/ui/lazy.test.ts` — Expected: FAIL.
- [ ] **Step 4: Implement** `lazy.svelte.ts` and wire `App.svelte`: start loading when the route matches (`$effect`); after load, move focus to the screen heading with `tick()`. Because `state.svelte.ts` is eager and statically imports the engine, dataset, `map/world` and `storage/history`, convert the imports of `loadWorldMap` and `saveSession` to dynamic `import()` inside the functions that use them (`loadMap`, `recordIfFinished`) if the Step 1 measurement shows topojson-client/idb in the entry chunk; keep the same observable behaviour (history still recorded exactly once; map still loads lazily; tests that spy on these keep working).
- [ ] **Step 5: Run** `npm test`, `npm run lint`, `npm run build:pages`, `npm run size` — Expected: tests PASS, lint clean, entry chunk gzip measurably below the 79.2 KB baseline. Set `ENTRY_BUDGET_KB` to the measured size + 8 KB (headroom for Tasks 2–6); record before/after in the ledger. Map chunk unchanged.
- [ ] **Step 6: Commit** `perf(ui): lazy-load screens and enforce an entry-chunk budget`.

### Task 2: Theme tokens, typography, topbar

**Files:**
- Modify: `src/app.css`, `src/App.svelte` (topbar markup only)
- Test: `tests/ui/theme-contrast.test.ts`

**Interfaces:**
- Produces: CSS tokens on `:root` (light) and under `@media (prefers-color-scheme: dark)`: existing `--bg --surface --text --muted --border --primary --primary-text --ok --ok-bg --bad --bad-bg` plus new `--topbar-bg`, `--topbar-text`, `--topbar-focus` (focus ring inside the topbar; the global ring uses `--primary`, which is navy and invisible on the navy band), `--accent` (mint), `--heading-font`, `--radius`. Later tasks use `.card`, `.chip`, `.hero` classes defined here.

- [ ] **Step 1: Write the failing test** `tests/ui/theme-contrast.test.ts`: read `src/app.css` as text, parse the `:root{…}` block and the dark `@media` block into token maps (dark overrides light), compute WCAG contrast. Assert, for both schemes: `--text`/`--bg` ≥ 7, `--muted`/`--surface` ≥ 4.5, `--primary-text`/`--primary` ≥ 4.5, `--topbar-text`/`--topbar-bg` ≥ 7, `--ok`/`--ok-bg` ≥ 4.5, `--bad`/`--bad-bg` ≥ 4.5, `--primary`/`--surface` ≥ 3 (borders/links), `--topbar-focus`/`--topbar-bg` ≥ 3, `--border`/`--surface` ≥ 1.5 is NOT asserted.
- [ ] **Step 2: Run** `npx vitest run tests/ui/theme-contrast.test.ts` — Expected: FAIL (`--topbar-bg` etc. missing).
- [ ] **Step 3: Implement** the tokens. Light: `--bg: #f3f6f9`, `--surface: #ffffff`, `--text: #12202f`, `--primary: #1b3a6b` (navy), `--topbar-bg: #12294d`, `--topbar-text: #ffffff`, `--accent: #2f9e8f` (decorative only, never text). Dark: navy-tinted equivalents (`--bg: #0e1726`, `--surface: #16233a`) keeping the existing `--ok/--bad` contrast. Pick exact values until the test passes. Headings (`h1,h2,h3`) use `var(--heading-font)`; buttons/cards use `--radius: 1rem`; add a `.topbar` navy band (its links and the language-switch buttons get a transparent/outlined style using `--topbar-text` and focus ring `--topbar-focus`) with the brand link "GeoGra" (left) and the language switch (right); `main` stays `max-width: 40rem` except `main.wide` (`64rem`, used by Home). Add `@media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }`.
- [ ] **Step 4: Run** the test again — Expected: PASS. Then `npm test` — Expected: all previous tests still pass.
- [ ] **Step 5: Commit** `style: navy palette, serif headings and branded topbar`.

### Task 3: Catalog

**Files:**
- Create: `src/core/catalog.ts`
- Test: `tests/core/catalog.test.ts`

**Interfaces:**
- Consumes: `QuizSettings`, `defaultSettings`, `normalizeSettings` (`core/quiz/settings`), `QuestionTypeId`, `AnswerModeId`.
- Produces:
  - `type CatalogId = 'capitals' | 'flags' | 'shapes' | 'map' | 'neighbors' | 'continents' | 'mixed'`
  - `interface CatalogEntry { id: CatalogId; typeIds: QuestionTypeId[]; modes: AnswerModeId[][]` (selectable mode sets, first is the default; e.g. `[['mcq'],['typed']]`) `; usesMap: boolean }` — names/descriptions come from i18n keys `catalog.<id>.title` and `catalog.<id>.desc`.
  - `catalog: readonly CatalogEntry[]` in display order above
  - `getCatalogEntry(id: string): CatalogEntry | undefined`
  - `ROUND_SIZES: readonly (10 | 25 | 50 | 'all')[]`
  - `catalogSettings(entry: CatalogEntry, count: number | 'all', modeIndex = 0): QuizSettings` — `defaultSettings` clone with the entry's types, chosen modes and count, normalized.

- [ ] **Step 1: Write the failing tests:** (a) `catalog` ids are unique and `getCatalogEntry('nope')` is `undefined`, `getCatalogEntry('__proto__')` and `'constructor'` too; (b) `catalogSettings(capitals, 25)` has `typeIds ['capital-of','country-of-capital']`, `count 25`, `answerModes ['mcq']`, and `catalogSettings(capitals, 'all', 1).answerModes` is `['typed']`; (c) `map` entry gives `answerModes ['map']` and `typeIds ['locate-on-map']`, `usesMap` true; (d) for every entry and every mode set, `buildQuiz({...catalogSettings(e, 10), seed: 'x'})` returns > 0 questions (proves type/mode compatibility); (e) `shapes` is `['shape-to-country']` with `[['mcq'],['typed']]`.
- [ ] **Step 2: Run** `npx vitest run tests/core/catalog.test.ts` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `src/core/catalog.ts`. Use `Object.hasOwn`-style lookup (find by id in the array) so prototype keys cannot match. Entries: capitals `capital-of`+`country-of-capital`; flags `flag-to-country`+`country-to-flag`; shapes `shape-to-country`; map `locate-on-map` (modes `[['map']]`); neighbors `neighbor-of` (modes `[['mcq'],['typed']]`); continents `continent-of` (`[['mcq'],['typed']]`); mixed = the four capital+flag types.
- [ ] **Step 4: Run** the tests — Expected: PASS.
- [ ] **Step 5: Commit** `feat(catalog): catalog of quizzes with round sizes`.

### Task 4: Route `/play/<id>` and `startCatalogQuiz`

**Files:**
- Modify: `src/ui/router.svelte.ts`, `src/ui/state.svelte.ts`
- Test: `tests/ui/router-play.test.ts`

**Interfaces:**
- Consumes: Task 3 (`getCatalogEntry`, `catalogSettings`).
- Produces: `Path` gains `'/play'`; `router` becomes `{ path: Path; arg: string }` (`arg` is `''` except on `/play`); `navigate(path, opts?: { replace?: boolean; arg?: string })` writes `#/play/<arg>`; `startCatalogQuiz(id: CatalogId, count: number | 'all', modeIndex = 0): boolean` (false when the id is unknown or no question can be built; otherwise starts and navigates to `/quiz`); `startQuiz(kind)` keeps working (kinds `capitals|flags|mixed` map to catalog ids, same typeIds as before).

- [ ] **Step 1: Write failing tests:** `#/play/capitals` → `router.path === '/play'`, `router.arg === 'capitals'`; `#/play/` and `#/play` → path `/`  (unknown/empty id is Home); `#/play/a/b` → `/`; `navigate('/play',{arg:'flags'})` sets `location.hash === '#/play/flags'`; `startCatalogQuiz('nope', 10)` returns false and leaves `app.session` null; `startCatalogQuiz('capitals', 10)` returns true, creates a session of 10 questions and routes to `/quiz`; `catalogSettings(mixed, 10)` deep-equals `normalizeSettings({...defaultSettings, typeIds: ['capital-of','country-of-capital','flag-to-country','country-to-flag']})` (same type order; the golden test uses `defaultSettings` directly, so it does not cover this), and the same holds for `capitals` and `flags` against the old `TYPES` table.
- [ ] **Step 2: Run** `npx vitest run tests/ui/router-play.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** In `parse()`, match `^/play/([a-z-]+)$` and accept only ids for which `getCatalogEntry` exists (anything else → `/`). `startQuiz` delegates to `startCatalogQuiz(kind, 10)` but must keep passing its `seed` argument (add optional `seed` param to `startCatalogQuiz`, defaulting to `randomSeed()`).
- [ ] **Step 4: Run** the new test, `tests/core/golden.test.ts` and `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(router): /play/<id> route and catalog quiz start`.

### Task 5: Play page

**Files:**
- Create: `src/ui/Play.svelte`
- Modify: `src/App.svelte` (route), `src/i18n/it.json`, `en.json`, `src/app.css`
- Test: `tests/ui/play.test.ts`

**Interfaces:**
- Consumes: `router.arg`, `getCatalogEntry`, `ROUND_SIZES`, `startCatalogQuiz`, `navigate`.
- Produces: `Play.svelte` (no props). i18n keys: `catalog.<id>.title`, `catalog.<id>.desc` for the 7 ids; `play.rounds` ("Number of questions"), `play.round.all` ("All"), `play.mode` ("Answer"), `play.mode.mcq|typed` (reuse existing mode labels if they exist), `play.start`, `play.custom` ("Customize this quiz"), `play.empty` (error text for zero questions), `play.tags.*` as needed.

- [ ] **Step 1: Write failing tests** (render `App` at `#/play/capitals`, it and en): shows an `h1` with the catalog title and the description; round buttons 10/25/50/All as `aria-pressed` toggles, 10 pressed by default; pressing 25 then Start creates a session with 25 questions and navigates to `#/quiz`; for `shapes` the mode toggle (multiple choice / typed) exists and picking "typed" starts a typed quiz; `capitals` shows a mode toggle too, `map` does not; "Customize this quiz" opens `#/config` with that entry's types preselected in `settingsState.current`; when `startCatalogQuiz` returns false an element with `role="alert"` shows `play.empty` and the hash stays `#/play/capitals`. Every `catalog.<id>.title/desc` key exists in both locale files (assert on the JSON).
- [ ] **Step 2: Run** `npx vitest run tests/ui/play.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `Play.svelte`: heading, description, tag chips (e.g. number of countries in the default pool, answer type, "no time pressure"), round toggle group (`role="group"` with label), mode toggle when `entry.modes.length > 1`, primary Start button, secondary Customize button (sets `settingsState.current = catalogSettings(...)` then `navigate('/config')`). On mount focus the `h1` (`tabindex="-1"`). Add the route in `App.svelte`.
- [ ] **Step 4: Run** the new tests and `npm test` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): per-quiz page with round-size picker`.

### Task 6: Home as a catalog

**Files:**
- Modify: `src/ui/Home.svelte`, `src/App.svelte` (`main.wide` on Home), `src/i18n/it.json`, `en.json`, `src/app.css`
- Modify (update to new Home): `tests/ui/flow.test.ts` and any other test clicking `home.capitals/flags/mixed`.
- Test: `tests/ui/home.test.ts`

**Interfaces:**
- Consumes: `catalog`, i18n keys from Task 5.
- Produces: Home with a hero (`h1` app title + subtitle), a responsive grid of quiz cards (one `<a class="card" href="#/play/<id>">` per catalog entry showing title + short description), and a second section "Your way" with Custom quiz and Statistics as cards/links. No behaviour is lost: Custom, Stats, presets stay reachable.

- [ ] **Step 1: Write failing tests:** Home renders 7 links with `href` `#/play/<id>` in catalog order and their localized titles; "Custom quiz" links to `#/config`, "Statistics" to `#/stats`; clicking the Capitals card route shows the Play page; grid is a list (`<ul>` with `<li>` per card) for screen readers; the page has exactly one `h1`.
- [ ] **Step 2: Run** the tests — Expected: FAIL. Update `flow.test.ts` first so it goes Home → card → Start (it currently expects Home buttons to start a quiz immediately); confirm the updated tests fail for the right reason before implementing.
- [ ] **Step 3: Implement** the Home and CSS (`.cards` grid `repeat(auto-fill, minmax(14rem, 1fr))`, single column below 30rem; cards are links with a visible focus ring and hover border; accent bar uses `--accent`).
- [ ] **Step 4: Run** `npm test` — Expected: all PASS.
- [ ] **Step 5: Commit** `feat(ui): catalog Home with quiz cards`.

### Task 7: Visual check, docs

**Files:**
- Modify: `README.md` (status: M5 done; roadmap: M6 explorable map, 3-attempt map mode and capital dot; later content, daily game, SRS review, link challenges, PWA), `docs` plan ledger as needed.
- (Vault, not committed: `Milestone/M5 Look e catalogo.md`, `Home.md`, `Architettura.md`, `Minors differiti.md`.)

- [ ] **Step 1:** `npm run preview:pages`, open the browser pane, check Home, a Play page, a quiz, Summary and Stats at 360 px and desktop widths, light and dark (`resize_window` colorScheme). Confirm: no horizontal scroll at 320 px, focus ring visible, contrast looks right. Fix any defect with a test where logic is involved.
- [ ] **Step 2:** Update README status/roadmap. Run `npm run lint && npm test && npm run build:pages` — Expected: all green.
- [ ] **Step 3: Commit** `docs: M5 status`.
