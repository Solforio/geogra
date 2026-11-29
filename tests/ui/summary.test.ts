// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import App from '../../src/App.svelte';
import { buildQuiz, type QuizConfig } from '../../src/core/quiz/engine';
import {
  createSession,
  expireTotal,
  submitAnswer,
  submitTimeout,
  type QuizSession,
} from '../../src/core/quiz/session';
import { defaultSettings } from '../../src/core/quiz/settings';
import { getCountry } from '../../src/data';
import { setLocale } from '../../src/i18n/locale.svelte';
import { app, settingsState } from '../../src/ui/state.svelte';
import { promptText } from '../../src/ui/question-text';

// jsdom has no <dialog> modal support: minimal stand-in so the component logic is exercised.
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
}

const goTo = async (hash: string) => {
  location.hash = hash;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  await tick();
};

beforeEach(() => {
  localStorage.clear();
  setLocale('it');
  app.session = null;
  Object.assign(settingsState.current, structuredClone(defaultSettings));
  location.hash = '';
});
afterEach(() => cleanup());

const config = (over: Partial<QuizConfig> = {}): QuizConfig => ({
  ...structuredClone(defaultSettings),
  seed: 'sum',
  ...over,
});
const wrongOf = (q: { optionIds: string[]; correctId: string }) =>
  q.optionIds.find((id) => id !== q.correctId)!;

/** 10 questions: 7 correct, 2 wrong, 1 timed out. */
function mixedSession(): QuizSession {
  const c = config({ timer: { mode: 'perQuestion', seconds: 20 } });
  const qs = buildQuiz(c);
  let s = createSession(c, qs, 0);
  qs.forEach((q, i) => {
    if (i === 3) s = submitTimeout(s, q.id);
    else if (i === 5 || i === 8) s = submitAnswer(s, wrongOf(q), 100, q.id);
    else s = submitAnswer(s, q.correctId, 100, q.id);
  });
  return s;
}

const showSummary = async (s: QuizSession) => {
  app.session = s;
  const view = render(App);
  await goTo('#/summary');
  return view;
};

describe('correction rows', () => {
  test('lists every question with a text mark for correct, wrong and timed out', async () => {
    const { container } = await showSummary(mixedSession());
    const rows = container.querySelectorAll('[data-row]');
    expect(rows).toHaveLength(10);
    expect(container.querySelectorAll('[data-mistake]')).toHaveLength(3);
    const text = [...rows].map((r) => r.textContent!);
    expect(text.filter((t) => t.includes('✓'))).toHaveLength(7);
    expect(text.filter((t) => t.includes('✗'))).toHaveLength(2);
    expect(text.filter((t) => t.includes('⏱'))).toHaveLength(1);
  });
  test('a timed-out row says there was no answer', async () => {
    await showSummary(mixedSession());
    expect(screen.getAllByText(/Nessuna risposta/).length).toBeGreaterThanOrEqual(1);
  });
  test('a typed wrong answer row shows the typed text and the correct answer', async () => {
    const c = config({ typeIds: ['capital-of'], answerModes: ['typed'], count: 2 });
    const qs = buildQuiz(c);
    let s = createSession(c, qs, 0);
    s = submitAnswer(s, 'zzzqqq', 50, qs[0].id);
    s = submitAnswer(s, 'zzzqqq', 50, qs[1].id);
    const { container } = await showSummary(s);
    const row = container.querySelector('[data-row]')!;
    expect(row.textContent).toContain('zzzqqq');
    expect(row.textContent).toContain(getCountry(qs[0].subjectId).capitals[0].names.it);
  });
  test('the row title is the prompt, not the answer', async () => {
    const c = config({ typeIds: ['country-of-capital'], count: 2 });
    const qs = buildQuiz(c);
    let s = createSession(c, qs, 0);
    s = submitAnswer(s, wrongOf(qs[0]), 50, qs[0].id);
    s = submitAnswer(s, qs[1].correctId, 50, qs[1].id);
    const { container } = await showSummary(s);
    const title = container.querySelector('[data-row] .prompt')!;
    expect(title.textContent).toBe(promptText(qs[0], 'it'));
  });
  test('flag prompts show a thumbnail', async () => {
    const c = config({ typeIds: ['flag-to-country'], count: 2 });
    const qs = buildQuiz(c);
    let s = createSession(c, qs, 0);
    for (const q of qs) s = submitAnswer(s, q.correctId, 50, q.id);
    const { container } = await showSummary(s);
    expect(container.querySelector('[data-row] img.flag')).toBeTruthy();
  });
  test('all correct shows the no-mistakes message', async () => {
    const c = config({ count: 3 });
    const qs = buildQuiz(c);
    let s = createSession(c, qs, 0);
    for (const q of qs) s = submitAnswer(s, q.correctId, 50, q.id);
    await showSummary(s);
    expect(screen.getByText('Nessun errore, bravo!')).toBeTruthy();
  });
  test('sudden death shows the streak', async () => {
    const c = config({ suddenDeath: true, count: 5 });
    const qs = buildQuiz(c);
    let s = createSession(c, qs, 0);
    s = submitAnswer(s, qs[0].correctId, 50, qs[0].id);
    s = submitAnswer(s, qs[1].correctId, 50, qs[1].id);
    s = submitAnswer(s, wrongOf(qs[2]), 50, qs[2].id);
    await showSummary(s);
    expect(screen.getByText('Serie: 2')).toBeTruthy();
  });
});

