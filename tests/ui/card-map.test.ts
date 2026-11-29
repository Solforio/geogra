// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import App from '../../src/App.svelte';
import type { Question } from '../../src/core/questions/types';
import { buildQuiz, type QuizConfig } from '../../src/core/quiz/engine';
import {
  createSession,
  expireTotal,
  submitAnswer,
  type QuizSession,
} from '../../src/core/quiz/session';
import { defaultSettings } from '../../src/core/quiz/settings';
import { getCountry } from '../../src/data';
import { setLocale } from '../../src/i18n/locale.svelte';
import { setWorldMapLoader, type WorldMap } from '../../src/map/world';
import { app, mapState, settingsState } from '../../src/ui/state.svelte';
import { syntheticWorld } from '../fixtures/synthetic-map';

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

const flush = async () => {
  await new Promise((r) => setTimeout(r, 0));
  await tick();
};
const goTo = async (hash: string) => {
  location.hash = hash;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  await tick();
};

beforeEach(() => {
  localStorage.clear();
  setLocale('it');
  app.session = null;
  mapState.status = 'idle';
  mapState.world = null;
  Object.assign(settingsState.current, structuredClone(defaultSettings));
  location.hash = '';
  setWorldMapLoader(async () => syntheticWorld());
});
afterEach(() => {
  cleanup();
  setWorldMapLoader(null);
});

const config = (over: Partial<QuizConfig> = {}): QuizConfig => ({
  ...structuredClone(defaultSettings),
  seed: 'card',
  ...over,
});
const showSummary = async (s: QuizSession) => {
  app.session = s;
  const view = render(App);
  await goTo('#/summary');
  return view;
};
const finishedCapitals = () => {
  const c = config({ typeIds: ['capital-of'], count: 3 });
  return expireTotal(createSession(c, buildQuiz(c), 0));
};
const openCardFor = async (container: HTMLElement, subjectId: string, session: QuizSession) => {
  const index = session.questions.findIndex((q) => q.subjectId === subjectId);
  const row = container.querySelectorAll('[data-row]')[index] as HTMLElement;
  await fireEvent.click(within(row).getByRole('button', { name: 'Scheda paese' }));
  await flush();
};

describe('location mini-map on the country card', () => {
  test('the map is requested only when a card opens, and highlights the country', async () => {
    const loader = vi.fn(async () => syntheticWorld());
    setWorldMapLoader(loader);
    const session = finishedCapitals();
    const { container } = await showSummary(session);
    await flush();
    expect(loader).not.toHaveBeenCalled();
    await openCardFor(container, session.questions[0].subjectId, session);
    expect(loader).toHaveBeenCalledTimes(1);
    const dialog = screen.getByRole('dialog');
    const path = dialog.querySelector(`path[data-country-id="${session.questions[0].subjectId}"]`)!;
    expect(path.getAttribute('data-state')).toBe('subject');
    expect(dialog.querySelector('svg g.view')!.getAttribute('transform')).toMatch(/scale\((?!1\))/);
  });
  test('a mini-map is not interactive: no zoom buttons', async () => {
    const session = finishedCapitals();
    const { container } = await showSummary(session);
    await openCardFor(container, session.questions[0].subjectId, session);
    expect(
      within(screen.getByRole('dialog')).queryByRole('button', { name: 'Ingrandisci' }),
    ).toBeNull();
  });
  test('Gibraltar (no polygon) still gets a card with a ring marker', async () => {
    const withoutGibraltar = async (): Promise<WorldMap> => {
      const w = syntheticWorld();
      w.countries.delete('GIB');
      return w;
    };
    setWorldMapLoader(withoutGibraltar);
    const c = config({
      typeIds: ['locate-on-map'],
      answerModes: ['map'],
      count: 'all',
      filter: { ...defaultSettings.filter, includeDependencies: true, continents: ['europe'] },
    });
    const session = expireTotal(createSession(c, buildQuiz(c), 0));
    const { container } = await showSummary(session);
    await openCardFor(container, 'GIB', session);
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Gibilterra');
    expect(dialog.querySelector('circle[data-hit-id="GIB"]')).toBeTruthy();
  });
  test('a map that fails to load is silently omitted and the card still works', async () => {
    setWorldMapLoader(async () => {
      throw new Error('offline');
    });
    const session = finishedCapitals();
    const { container } = await showSummary(session);
    await openCardFor(container, session.questions[0].subjectId, session);
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain(getCountry(session.questions[0].subjectId).names.it);
    expect(dialog.querySelector('svg g.view')).toBeNull();
    await fireEvent.click(within(dialog).getByRole('button', { name: 'Chiudi' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('summary rows for map questions', () => {
  test('a shape row shows a thumbnail whose alt text does not name the country', async () => {
    const c = config({ typeIds: ['shape-to-country'], answerModes: ['mcq'], count: 2 });
    const questions = buildQuiz(c);
    let s = createSession(c, questions, 0);
    for (const q of questions) s = submitAnswer(s, q.correctId, 50, q.id);
    const { container } = await showSummary(s);
    await flush();
    const thumbs = container.querySelectorAll('[data-row] svg.shape');
    expect(thumbs).toHaveLength(2);
    for (const [i, svg] of [...thumbs].entries()) {
      const label = svg.getAttribute('aria-label')!;
      expect(label).toBe('Sagoma della domanda');
      expect(label).not.toContain(getCountry(questions[i].subjectId).names.it);
    }
  });
  test('a locate row shows the prompt and the country that was picked', async () => {
    const c = config({ typeIds: ['locate-on-map'], answerModes: ['map'], count: 2 });
    const questions = buildQuiz(c);
    const wrong = questions[0].correctId === 'FRA' ? 'ESP' : 'FRA';
    let s = createSession(c, questions, 0);
    s = submitAnswer(s, wrong, 50, questions[0].id);
    s = submitAnswer(s, '', 50, questions[1].id);
    const { container } = await showSummary(s);
    const rows = container.querySelectorAll('[data-row]');
    expect(rows[0].textContent).toContain('Clicca');
    expect(rows[0].textContent).toContain(getCountry(wrong).names.it);
    expect(rows[1].textContent).toContain('Nessuna risposta');
  });
  test('the map is not loaded for a summary without shape questions', async () => {
    const loader = vi.fn(async () => syntheticWorld());
    setWorldMapLoader(loader);
    await showSummary(finishedCapitals());
    await flush();
    expect(loader).not.toHaveBeenCalled();
  });
});

describe('question shape used in the tests', () => {
  test('a typed Question stays plain data', () => {
    const q: Question = {
      id: '0:locate-on-map:ITA',
      typeId: 'locate-on-map',
      subjectId: 'ITA',
      promptKind: 'country',
      optionKind: 'country',
      mode: 'map',
      optionIds: [],
      correctId: 'ITA',
    };
    expect(JSON.parse(JSON.stringify(q))).toEqual(q);
  });
});
