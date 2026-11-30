// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, expect, test } from 'vitest';
import App from '../../src/App.svelte';
import { buildQuiz } from '../../src/core/quiz/engine';
import { createSession, isFinished } from '../../src/core/quiz/session';
import { defaultSettings } from '../../src/core/quiz/settings';
import { setLocale } from '../../src/i18n/locale.svelte';
import { app } from '../../src/ui/state.svelte';

beforeEach(() => {
  setLocale('it');
  location.hash = '';
});
afterEach(() => cleanup());

test('time spent loading the Quiz screen is not charged to the first question', async () => {
  const config = {
    ...defaultSettings,
    timer: { mode: 'total' as const, seconds: 30 },
    seed: 'load-delay',
  };
  // The session was created 60 s ago (the Quiz chunk took that long to arrive).
  app.session = createSession(config, buildQuiz(config), Date.now() - 60_000);
  render(App);
  location.hash = '#/quiz';
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  await tick();
  expect(await screen.findByText('Domanda 1 di 10')).toBeTruthy();
  await new Promise((r) => setTimeout(r, 50));
  expect(isFinished(app.session!)).toBe(false);
  expect(location.hash).toBe('#/quiz');
});
