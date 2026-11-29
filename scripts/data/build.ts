// Offline step: `npm run data:build`. Reads committed snapshots + overrides, writes src/data/world.json
// and copies flag SVGs into public/flags/{id}.svg. Never edit world.json by hand: use data/overrides.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Dataset } from '../../src/data/types';
import {
  buildCountries,
  datasetHash,
  type AliasMap,
  type Overrides,
  type WikidataRow,
} from './build-dataset';

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;

const countries = buildCountries({
  mledoze: readJson<unknown[]>('data/sources/mledoze-countries.json'),
  wikidata: readJson<WikidataRow[]>('data/sources/wikidata-countries.json'),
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
