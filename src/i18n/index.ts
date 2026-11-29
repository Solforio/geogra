import { primaryCapital } from '../data';
import type { Country, Locale } from '../data/types';
import en from './en.json';
import it from './it.json';

export type Params = Record<string, string | number>;

const dictionaries: Record<Locale, Record<string, string>> = { it, en };

export function translate(locale: Locale, key: string, params?: Params): string {
  const template = dictionaries[locale][key] ?? dictionaries.en[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (m, name: string) =>
    name in params ? String(params[name]) : m,
  );
}

export function countryName(c: Country, locale: Locale): string {
  return c.names[locale];
}

export function capitalName(c: Country, locale: Locale): string {
  return primaryCapital(c).names[locale];
}
