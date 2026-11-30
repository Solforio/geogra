// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import App from '../../src/App.svelte';
import type { AnswerSummary, SessionRecord } from '../../src/core/stats/record';
import { setLocale } from '../../src/i18n/locale.svelte';
import { clearHistory, resetHistoryForTests, saveMany } from '../../src/storage/history';
import { app } from '../../src/ui/state.svelte';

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
const a = (
  subjectId: string,
  correct: boolean,
  ms = 2000,
  typeId: AnswerSummary['typeId'] = 'capital-of',
  timedOut = false,
): AnswerSummary => ({ typeId, mode: 'mcq', subjectId, correct, ms, timedOut });
const rec = (
  id: string,
  finishedAt: number,
  answers: AnswerSummary[],
  suddenDeath = false,
): SessionRecord => ({
  schemaVersion: 1,
  id,
  startedAt: finishedAt - 1000,
  finishedAt,
  seed: id,
  datasetVersion: 'v',
  suddenDeath,
  answers,
});
const day = (d: number) => Date.UTC(2026, 10, d, 12);
const seed = () =>
  saveMany([
    rec('s1', day(1), [
      a('ITA', true, 1000),
      a('FRA', false, 3000),
      a('JPN', true, 2000, 'flag-to-country'),
    ]),
    rec('s2', day(2), [a('FRA', false, 0, 'capital-of', true), a('ITA', true, 1000)], true),
    rec('s3', day(3), [a('FRA', true, 1000), a('JPN', true, 1000, 'flag-to-country')]),
  ]);

beforeEach(async () => {
  localStorage.clear();
  setLocale('it');
  app.session = null;
  await clearHistory();
  resetHistoryForTests();
  location.hash = '';
});
afterEach(cleanup);

const open = async () => {
  const view = render(App);
  await goTo('#/stats');
  return view;
};

describe('statistics screen', () => {
  test('Home has a Statistics link that opens the screen', async () => {
    render(App);
    await fireEvent.click(screen.getByRole('link', { name: 'Statistiche' }));
    await waitFor(() => expect(location.hash).toBe('#/stats'));
    expect(await screen.findByRole('heading', { name: 'Statistiche' })).toBeTruthy();
  });

  test('empty history shows the empty message and the privacy note', async () => {
    await open();
    expect(await screen.findByText(/Nessun quiz completato/)).toBeTruthy();
    expect(screen.getByText(/restano su questo dispositivo/)).toBeTruthy();
  });

  test('shows totals, per-type and per-continent tables', async () => {
    await seed();
    await open();
    const types = await screen.findByRole('table', { name: 'Per tipo di domanda' });
    const capital = within(types).getByRole('row', { name: /Stato → capitale/ });
    // capital-of: ITA ok, FRA wrong, FRA timeout, ITA ok, FRA ok -> 3/5, avg of in-time answers (1+3+1+1)/4
    expect(capital.textContent).toContain('60%');
    expect(capital.textContent).toContain('5');
    expect(capital.textContent).toContain('1,5 s');
    const flag = within(types).getByRole('row', { name: /Bandiera → stato/ });
    expect(flag.textContent).toContain('100%');
    const continents = screen.getByRole('table', { name: 'Per continente' });
    expect(within(continents).getByRole('row', { name: /Europa/ }).textContent).toContain('60%'); // 3/5
    expect(within(continents).getByRole('row', { name: /Asia/ }).textContent).toContain('100%');
    expect(screen.getByText(/3 quiz/)).toBeTruthy();
  });

  test('lists the most missed countries and opens their card', async () => {
    await seed();
    await open();
    const list = await screen.findByRole('list', { name: 'Da ripassare' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(1);
    expect(items[0].textContent).toContain('Francia');
    expect(items[0].textContent).toContain('2');
    await fireEvent.click(within(items[0]).getByRole('button', { name: /Francia/ }));
    expect(document.querySelector('dialog.card')).toBeTruthy();
  });

  test('names follow the active language', async () => {
    await seed();
    setLocale('en');
    await open();
    const list = await screen.findByRole('list', { name: 'To review' });
    expect(list.textContent).toContain('France');
  });

  test('trend is an image with a text alternative', async () => {
    await seed();
    await open();
    const trend = await screen.findByRole('img', { name: /Andamento/ });
    expect(trend.querySelector('polyline')).toBeTruthy();
    expect(trend.getAttribute('aria-label')).toMatch(/67%.*100%/); // first -> last session
  });

  test('recent sessions: newest first with date, score, types and sudden-death marker', async () => {
    await seed();
    await open();
    const list = await screen.findByRole('list', { name: 'Ultimi quiz' });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    expect(items[0].textContent).toContain('2 su 2'); // s3
    expect(items[0].textContent).toContain('Bandiera → stato');
    expect(items[1].textContent).toContain('A oltranza'); // s2
    expect(items[1].textContent).toContain('1 su 2');
    const date = new Intl.DateTimeFormat('it', { dateStyle: 'medium' }).format(new Date(day(3)));
    expect(items[0].textContent).toContain(date);
  });

  test('caps the recent list at 20 sessions', async () => {
    await saveMany(
      Array.from({ length: 25 }, (_, i) => rec(`m${i}`, day(1) + i * 1000, [a('ITA', true)])),
    );
    await open();
    const list = await screen.findByRole('list', { name: 'Ultimi quiz' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(20);
  });

  test('records of a country no longer in the dataset do not break the screen', async () => {
    await saveMany([rec('old', day(1), [a('ZZZ', false), a('ZZZ', false), a('ITA', true)])]);
    await open();
    expect(await screen.findByRole('table', { name: 'Per continente' })).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Da ripassare' })).toBeNull();
  });

  test('storage unavailable shows a notice', async () => {
    const saved = globalThis.indexedDB;
    // @ts-expect-error simulate a browser without IndexedDB
    delete globalThis.indexedDB;
    try {
      resetHistoryForTests();
      await open();
      expect(await screen.findByText(/archivio non è disponibile/)).toBeTruthy();
    } finally {
      globalThis.indexedDB = saved;
      resetHistoryForTests();
    }
  });

  test('updates when the history changes', async () => {
    await open();
    await screen.findByText(/Nessun quiz completato/);
    await seed();
    const { historyState } = await import('../../src/ui/state.svelte');
    historyState.revision++;
    await waitFor(() =>
      expect(screen.getByRole('table', { name: 'Per tipo di domanda' })).toBeTruthy(),
    );
  });
});
