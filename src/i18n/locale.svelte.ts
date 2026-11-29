import type { Locale } from '../data/types';
import { translate, type Params } from './index';

const STORAGE_KEY = 'geogra.locale';

function readStored(): Locale {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'en' || v === 'it' ? v : 'it';
  } catch {
    return 'it';
  }
}

export const localeState = $state<{ current: Locale }>({ current: readStored() });

function applyLang(l: Locale) {
  if (typeof document !== 'undefined') document.documentElement.lang = l;
}
applyLang(localeState.current);

export function setLocale(l: Locale): void {
  localeState.current = l;
  applyLang(l);
  try {
    localStorage.setItem(STORAGE_KEY, l);
  } catch {
    /* storage blocked: keep in-memory locale only */
  }
}

export function t(key: string, params?: Params): string {
  return translate(localeState.current, key, params);
}
