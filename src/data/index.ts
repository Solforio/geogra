import world from './world.json';
import type { Capital, Country, Dataset } from './types';

const dataset = world as unknown as Dataset;
const countries: readonly Country[] = Object.freeze(
  [...dataset.countries].sort((a, b) => (a.id < b.id ? -1 : 1)),
);
const byId = new Map(countries.map((c) => [c.id, c]));

export const datasetVersion: string = dataset.version;

export function getCountries(): readonly Country[] {
  return countries;
}

export function getCountry(id: string): Country {
  const c = byId.get(id);
  if (!c) throw new Error(`Unknown country id: ${id}`);
  return c;
}

export function primaryCapital(country: Country): Capital {
  return country.capitals.find((c) => c.primary) ?? country.capitals[0];
}

export type { Capital, Country, Locale } from './types';
