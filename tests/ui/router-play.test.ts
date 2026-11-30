// @vitest-environment jsdom
import { tick } from 'svelte';
import { beforeEach, describe, expect, test } from 'vitest';
import { catalogSettings, getCatalogEntry } from '../../src/core/catalog';
import { normalizeSettings, defaultSettings } from '../../src/core/quiz/settings';
import { navigate, router } from '../../src/ui/router.svelte';
import { app, startCatalogQuiz, startQuiz } from '../../src/ui/state.svelte';

const goTo = async (hash: string) => {
  location.hash = hash;
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  await tick();
};

beforeEach(() => {
  app.session = null;
  location.hash = '';
});

describe('play route', () => {
  test('#/play/<id> sets path and arg', async () => {
    await goTo('#/play/capitals');
    expect(router.path).toBe('/play');
    expect(router.arg).toBe('capitals');
  });

  test.each(['#/play', '#/play/', '#/play/nope', '#/play/a/b', '#/play/__proto__'])(
    '%s is Home',
    async (hash) => {
      await goTo(hash);
      expect(router.path).toBe('/');
      expect(router.arg).toBe('');
    },
  );

  test('navigate with an arg writes it to the hash', () => {
    navigate('/play', { arg: 'flags' });
    expect(location.hash).toBe('#/play/flags');
    expect(router.arg).toBe('flags');
    navigate('/');
    expect(router.arg).toBe('');
  });
});

describe('startCatalogQuiz', () => {
  test('unknown id: returns false and starts nothing', () => {
    expect(startCatalogQuiz('nope', 10)).toBe(false);
    expect(app.session).toBeNull();
  });

  test('capitals with 10 questions starts a session and goes to #/quiz', () => {
    expect(startCatalogQuiz('capitals', 10)).toBe(true);
    expect(app.session?.questions).toHaveLength(10);
    expect(router.path).toBe('/quiz');
  });

  test('the typed mode index is applied', () => {
    startCatalogQuiz('capitals', 10, 1);
    expect(app.session?.config.answerModes).toEqual(['typed']);
  });
});

describe('legacy quick-start kinds are unchanged', () => {
  const OLD = {
    capitals: ['capital-of', 'country-of-capital'],
    flags: ['flag-to-country', 'country-to-flag'],
    mixed: ['capital-of', 'country-of-capital', 'flag-to-country', 'country-to-flag'],
  } as const;
  test.each(Object.entries(OLD))('%s', (id, typeIds) => {
    const expected = normalizeSettings({
      ...structuredClone(defaultSettings),
      typeIds: [...typeIds],
    });
    expect(catalogSettings(getCatalogEntry(id)!, 10)).toEqual(expected);
    startQuiz(id as keyof typeof OLD, 'seed1');
    expect(app.session?.config.seed).toBe('seed1');
    expect(app.session?.config.typeIds).toEqual(typeIds);
  });
});
