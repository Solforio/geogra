// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import App from '../../src/App.svelte';
import { catalog } from '../../src/core/catalog';
import en from '../../src/i18n/en.json';
import { setLocale } from '../../src/i18n/locale.svelte';
import { app } from '../../src/ui/state.svelte';

beforeEach(() => {
  setLocale('en');
  app.session = null;
  location.hash = '';
});
afterEach(() => cleanup());

describe('catalog Home', () => {
  test('exactly one h1', () => {
    render(App);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  test('one card per catalog quiz, in order, linking to its play page', () => {
    render(App);
    const list = screen.getByRole('list', { name: 'Quizzes' });
    const links = within(list).getAllByRole('link');
    expect(links.map((a) => a.getAttribute('href'))).toEqual(catalog.map((e) => `#/play/${e.id}`));
    expect(links.map((a) => a.textContent)).toEqual(
      expect.arrayContaining([expect.stringContaining(en['catalog.capitals.title'])]),
    );
    for (const e of catalog) {
      expect(
        screen.getByRole('link', { name: en[`catalog.${e.id}.title` as keyof typeof en] }),
      ).toBeTruthy();
    }
  });

  test('cards expose their description to assistive tech', () => {
    render(App);
    const link = screen.getByRole('link', { name: 'Capitals' });
    expect(link.getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Capitals' })).toHaveProperty('href');
  });

  test('custom quiz and statistics stay reachable', () => {
    render(App);
    expect(screen.getByRole('link', { name: 'Custom quiz' }).getAttribute('href')).toBe('#/config');
    expect(screen.getByRole('link', { name: 'Statistics' }).getAttribute('href')).toBe('#/stats');
  });

  test('clicking a card opens its play page', async () => {
    const { fireEvent } = await import('@testing-library/svelte');
    render(App);
    await fireEvent.click(screen.getByRole('link', { name: 'Flags' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Flags' })).toBeTruthy();
  });
});
