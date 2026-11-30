// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import App from '../../src/App.svelte';
import { buildQuiz } from '../../src/core/quiz/engine';
import { createSession } from '../../src/core/quiz/session';
import { defaultSettings } from '../../src/core/quiz/settings';
import { getCountry } from '../../src/data';
import { capitalName, countryName } from '../../src/i18n';
import { setLocale } from '../../src/i18n/locale.svelte';
import { app, startQuiz } from '../../src/ui/state.svelte';

const goTo = async (hash: string) => {
  location.hash = hash;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  await tick();
};

beforeEach(() => {
  setLocale('it');
  app.session = null;
  location.hash = '';
});
afterEach(() => cleanup());

const optionButton = (container: HTMLElement, id: string) =>
  container.querySelector<HTMLButtonElement>(`[data-option-id="${id}"]`)!;
const status = () => screen.getByRole('status');

describe('home', () => {
  test('shows the quiz cards and switches language', async () => {
    render(App);
    expect(screen.getByRole('link', { name: 'Capitali' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Bandiere' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Misto' })).toBeTruthy();
    expect(screen.getByText('Impara la geografia con i quiz')).toBeTruthy();
    await fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(screen.getByText('Learn geography with quizzes')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Capitals' })).toBeTruthy();
  });
});

describe('quiz flow', () => {
  test('plays a capitals quiz with feedback, summary and play again', async () => {
    const { container } = render(App);
    await fireEvent.click(screen.getByRole('link', { name: 'Capitali' }));
    await fireEvent.click(await screen.findByRole('button', { name: 'Inizia' }));
    expect(screen.getByText('Domanda 1 di 10')).toBeTruthy();
    expect(container.querySelectorAll('[data-option-id]')).toHaveLength(4);

    for (let i = 0; i < 10; i++) {
      const q = app.session!.questions[i];
      expect(screen.getByText(`Domanda ${i + 1} di 10`)).toBeTruthy();
      if (i === 1) {
        const wrongId = q.optionIds.find((id) => id !== q.correctId)!;
        await fireEvent.click(optionButton(container, wrongId));
        expect(status().textContent).toContain('✗');
        expect(status().textContent).toContain('Sbagliato');
      } else {
        await fireEvent.click(optionButton(container, q.correctId));
        expect(status().textContent).toContain('✓');
        expect(status().textContent).toContain('Corretto!');
      }
      for (const b of container.querySelectorAll<HTMLButtonElement>('[data-option-id]')) {
        expect(b.disabled).toBe(true);
      }
      await fireEvent.click(screen.getByRole('button', { name: i === 9 ? 'Fine' : 'Avanti' }));
    }

    expect(location.hash).toBe('#/summary');
    expect(screen.getByText('9 su 10')).toBeTruthy();
    expect(container.querySelectorAll('[data-mistake]')).toHaveLength(1);
    await fireEvent.click(screen.getByRole('button', { name: 'Gioca ancora' }));
    expect(screen.getByRole('link', { name: 'Capitali' })).toBeTruthy();
    expect(app.session).toBeNull();
  });

  test('switching language mid-quiz keeps the question and re-renders labels', async () => {
    const { container } = render(App);
    startQuiz('capitals', 'lang-switch');
    await tick();
    const ids = () =>
      [...container.querySelectorAll('[data-option-id]')].map((e) =>
        e.getAttribute('data-option-id'),
      );
    for (let i = 0; i < 2; i++) {
      await fireEvent.click(optionButton(container, app.session!.questions[i].correctId));
      await fireEvent.click(screen.getByRole('button', { name: 'Avanti' }));
    }
    const q = app.session!.questions[2];
    const subject = getCountry(q.subjectId);
    const label = (kind: string, id: string, l: 'it' | 'en') =>
      kind === 'capital' ? capitalName(getCountry(id), l) : countryName(getCountry(id), l);
    const before = ids();
    const sessionBefore = app.session;
    expect(optionButton(container, q.correctId).textContent).toContain(
      label(q.optionKind, q.correctId, 'it'),
    );
    // Switch through the real UI (the toggle must be reachable mid-quiz).
    await fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(ids()).toEqual(before);
    expect(app.session).toBe(sessionBefore);
    expect(screen.getByText('Question 3 of 10')).toBeTruthy();
    expect(optionButton(container, q.correctId).textContent).toContain(
      label(q.optionKind, q.correctId, 'en'),
    );
    const prompt = container.querySelector('h2')!.textContent!;
    expect(prompt).toContain(
      q.promptKind === 'capital' ? capitalName(subject, 'en') : countryName(subject, 'en'),
    );
  });

  test('flag question image is lazy and its alt does not reveal the country', async () => {
    const config = {
      ...defaultSettings,
      seed: 'flag',
      typeIds: ['flag-to-country' as const],
      count: 3,
    };
    app.session = createSession(config, buildQuiz(config), Date.now());
    const { container } = render(App);
    await goTo('#/quiz');
    const subject = getCountry(app.session.questions[0].subjectId);
    const img = container.querySelector<HTMLImageElement>('img[data-prompt-flag]')!;
    expect(img.getAttribute('src')).toMatch(new RegExp(`flags/${subject.id}\\.svg$`));
    expect(img.getAttribute('loading')).toBe('lazy');
    expect(img.getAttribute('alt')).toBe('Bandiera da riconoscere');
    expect(img.getAttribute('alt')).not.toContain(subject.names.it);
  });
});

describe('routing guards', () => {
  test.each(['#/quiz', '#/summary'])('%s with no session redirects home', async (hash) => {
    render(App);
    await goTo(hash);
    await waitFor(() => expect(location.hash).toBe('#/'));
    expect(screen.getByRole('link', { name: 'Capitali' })).toBeTruthy();
  });
  test('guard redirects replace history instead of pushing (no back-button trap)', async () => {
    render(App);
    location.hash = '#/summary';
    const lengthAfterVisit = history.length;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    await waitFor(() => expect(location.hash).toBe('#/'));
    expect(history.length).toBe(lengthAfterVisit);
  });
  test('#/summary with an unfinished session redirects to #/quiz', async () => {
    const config = {
      ...defaultSettings,
      seed: 's',
      typeIds: ['capital-of' as const],
      count: 3,
    };
    app.session = createSession(config, buildQuiz(config), Date.now());
    render(App);
    await goTo('#/summary');
    await waitFor(() => expect(location.hash).toBe('#/quiz'));
  });
  test('unknown hash shows home', async () => {
    render(App);
    await goTo('#/nonsense');
    expect(screen.getByRole('link', { name: 'Capitali' })).toBeTruthy();
  });
});