describe('country card', () => {
  async function withGreenland() {
    const c = config({
      typeIds: ['capital-of'],
      count: 'all',
      filter: { ...config().filter, continents: ['north-america'], includeDependencies: true },
    });
    const qs = buildQuiz(c);
    const s = expireTotal(createSession(c, qs, 0));
    const view = await showSummary(s);
    const index = qs.findIndex((q) => q.subjectId === 'GRL');
    const row = view.container.querySelectorAll('[data-row]')[index] as HTMLElement;
    return { ...view, row };
  }

  test('opens a dialog with names, capital, population and the sovereign state', async () => {
    const { row } = await withGreenland();
    await fireEvent.click(within(row).getByRole('button', { name: 'Scheda paese' }));
    const dialog = screen.getByRole('dialog');
    const text = dialog.textContent!;
    expect(text).toContain('Groenlandia');
    expect(text).toContain('Greenland');
    expect(text).toContain('Nuuk');
    expect(text).toContain(new Intl.NumberFormat('it').format(getCountry('GRL').population));
    expect(text).toContain('Danimarca');
  });
  test('closing returns focus to the button that opened it', async () => {
    const { row } = await withGreenland();
    const opener = within(row).getByRole('button', { name: 'Scheda paese' });
    opener.focus();
    await fireEvent.click(opener);
    await fireEvent.click(screen.getByRole('button', { name: 'Chiudi' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });
  test('Escape closes the card', async () => {
    const { row } = await withGreenland();
    await fireEvent.click(within(row).getByRole('button', { name: 'Scheda paese' }));
    await fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('polish', () => {
  test('document.title follows the language', async () => {
    render(App);
    await tick();
    const it = document.title;
    await fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(document.title).not.toBe(it);
    expect(document.title).toContain('GeoGra');
  });
  test('focus lands on the heading when the summary opens', async () => {
    const { container } = await showSummary(mixedSession());
    expect(document.activeElement).toBe(container.querySelector('h2'));
  });
  test('focus lands on the heading when a quiz opens', async () => {
    const c = config({ count: 3 });
    app.session = createSession(c, buildQuiz(c), Date.now());
    const { container } = render(App);
    await goTo('#/quiz');
    expect(document.activeElement).toBe(container.querySelector('h2'));
  });
});
