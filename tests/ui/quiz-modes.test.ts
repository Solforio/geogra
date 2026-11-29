// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import App from '../../src/App.svelte';
import { buildQuiz } from '../../src/core/quiz/engine';
import { createSession, expireTotal } from '../../src/core/quiz/session';
import { defaultSettings, type QuizSettings } from '../../src/core/quiz/settings';
import { getCountry } from '../../src/data';
import { capitalName } from '../../src/i18n';
import { setLocale } from '../../src/i18n/locale.svelte';
import { app, settingsState, startQuizWith } from '../../src/ui/state.svelte';

const goToHash = async (hash: string) => {
  location.hash = hash;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  await tick();
};

const T0 = new Date('2026-01-01T00:00:00Z');

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  localStorage.clear();
  setLocale('it');
  app.session = null;
  Object.assign(settingsState.current, structuredClone(defaultSettings));
  location.hash = '';
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const begin = async (over: Partial<QuizSettings>, seed = 'm2ui') => {
  const view = render(App);
  startQuizWith({ ...structuredClone(defaultSettings), ...over }, seed);
  await tick();
  return view;
};
const advance = async (ms: number) => {
  await vi.advanceTimersByTimeAsync(ms);
  await tick();
};
const typedInput = () => screen.getByLabelText('La tua risposta') as HTMLInputElement;
const status = () => screen.getByRole('status');
const optionButton = (container: HTMLElement, id: string) =>
  container.querySelector<HTMLButtonElement>(`[data-option-id="${id}"]`)!;
const capitalOf = (q: { subjectId: string }) => getCountry(q.subjectId).capitals[0].names.en;

const typedCapitals: Partial<QuizSettings> = { typeIds: ['capital-of'], answerModes: ['typed'] };

