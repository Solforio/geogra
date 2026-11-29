import world from './world.json';
import type { Capital, Country, Dataset } from './types';

const dataset = world as unknown as Dataset;
const sortById = (list: readonly Country[]) =>
  Object.freeze([...list].sort((a, b) => (a.id < b.id ? -1 : 1)));

const all: readonly Country[] = sortById(dataset.countries);
const sovereign: readonly Country[] = Object.freeze(all.filter((c) => c.status !== 'dependency'));
const dependencies: readonly Country[] = Object.freeze(
  all.filter((c) => c.status === 'dependency'),
);
const byId = new Map(all.map((c) => [c.id, c]));

const idsByFlagKey = new Map<string, Country[]>();
for (const c of all) idsByFlagKey.set(c.flagKey, [...(idsByFlagKey.get(c.flagKey) ?? []), c]);

export const datasetVersion: string = dataset.version;

/** The 197 default entries (sovereign and recognized); dependencies are NOT included. */
export function getCountries(): readonly Country[] {
  return sovereign;
}

export function getDependencies(): readonly Country[] {
  return dependencies;
}

/** All 242 entries (sovereign + dependencies), sorted by id. */
export function getAllCountries(): readonly Country[] {
  return all;
}

export function getCountry(id: string): Country {
  const c = byId.get(id);
  if (!c) throw new Error(`Unknown country id: ${id}`);
  return c;
}

export function primaryCapital(country: Country): Capital {
  return country.capitals.find((c) => c.primary) ?? country.capitals[0];
}

/**
 * Whether the flag identifies the entity unambiguously in flag questions.
 * A dependency sharing its look with any other entity is not unique (e.g. Guadeloupe vs France);
 * a sovereign entity is only compared with other sovereign entities, so France keeps its flag questions.
 */
export function isFlagUnique(c: Country): boolean {
  const sharing = (idsByFlagKey.get(c.flagKey) ?? []).filter((o) => o.id !== c.id);
  return c.status === 'dependency'
    ? sharing.length === 0
    : sharing.every((o) => o.status === 'dependency');
}

/** Bordering entries as countries, in border-id order. */
export function neighbors(c: Country): Country[] {
  return c.borders.map(getCountry);
}

export type { Capital, Country, Locale } from './types';
