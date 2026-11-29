import { createHash } from 'node:crypto';
import { z } from 'zod';
import { normalize } from '../../src/core/text';
import type { Capital, Continent, Country, Locale, Status } from '../../src/data/types';

/** Normalized Wikidata snapshot row (written by fetch-sources.ts). */
export interface WikidataRow {
  iso3: string;
  qid: string;
  sitelinks: number;
  population: number | null;
  capitals: { it: string | null; en: string | null }[];
}

export type Overrides = Record<
  string,
  Partial<{
    status: Status;
    continent: Continent;
    region: string;
    subregion: string;
    iso2: string;
    names: Partial<Record<Locale, string>>;
    capitals: Capital[];
    population: number;
    area: number;
    difficulty: Country['difficulty'];
  }>
>;
export type AliasMap = Record<string, Record<Locale, string[]>>;

interface MledozeRow {
  name: { common: string; official: string };
  cca2: string;
  cca3: string;
  unMember: boolean;
  capital?: string[];
  region: string;
  subregion?: string;
  translations: { ita?: { common: string; official: string } };
  area?: number;
  borders?: string[];
  latlng: [number, number];
}

/** mledoze uses UNK for Kosovo; our stable id is XKX. */
const ID_REMAP: Record<string, string> = { UNK: 'XKX' };
const INCLUDE_OVERRIDE_STATUSES: Status[] = ['observer', 'partially_recognized'];

/** Whether a source row belongs to the dataset (UN member, recognized observer/partial, or whitelisted dependency). */
function isIncluded(
  m: { cca3: string; unMember: boolean },
  overrides: Overrides,
  dependencies: Record<string, string>,
): boolean {
  const id = ID_REMAP[m.cca3] ?? m.cca3;
  const status = overrides[id]?.status;
  return (
    m.unMember ||
    id in dependencies ||
    (status !== undefined && INCLUDE_OVERRIDE_STATUSES.includes(status))
  );
}

/** Ids of the dataset, derived from the same inputs as buildCountries (no generated files involved). */
export function datasetIds(
  mledoze: unknown[],
  overrides: Overrides,
  dependencies: Record<string, string>,
): Set<string> {
  const ids = new Set<string>();
  for (const m of mledoze as MledozeRow[]) {
    if (isIncluded(m, overrides, dependencies)) ids.add(ID_REMAP[m.cca3] ?? m.cca3);
  }
  return ids;
}

const countrySchema = z.object({
  id: z.string().regex(/^[A-Z]{3}$/),
  iso2: z.string().regex(/^[A-Z]{2}$/),
  status: z.enum(['un_member', 'observer', 'partially_recognized', 'dependency', 'de_facto']),
  continent: z.enum(['africa', 'asia', 'europe', 'north-america', 'south-america', 'oceania']),
  region: z.string().min(1),
  subregion: z.string(),
  names: z.object({ it: z.string().min(1), en: z.string().min(1) }),
  capitals: z
    .array(
      z.object({
        names: z.object({ it: z.string().min(1), en: z.string().min(1) }),
        primary: z.boolean(),
      }),
    )
    .min(1)
    .refine((cs) => cs.filter((c) => c.primary).length === 1, 'exactly one primary capital'),
  aliases: z.object({ it: z.array(z.string()), en: z.array(z.string()) }),
  population: z.number().min(0),
  area: z.number().min(0),
  borders: z.array(z.string().regex(/^[A-Z]{3}$/)),
  latlng: z.tuple([z.number().min(-90).max(90), z.number().min(-180).max(180)]),
  sovereignId: z
    .string()
    .regex(/^[A-Z]{3}$/)
    .optional(),
  flagKey: z.string().regex(/^[0-9a-f]{12}$/),
  hasShape: z.boolean(),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
});

export function assignDifficulty(
  items: { id: string; sitelinks: number }[],
): Record<string, 1 | 2 | 3 | 4 | 5> {
  const sorted = [...items].sort(
    (a, b) => (b.sitelinks || 0) - (a.sitelinks || 0) || (a.id < b.id ? -1 : 1),
  );
  const out: Record<string, 1 | 2 | 3 | 4 | 5> = {};
  sorted.forEach((it, rank) => {
    out[it.id] = (Math.floor((rank * 5) / sorted.length) + 1) as 1 | 2 | 3 | 4 | 5;
  });
  return out;
}

function defaultContinent(m: MledozeRow): Continent {
  switch (m.region) {
    case 'Africa':
      return 'africa';
    case 'Asia':
      return 'asia';
    case 'Europe':
      return 'europe';
    case 'Oceania':
      return 'oceania';
    default:
      return m.subregion === 'South America' ? 'south-america' : 'north-america';
  }
}

function dedupeAliases(primary: string, candidates: (string | undefined)[]): string[] {
  const seen = new Set([normalize(primary)]);
  const out: string[] = [];
  for (const c of candidates) {
    if (!c) continue;
    const n = normalize(c);
    if (!n || seen.has(n)) continue;
    seen.add(n);
    out.push(c);
  }
  return out;
}

