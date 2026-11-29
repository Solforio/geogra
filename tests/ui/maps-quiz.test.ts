// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import App from '../../src/App.svelte';
import type { Question } from '../../src/core/questions/types';
import { createSession } from '../../src/core/quiz/session';
import { defaultSettings, type QuizSettings } from '../../src/core/quiz/settings';
import { getCountry } from '../../src/data';
import { countryName, translate } from '../../src/i18n';
import { setLocale } from '../../src/i18n/locale.svelte';
import { setWorldMapLoader } from '../../src/map/world';
import { promptShapeId, promptText } from '../../src/ui/question-text';
import { app, mapState, settingsState, startQuizWith } from '../../src/ui/state.svelte';
import { syntheticWorld } from '../fixtures/synthetic-map';

const T0 = new Date('2026-01-01T00:00:00Z');
const world = syntheticWorld();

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
  vi.useRealTimers();
  setWorldMapLoader(null);
});

const flush = async () => {
  await new Promise((r) => setTimeout(r, 0));
  await tick();
};
const advance = async (ms: number) => {
  await vi.advanceTimersByTimeAsync(ms);
  await tick();
};
const goTo = async (hash: string) => {
  location.hash = hash;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  await tick();
};
const settings = (over: Partial<QuizSettings>): QuizSettings => ({
  ...structuredClone(defaultSettings),
  ...over,
});
const begin = async (over: Partial<QuizSettings>, seed = 'maps') => {
  const view = render(App);
  startQuizWith(settings(over), seed);
  await flush();
  return view;
};
const manualQuiz = async (
  q: Partial<Question> & { subjectId: string },
  over: Partial<QuizSettings> = {},
) => {
  const config = { ...settings(over), seed: 'manual' };
  const question = {
    id: `0:${q.typeId}:${q.subjectId}`,
    promptKind: 'country',
    optionKind: 'country',
    optionIds: [],
    correctId: q.subjectId,
    ...q,
  } as Question;
  app.session = createSession(config, [question], Date.now());
  const view = render(App);
  await goTo('#/quiz');
  await flush();
  return view;
};
const path = (c: HTMLElement, id: string) =>
  c.querySelector<SVGPathElement>(`path[data-country-id="${id}"]`)!;
const click = (el: Element) => fireEvent.click(el, { clientX: 0, clientY: 0 });
const status = () => screen.getByRole('status');
const locate: Partial<QuizSettings> = {
  typeIds: ['locate-on-map'],
  answerModes: ['map'],
  count: 3,
};

describe('shape questions', () => {
  test('a shape quiz shows a labeled silhouette and country options', async () => {
    const { container } = await begin({
      typeIds: ['shape-to-country'],
      answerModes: ['mcq'],
      count: 3,
    });
    const svg = container.querySelector('svg[role="img"]')!;
    expect(svg.getAttribute('aria-label')).toBe('Sagoma da riconoscere');
    expect(container.querySelectorAll('[data-option-id]')).toHaveLength(4);
  });
});