describe('typed answers', () => {
  test('accepts a correct answer with different case, spaces and accents', async () => {
    await begin(typedCapitals);
    const q = app.session!.questions[0];
    await fireEvent.input(typedInput(), { target: { value: `  ${capitalOf(q).toUpperCase()} ` } });
    await fireEvent.click(screen.getByRole('button', { name: 'Rispondi' }));
    expect(app.session!.answers[0].correct).toBe(true);
    expect(status().textContent).toContain('Corretto!');
  });
  test('a wrong answer shows the correct one', async () => {
    await begin(typedCapitals);
    const q = app.session!.questions[0];
    await fireEvent.input(typedInput(), { target: { value: 'zzzzzzzz' } });
    await fireEvent.click(screen.getByRole('button', { name: 'Rispondi' }));
    expect(app.session!.answers[0].correct).toBe(false);
    expect(status().textContent).toContain('Sbagliato');
    expect(status().textContent).toContain(capitalName(getCountry(q.subjectId), 'it'));
  });
  test('whitespace-only input keeps Submit disabled and submitting does nothing', async () => {
    const { container } = await begin(typedCapitals);
    await fireEvent.input(typedInput(), { target: { value: '   ' } });
    expect((screen.getByRole('button', { name: 'Rispondi' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    await fireEvent.submit(container.querySelector('form')!);
    expect(app.session!.answers).toHaveLength(0);
  });
  test('pressing Enter twice records exactly one answer', async () => {
    const { container } = await begin(typedCapitals);
    const q = app.session!.questions[0];
    await fireEvent.input(typedInput(), { target: { value: capitalOf(q) } });
    const form = container.querySelector('form')!;
    await fireEvent.submit(form);
    await fireEvent.submit(form);
    expect(app.session!.answers).toHaveLength(1);
  });
  test('"Non lo so" records an empty wrong answer', async () => {
    await begin(typedCapitals);
    await fireEvent.click(screen.getByRole('button', { name: 'Non lo so' }));
    expect(app.session!.answers[0]).toMatchObject({ given: '', correct: false, timedOut: false });
  });
  test('switching language mid-quiz keeps the question and re-renders the prompt', async () => {
    const { container } = await begin(typedCapitals);
    const before = app.session;
    expect(container.querySelector('h2')!.textContent).toContain('Qual è la capitale di');
    await fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(container.querySelector('h2')!.textContent).toContain('What is the capital of');
    expect(app.session).toBe(before);
  });
});

describe('true/false', () => {
  test('the Vero/Falso buttons record the right correctness', async () => {
    const { container } = await begin({ typeIds: ['capital-of'], answerModes: ['boolean'] });
    const q = app.session!.questions[0];
    await fireEvent.click(optionButton(container, String(q.expected)));
    expect(app.session!.answers[0].correct).toBe(true);
    expect(container.querySelector('h2')!.textContent).toMatch(/è /);
  });
});

describe('timers', () => {
  test('the timer element exists only when a timer is on and is not a live region', async () => {
    await begin({});
    expect(screen.queryByRole('timer')).toBeNull();
    cleanup();
    await begin({ timer: { mode: 'perQuestion', seconds: 20 } });
    const timer = screen.getByRole('timer');
    expect(timer.getAttribute('aria-live')).toBeNull();
    expect(timer.textContent).toContain('0:20');
  });
  test('per-question timer: expiry records a timed-out wrong answer and a late click is ignored', async () => {
    const { container } = await begin({ timer: { mode: 'perQuestion', seconds: 20 } });
    const q = app.session!.questions[0];
    await advance(20_000);
    expect(app.session!.answers).toHaveLength(1);
    expect(app.session!.answers[0]).toMatchObject({ given: null, correct: false, timedOut: true });
    expect(status().textContent).toContain('Tempo scaduto');
    await fireEvent.click(optionButton(container, q.correctId));
    expect(app.session!.answers).toHaveLength(1);
  });
  test('race: answering at 19.9 s then the timer firing at 20 s records only the answer', async () => {
    const { container } = await begin({ timer: { mode: 'perQuestion', seconds: 20 } });
    const q = app.session!.questions[0];
    await advance(19_900);
    await fireEvent.click(optionButton(container, q.correctId));
    await advance(300);
    expect(app.session!.answers).toHaveLength(1);
    expect(app.session!.answers[0].timedOut).toBe(false);
  });
  test('total timer expiring mid-quiz goes to the summary with the rest counted wrong', async () => {
    const { container } = await begin({ timer: { mode: 'total', seconds: 30 } });
    const q = app.session!.questions[0];
    await fireEvent.click(optionButton(container, q.correctId));
    await advance(30_000);
    expect(location.hash).toBe('#/summary');
    expect(app.session!.answers).toHaveLength(app.session!.questions.length);
    expect(app.session!.answers.slice(1).every((a) => a.timedOut && !a.correct)).toBe(true);
  });
});

describe('timeout with feedback "end"', () => {
  test('a per-question timeout auto-advances instead of leaving the quiz stuck', async () => {
    await begin({ timer: { mode: 'perQuestion', seconds: 5 }, feedback: 'end', count: 3 });
    await advance(5_000);
    expect(app.session!.answers).toHaveLength(1);
    expect(screen.getByText('Domanda 2 di 3')).toBeTruthy();
    await advance(5_000);
    expect(screen.getByText('Domanda 3 di 3')).toBeTruthy();
  });
  test('the last question timing out reaches the summary', async () => {
    await begin({ timer: { mode: 'perQuestion', seconds: 5 }, feedback: 'end', count: 2 });
    await advance(5_000);
    await advance(5_000);
    expect(location.hash).toBe('#/summary');
    expect(app.session!.answers).toHaveLength(2);
  });
});

describe('going back to a finished quiz', () => {
  test('opening #/quiz for a finished session redirects to the summary', async () => {
    const config = { ...structuredClone(defaultSettings), seed: 'fin', count: 3 };
    const questions = buildQuiz(config);
    app.session = expireTotal(createSession(config, questions, Date.now()));
    render(App);
    await goToHash('#/quiz');
    expect(location.hash).toBe('#/summary');
  });
});

describe('feedback modes', () => {
  test('feedback "end": no correctness feedback, the next question shows immediately', async () => {
    const { container } = await begin({ feedback: 'end' });
    const q = app.session!.questions[0];
    await fireEvent.click(optionButton(container, q.correctId));
    expect(screen.getByText('Domanda 2 di 10')).toBeTruthy();
    expect(status().textContent).not.toContain('Corretto');
    expect(status().textContent).not.toContain('Sbagliato');
    expect(status().textContent).toContain('Risposta registrata');
    expect(app.session!.answers).toHaveLength(1);
  });
  test('sudden death: a wrong answer shows feedback, then Finish leads to the summary', async () => {
    const { container } = await begin({ suddenDeath: true, feedback: 'end' });
    const q = app.session!.questions[0];
    const wrong = q.optionIds.find((id) => id !== q.correctId)!;
    await fireEvent.click(optionButton(container, wrong));
    expect(status().textContent).toContain('Sbagliato');
    await fireEvent.click(screen.getByRole('button', { name: 'Fine' }));
    expect(location.hash).toBe('#/summary');
    expect(app.session!.answers).toHaveLength(1);
  });
});
