// Offline step: `npm run data:build`. Reads committed snapshots + overrides, writes src/data/world.json
// and copies flag SVGs into public/flags/{id}.svg. Never edit world.json by hand: use data/overrides.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Dataset } from '../../src/data/types';
import { flagKey } from './flag-key';
import {
  buildCountries,
  datasetHash,
  type AliasMap,
  type Overrides,
  type WikidataRow,
} from './build-dataset';

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

const mledoze = readJson<{ cca3: string; cca2: string }[]>('data/sources/mledoze-countries.json');
const flagSvgPath = (iso2: string) => `node_modules/flag-icons/flags/4x3/${iso2.toLowerCase()}.svg`;
const flagKeys: Record<string, string> = {};
for (const m of mledoze) {
  const id = m.cca3 === 'UNK' ? 'XKX' : m.cca3; // same remap as build-dataset
  flagKeys[id] = flagKey(readFileSync(flagSvgPath(m.cca2)));
}

// Look-alike groups the renderer cannot see (colors on opposite sides of a quantization bucket):
// every member gets the key of the first one, so they are treated as the same flag.
for (const group of readJson<string[][]>('data/overrides/lookalike-flags.json')) {
  for (const id of group) flagKeys[id] = flagKeys[group[0]];
}

const countries = buildCountries({
  mledoze,
  wikidata: [
    ...readJson<WikidataRow[]>('data/sources/wikidata-countries.json'),
    ...readJson<WikidataRow[]>('data/sources/wikidata-dependencies.json'),
  ],
  dependencies: readJson<Record<string, string>>('data/overrides/dependencies.json'),
  flagKeys,
  shapeIds: new Set(
    readJson<{ objects: { countries: { geometries: { id: string }[] } } }>(
      'public/map/world-50m.topo.json',
    ).objects.countries.geometries.map((g) => g.id),
  ),
  borderRemovals: readJson<{ remove: string[] }>('data/overrides/borders.json').remove,
  overrides: readJson<Overrides>('data/overrides/overrides.json'),
  aliases: readJson<AliasMap>('data/overrides/aliases.json'),
});

const dataset: Dataset = { version: datasetHash(countries), countries };
writeFileSync('src/data/world.json', JSON.stringify(dataset, null, 1) + '\n');

mkdirSync('public/flags', { recursive: true });
for (const c of countries) {
  copyFileSync(
    `node_modules/flag-icons/flags/4x3/${c.iso2.toLowerCase()}.svg`,
    `public/flags/${c.id}.svg`,
  );
}
console.log(`wrote ${countries.length} countries, version ${dataset.version}`);