describe('locate on the map', () => {
  test('shows the map, a click on the right country is correct and highlighted', async () => {
    const { container } = await begin(locate);
    expect(container.querySelectorAll('path[data-country-id]')).toHaveLength(world.countries.size);
    const q = app.session!.questions[0];
    await click(path(container, q.correctId));
    expect(app.session!.answers[0]).toMatchObject({ given: q.correctId, correct: true });
    expect(status().textContent).toContain('✓');
    expect(path(container, q.correctId).getAttribute('data-state')).toBe('correct');
  });
  test('a wrong click is recorded and both countries are highlighted', async () => {
    const { container } = await begin(locate);
    const q = app.session!.questions[0];
    const other = ['JPN', 'BRA'].find((id) => id !== q.correctId)!;
    await click(path(container, other));
    expect(app.session!.answers[0]).toMatchObject({ given: other, correct: false });
    expect(status().textContent).toContain('✗');
    expect(path(container, q.correctId).getAttribute('data-state')).toBe('correct');
    expect(path(container, other).getAttribute('data-state')).toBe('wrong');
  });
  test('a sovereign-only quiz counts a click on French Guiana as France', async () => {
    const { container } = await manualQuiz({
      typeId: 'locate-on-map',
      subjectId: 'FRA',
      mode: 'map',
    });
    await click(path(container, 'GUF'));
    expect(app.session!.answers[0]).toMatchObject({ given: 'FRA', correct: true });
  });
  test('with dependencies included a click on French Guiana answers French Guiana', async () => {
    const filter = { ...defaultSettings.filter, includeDependencies: true };
    const { container } = await manualQuiz(
      { typeId: 'locate-on-map', subjectId: 'GUF', mode: 'map' },
      { filter },
    );
    await click(path(container, 'GUF'));
    expect(app.session!.answers[0]).toMatchObject({ given: 'GUF', correct: true });
  });
  test('the keyboard cursor answers without any pointer', async () => {
    await begin(locate);
    const map = screen.getByRole('application', { name: 'Mappa del mondo' });
    map.focus();
    await fireEvent.keyDown(map, { key: 'ArrowRight' });
    await fireEvent.keyDown(map, { key: 'Enter' });
    expect(app.session!.answers).toHaveLength(1);
    expect(app.session!.answers[0].given).toMatch(/^[A-Z]{3}$/);
  });
  test('"Non lo so" records an empty wrong answer', async () => {
    await begin(locate);
    await fireEvent.click(screen.getByRole('button', { name: 'Non lo so' }));
    expect(app.session!.answers[0]).toMatchObject({ given: '', correct: false });
  });
  test('a drag on the map does not answer', async () => {
    const { container } = await begin(locate);
    await fireEvent.click(screen.getByRole('button', { name: 'Ingrandisci' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Ingrandisci' }));
    const p = path(container, 'ITA');
    await fireEvent.pointerDown(p, { pointerId: 1, clientX: 300, clientY: 150, button: 0 });
    await fireEvent.pointerMove(p, { pointerId: 1, clientX: 320, clientY: 150 });
    await fireEvent.pointerUp(p, { pointerId: 1, clientX: 320, clientY: 150 });
    await fireEvent.click(p, { clientX: 320, clientY: 150 });
    expect(app.session!.answers).toHaveLength(0);
  });
  test('a click on the neutral area does nothing', async () => {
    const { container } = await begin(locate);
    await click(container.querySelector('path.neutral')!);
    expect(app.session!.answers).toHaveLength(0);
  });
});

describe('continent and neighbor questions', () => {
  test('continent options are continent names, feedback and summary show them', async () => {
    const { container } = await begin({
      typeIds: ['continent-of'],
      answerModes: ['mcq'],
      count: 3,
    });
    const questions = app.session!.questions;
    const label = (id: string) => translate('it', `continent.${id}`);
    const q0 = questions[0];
    const texts = [...container.querySelectorAll('[data-option-id]')].map((b) =>
      b.textContent!.trim(),
    );
    expect(texts).toContain(label(q0.correctId));
    for (const q of questions) {
      const wrong = [...container.querySelectorAll<HTMLElement>('[data-option-id]')].find(
        (b) => b.getAttribute('data-option-id') !== q.correctId,
      )!;
      await fireEvent.click(wrong);
      expect(status().textContent).toContain('Sbagliato');
      expect(status().textContent).toContain(label(q.correctId));
      const next =
        screen.queryByRole('button', { name: 'Avanti' }) ??
        screen.getByRole('button', { name: 'Fine' });
      await fireEvent.click(next);
    }
    expect(location.hash).toBe('#/summary');
    expect(container.textContent).toContain(label(q0.correctId));
  });
  test('a neighbor quiz shows the neighbor as the right answer', async () => {
    const { container } = await begin({ typeIds: ['neighbor-of'], answerModes: ['mcq'], count: 3 });
    const q = app.session!.questions[0];
    const wrong = [...container.querySelectorAll<HTMLElement>('[data-option-id]')].find(
      (b) => b.getAttribute('data-option-id') !== q.correctId,
    )!;
    await fireEvent.click(wrong);
    expect(status().textContent).toContain(countryName(getCountry(q.correctId), 'it'));
  });
});

describe('prompt texts', () => {
  const base = { id: 'x', optionKind: 'country', promptKind: 'country', optionIds: [] } as const;
  const q = (over: Partial<Question>) =>
    ({ ...base, mode: 'mcq', correctId: 'ITA', subjectId: 'ITA', ...over }) as Question;
  test('continent, neighbor, shape and locate prompts in both languages', () => {
    expect(promptText(q({ typeId: 'continent-of' }), 'it')).toBe(
      'In quale continente si trova Italia?',
    );
    expect(promptText(q({ typeId: 'continent-of' }), 'en')).toBe('Which continent is Italy in?');
    expect(promptText(q({ typeId: 'neighbor-of' }), 'it')).toBe(
      'Quale di questi stati confina con Italia?',
    );
    expect(promptText(q({ typeId: 'neighbor-of' }), 'en')).toBe(
      'Which of these countries borders Italy?',
    );
    expect(promptText(q({ typeId: 'shape-to-country' }), 'it')).toBe(
      'Di quale stato è questa sagoma?',
    );
    expect(promptText(q({ typeId: 'shape-to-country' }), 'en')).toBe(
      'Which country has this shape?',
    );
    expect(promptText(q({ typeId: 'locate-on-map', mode: 'map' }), 'it')).toBe(
      'Clicca Italia sulla mappa',
    );
    expect(promptText(q({ typeId: 'locate-on-map', mode: 'map' }), 'en')).toBe(
      'Click Italy on the map',
    );
  });
  test('boolean statements in both languages', () => {
    const b = (over: Partial<Question>) => q({ mode: 'boolean', ...over });
    expect(promptText(b({ typeId: 'continent-of', candidateId: 'europe' }), 'it')).toBe(
      'Italia si trova in Europa?',
    );
    expect(promptText(b({ typeId: 'continent-of', candidateId: 'europe' }), 'en')).toBe(
      'Is Italy in Europe?',
    );
    expect(promptText(b({ typeId: 'neighbor-of', candidateId: 'FRA' }), 'it')).toBe(
      'Italia confina con Francia?',
    );
    expect(promptText(b({ typeId: 'neighbor-of', candidateId: 'FRA' }), 'en')).toBe(
      'Does Italy border France?',
    );
    expect(promptText(b({ typeId: 'shape-to-country', candidateId: 'FRA' }), 'it')).toBe(
      'Questa è la sagoma di Francia?',
    );
    expect(promptText(b({ typeId: 'shape-to-country', candidateId: 'FRA' }), 'en')).toBe(
      'Is this the shape of France?',
    );
  });
});

describe('boolean shape questions', () => {
  test('the statement names the candidate and the silhouette shown is the subject (so true/false is consistent)', () => {
    const q = {
      id: 'x',
      typeId: 'shape-to-country',
      mode: 'boolean',
      subjectId: 'ITA',
      candidateId: 'FRA',
      expected: false,
      correctId: 'ITA',
      promptKind: 'shape',
      optionKind: 'country',
      optionIds: [],
    } as Question;
    expect(promptShapeId(q)).toBe('ITA');
    expect(promptText(q, 'it')).toBe('Questa è la sagoma di Francia?');
  });
});

describe('mixed sessions and returning to a quiz', () => {
  const twoQuestions = async (over: Partial<QuizSettings> = {}) => {
    const config = { ...settings(over), seed: 'mixed' };
    const questions: Question[] = [
      {
        id: '0:continent-of:ITA',
        typeId: 'continent-of',
        subjectId: 'ITA',
        promptKind: 'country',
        optionKind: 'continent',
        mode: 'mcq',
        optionIds: ['europe', 'asia', 'africa', 'oceania'],
        correctId: 'europe',
      },
      {
        id: '1:locate-on-map:FRA',
        typeId: 'locate-on-map',
        subjectId: 'FRA',
        promptKind: 'country',
        optionKind: 'country',
        mode: 'map',
        optionIds: [],
        correctId: 'FRA',
      },
    ];
    app.session = createSession(config, questions, Date.now());
    const view = render(App);
    await goTo('#/quiz');
    await flush();
    return view;
  };

  test('when the map fails, the questions that do not need it still work; the map question shows the error', async () => {
    setWorldMapLoader(async () => {
      throw new Error('offline');
    });
    const { container } = await twoQuestions();
    expect(container.querySelectorAll('[data-option-id]')).toHaveLength(4);
    await fireEvent.click(container.querySelector('[data-option-id="europe"]')!);
    expect(status().textContent).toContain('Corretto');
    await fireEvent.click(screen.getByRole('button', { name: 'Avanti' }));
    expect(screen.getByText('Non riesco a caricare la mappa.')).toBeTruthy();
    setWorldMapLoader(async () => syntheticWorld());
    await fireEvent.click(screen.getByRole('button', { name: 'Riprova' }));
    await flush();
    expect(container.querySelectorAll('path[data-country-id]').length).toBeGreaterThan(0);
  });
  test('the clocks are not reset when the player leaves and comes back', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    render(App);
    startQuizWith(settings({ ...locate, timer: { mode: 'perQuestion', seconds: 20 } }), 'back');
    await advance(0);
    await advance(8_000);
    const before = { s: app.session!.startedAt, q: app.session!.questionStartedAt };
    await goTo('#/');
    await goTo('#/quiz');
    await advance(0);
    expect(app.session!.startedAt).toBe(before.s);
    expect(app.session!.questionStartedAt).toBe(before.q);
  });
});

describe('loading the map', () => {
  const slowLoader = (ms: number) => () =>
    new Promise<ReturnType<typeof syntheticWorld>>((resolve) =>
      setTimeout(() => resolve(syntheticWorld()), ms),
    );
  const beginFake = async (over: Partial<QuizSettings>) => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    const view = render(App);
    startQuizWith(settings(over), 'slow');
    await advance(0);
    return view;
  };

  test('a loading message shows first, then the map; the per-question timer starts full', async () => {
    setWorldMapLoader(slowLoader(2000));
    const { container } = await beginFake({
      ...locate,
      timer: { mode: 'perQuestion', seconds: 20 },
    });
    expect(screen.getByText('Caricamento della mappa…')).toBeTruthy();
    expect(screen.queryByRole('timer')).toBeNull();
    await advance(2000);
    expect(container.querySelectorAll('path[data-country-id]').length).toBeGreaterThan(0);
    expect(screen.getByRole('timer').textContent).toContain('0:20');
  });
  test('a load slower than the total timer never expires the quiz', async () => {
    setWorldMapLoader(slowLoader(40_000));
    await beginFake({ ...locate, timer: { mode: 'total', seconds: 30 } });
    await advance(35_000);
    expect(screen.getByText('Caricamento della mappa…')).toBeTruthy();
    expect(app.session!.answers).toHaveLength(0);
    expect(location.hash).toBe('#/quiz');
    await advance(5_000);
    expect(app.session!.answers).toHaveLength(0);
    expect(location.hash).toBe('#/quiz');
    expect(screen.getByRole('timer').textContent).toContain('0:30');
  });
  test('a failed load shows an error and Retry recovers', async () => {
    setWorldMapLoader(async () => {
      throw new Error('offline');
    });
    const { container } = await begin(locate);
    expect(screen.getByText('Non riesco a caricare la mappa.')).toBeTruthy();
    setWorldMapLoader(async () => syntheticWorld());
    await fireEvent.click(screen.getByRole('button', { name: 'Riprova' }));
    await flush();
    expect(container.querySelectorAll('path[data-country-id]').length).toBeGreaterThan(0);
  });
  test('a quiz without map questions never loads the map', async () => {
    const loader = vi.fn(async () => syntheticWorld());
    setWorldMapLoader(loader);
    const { container } = await begin({ typeIds: ['capital-of'], answerModes: ['mcq'], count: 3 });
    expect(container.querySelector('[data-option-id]')).toBeTruthy();
    expect(loader).not.toHaveBeenCalled();
  });
});