export function buildCountries(sources: {
  mledoze: unknown[];
  wikidata: unknown[];
  overrides: Overrides;
  aliases: AliasMap;
  /** Whitelist of dependencies: id -> sovereign state id. */
  dependencies: Record<string, string>;
  /** Visual flag identity per id (see flag-key.ts). */
  flagKeys: Record<string, string>;
  /** Edges to drop, written "AAA-BBB" (either order): known bogus entries in the source. */
  borderRemovals: string[];
  /** Ids that have a polygon in the world topology. */
  shapeIds: ReadonlySet<string>;
}): Country[] {
  const { overrides, aliases, dependencies, flagKeys, borderRemovals, shapeIds } = sources;
  const wd = new Map((sources.wikidata as WikidataRow[]).map((r) => [r.iso3, r]));

  const partial = (sources.mledoze as MledozeRow[]).flatMap((m) => {
    const id = ID_REMAP[m.cca3] ?? m.cca3;
    const ov = overrides[id] ?? {};
    const isDependency = id in dependencies;
    const included = isIncluded(m, overrides, dependencies);
    if (!included) return [];
    const w = wd.get(id);

    let capitals: Capital[];
    if (ov.capitals) capitals = ov.capitals;
    else {
      const rows = (w?.capitals ?? []).map((c, i) => ({
        names: { it: c.it ?? c.en ?? '', en: c.en ?? c.it ?? '' },
        primary: i === 0,
      }));
      capitals = rows.length
        ? rows
        : (m.capital ?? []).map((n, i) => ({ names: { it: n, en: n }, primary: i === 0 }));
    }

    const names = {
      it: ov.names?.it ?? m.translations.ita?.common ?? m.name.common,
      en: ov.names?.en ?? m.name.common,
    };
    const al = aliases[id] ?? { it: [], en: [] };
    return [
      {
        id,
        sitelinks: w?.sitelinks ?? 0,
        country: {
          id,
          iso2: ov.iso2 ?? m.cca2,
          status: isDependency ? 'dependency' : (ov.status ?? 'un_member'),
          ...(isDependency ? { sovereignId: dependencies[id] } : {}),
          continent: ov.continent ?? defaultContinent(m),
          region: ov.region ?? m.region,
          subregion: ov.subregion ?? m.subregion ?? '',
          names,
          capitals,
          aliases: {
            it: dedupeAliases(names.it, [m.translations.ita?.official, ...al.it]),
            en: dedupeAliases(names.en, [m.name.official, ...al.en]),
          },
          population: ov.population ?? w?.population ?? 0,
          area: Math.max(0, ov.area ?? m.area ?? 0), // mledoze uses -1 for unknown
          flagKey: flagKeys[id],
          latlng: m.latlng,
          hasShape: shapeIds.has(id),
        },
        isDependency,
        rowBorders: (m.borders ?? []).map((b) => ID_REMAP[b] ?? b),
        difficultyOverride: ov.difficulty,
      },
    ];
  });

  // Borders: union of both directions, only between dataset entries, minus known bogus edges.
  const ids = new Set(partial.map((p) => p.id));
  const edges = new Map<string, Set<string>>(partial.map((p) => [p.id, new Set<string>()]));
  for (const p of partial) {
    for (const b of p.rowBorders) {
      if (b === p.id || !ids.has(b)) continue;
      edges.get(p.id)!.add(b);
      edges.get(b)!.add(p.id);
    }
  }
  for (const entry of borderRemovals) {
    const [a, b] = entry.split('-');
    edges.get(a)?.delete(b);
    edges.get(b)?.delete(a);
  }

  // Sovereign entries and dependencies are ranked separately so adding dependencies never
  // changes the difficulty of the sovereign entries.
  const rank = (dep: boolean) =>
    assignDifficulty(
      partial
        .filter((p) => p.isDependency === dep)
        .map((p) => ({ id: p.id, sitelinks: p.sitelinks })),
    );
  const diff = { ...rank(false), ...rank(true) };
  const built = partial
    .map(
      (p) =>
        countrySchema.parse({
          ...p.country,
          borders: [...(edges.get(p.id) ?? [])].sort(),
          difficulty: p.difficultyOverride ?? diff[p.id],
        }) as Country,
    )
    .sort((a, b) => (a.id < b.id ? -1 : 1));
  const sovereigns = new Set(built.filter((c) => c.status !== 'dependency').map((c) => c.id));
  for (const c of built) {
    if (c.status === 'dependency' && !sovereigns.has(c.sovereignId ?? ''))
      throw new Error(`Dependency ${c.id}: sovereign ${c.sovereignId} is not in the dataset`);
  }
  return built;
}

export function datasetHash(countries: Country[]): string {
  return createHash('sha256').update(JSON.stringify(countries)).digest('hex').slice(0, 12);
}
