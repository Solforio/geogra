import type { Continent, Country } from '../../data/types';

type Level = 1 | 2 | 3 | 4 | 5;

export interface PoolFilter {
  /** Empty array = no restriction. */
  continents: Continent[];
  /** Matches Country.region; empty = no restriction. */
  regions: string[];
  /** Matches Country.subregion; empty = no restriction. */
  subregions: string[];
  difficultyMin: Level;
  difficultyMax: Level;
  includeDependencies: boolean;
}

export const defaultFilter: PoolFilter = {
  continents: [],
  regions: [],
  subregions: [],
  difficultyMin: 1,
  difficultyMax: 5,
  includeDependencies: false,
};

const matches = <T>(selected: readonly T[], value: T) =>
  selected.length === 0 || selected.includes(value);

/** AND across groups, OR within a group. Keeps the input order. */
export function filterPool(countries: readonly Country[], f: PoolFilter): Country[] {
  return countries.filter(
    (c) =>
      (f.includeDependencies || c.status !== 'dependency') &&
      matches(f.continents, c.continent) &&
      matches(f.regions, c.region) &&
      matches(f.subregions, c.subregion) &&
      c.difficulty >= f.difficultyMin &&
      c.difficulty <= f.difficultyMax,
  );
}

/** Options for the filter UI, derived from the given countries. Sorted. */
export function filterOptions(countries: readonly Country[]): {
  continents: Continent[];
  regions: { region: string; subregions: string[] }[];
} {
  const continents = [...new Set(countries.map((c) => c.continent))].sort();
  const byRegion = new Map<string, Set<string>>();
  for (const c of countries) {
    const set = byRegion.get(c.region) ?? new Set<string>();
    if (c.subregion) set.add(c.subregion);
    byRegion.set(c.region, set);
  }
  const regions = [...byRegion.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([region, subs]) => ({ region, subregions: [...subs].sort() }));
  return { continents, regions };
}
