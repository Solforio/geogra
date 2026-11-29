// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest';
import en from '../../src/i18n/en.json';
import it from '../../src/i18n/it.json';
import { capitalName, countryName, translate } from '../../src/i18n';
import { getCountry } from '../../src/data';

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetModules();
});

describe('translate', () => {
  test('interpolates params', () => {
    expect(translate('it', 'summary.score', { correct: 7, total: 10 })).toBe('7 su 10');
    expect(translate('en', 'summary.score', { correct: 7, total: 10 })).toBe('7 of 10');
  });
  test('returns the key when missing in every locale', () => {
    expect(translate('it', 'no.such.key')).toBe('no.such.key');
  });
  test('falls back to en when a key is missing in it', async () => {
    vi.resetModules();
    vi.doMock('../../src/i18n/it.json', () => ({ default: {} }));
    const mod = await import('../../src/i18n');
    expect(mod.translate('it', 'nav.home')).toBe(en['nav.home' as keyof typeof en]);
    vi.doUnmock('../../src/i18n/it.json');
  });
  test('it.json and en.json have identical key sets', () => {
    expect(Object.keys(it).sort()).toEqual(Object.keys(en).sort());
  });
});

describe('name helpers', () => {
  test('countryName and capitalName follow the locale', () => {
    const civ = getCountry('CIV');
    expect(countryName(civ, 'it')).toBe("Costa d'Avorio");
    expect(countryName(civ, 'en')).toBe('Ivory Coast');
    expect(capitalName(getCountry('ITA'), 'it')).toBe('Roma');
    expect(capitalName(getCountry('ITA'), 'en')).toBe('Rome');
  });
});

describe('locale state', () => {
  test('setLocale persists and updates state', async () => {
    const mod = await import('../../src/i18n/locale.svelte');
    expect(mod.localeState.current).toBe('it');
    mod.setLocale('en');
    expect(mod.localeState.current).toBe('en');
    expect(mod.t('nav.home')).toBe(en['nav.home' as keyof typeof en]);
    expect(document.documentElement.lang).toBe('en');
  });
  test('works when localStorage throws (blocked site data)', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const mod = await import('../../src/i18n/locale.svelte');
    expect(mod.localeState.current).toBe('it');
    expect(() => mod.setLocale('en')).not.toThrow();
    expect(mod.localeState.current).toBe('en');
  });
});
