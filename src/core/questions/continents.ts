import type { Continent } from '../../data/types';
import { normalize } from '../text';

export const CONTINENT_IDS: Continent[] = [
  'africa',
  'asia',
  'europe',
  'north-america',
  'oceania',
  'south-america',
];

/** Names accepted for typed answers (the display labels live in the i18n files). */
const NAMES: Record<Continent, string[]> = {
  africa: ['Africa'],
  asia: ['Asia'],
  europe: ['Europa', 'Europe'],
  'north-america': ['Nord America', 'America del Nord', 'North America'],
  'south-america': ['Sud America', 'America del Sud', 'South America'],
  oceania: ['Oceania'],
};

export function isContinentName(input: string, id: string): boolean {
  const wanted = normalize(input);
  return wanted !== '' && (NAMES[id as Continent] ?? []).some((n) => normalize(n) === wanted);
}
