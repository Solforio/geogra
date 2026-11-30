// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, expect, test, vi } from 'vitest';

vi.mock('../../src/ui/state.svelte', async (orig) => ({
  ...(await orig<typeof import('../../src/ui/state.svelte')>()),
  startCatalogQuiz: () => false,
}));

afterEach(() => cleanup());

test('a quiz that cannot be built shows an alert and stays on the page', async () => {
  const { default: App } = await import('../../src/App.svelte');
  const { setLocale } = await import('../../src/i18n/locale.svelte');
  setLocale('en');
  render(App);
  location.hash = '#/play/capitals';
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  await tick();
  await fireEvent.click(await screen.findByRole('button', { name: 'Start' }));
  expect((await screen.findByRole('alert')).textContent).toContain('No questions');
  expect(location.hash).toBe('#/play/capitals');
});
