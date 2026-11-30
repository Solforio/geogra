// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import App from '../../src/App.svelte';
import { catalog } from '../../src/core/catalog';
import en from '../../src/i18n/en.json';
import it from '../../src/i18n/it.json';
import { setLocale } from '../../src/i18n/locale.svelte';
import { app, settingsState } from '../../src/ui/state.svelte';

const goTo = async (hash: string) => {
  location.hash = hash;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  await tick();
};
const open = async (id: string) => {
  render(App);
  await goTo(`#/play/${id}`);
};

beforeEach(() => {
  setLocale('en');
  app.session = null;
  location.hash = '';
});
afterEach(() => cleanup());

describe('locale files', () => {
  test.each(catalog.map((e) => e.id))('%s has a title and description in it and en', (id) => {
    for (const j of [en, it] as Record<string, string>[]) {
      expect(j[`catalog.${id}.title`]).toBeTruthy();
      expect(j[`catalog.${id}.desc`]).toBeTruthy();
    }
  });
});

describe('Play page', () => {
  test('shows the title, description and focuses the heading', async () => {
    await open('capitals');
    const h = await screen.findByRole('heading', { level: 1, name: 'Capitals' });
    expect(screen.getByText(en['catalog.capitals.desc'])).toBeTruthy();
    expect(document.activeElement).toBe(h);
  });

  test('is localized', async () => {
    setLocale('it');
    await open('flags');
    expect(await screen.findByRole('heading', { level: 1, name: 'Bandiere' })).toBeTruthy();
  });

  test('round sizes are toggles with 10 pressed by default', async () => {
    await open('capitals');
    const group = await screen.findByRole('group', { name: 'Number of questions' });
    const buttons = Array.from(group.querySelectorAll('button')).map((b) => b.textContent?.trim());
    expect(buttons).toEqual(['10', '25', '50', 'All']);
    expect(screen.getByRole('button', { name: '10' }).getAttribute('aria-pressed')).toBe('true');
  });

  test('25 then Start builds a 25-question quiz and goes to #/quiz', async () => {
    await open('capitals');
    await fireEvent.click(await screen.findByRole('button', { name: '25' }));
    expect(screen.getByRole('button', { name: '25' }).getAttribute('aria-pressed')).toBe('true');
    await fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(app.session?.questions).toHaveLength(25);
    expect(location.hash).toBe('#/quiz');
  });

  test('shapes: choosing typed starts a typed quiz', async () => {
    await open('shapes');
    await fireEvent.click(await screen.findByRole('button', { name: 'Typed answer' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(app.session?.config.answerModes).toEqual(['typed']);
  });

  test('the answer-type toggle exists for capitals but not for the map quiz', async () => {
    await open('capitals');
    expect(await screen.findByRole('group', { name: 'Answer type' })).toBeTruthy();
    cleanup();
    await goTo('#/');
    await open('map');
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('group', { name: 'Answer type' })).toBeNull();
  });

  test('Customize opens the config screen with this quiz preselected', async () => {
    await open('flags');
    await fireEvent.click(await screen.findByRole('button', { name: 'Customize this quiz' }));
    expect(location.hash).toBe('#/config');
    expect(settingsState.current.typeIds).toEqual(['flag-to-country', 'country-to-flag']);
  });
});
