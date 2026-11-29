// Offline step (part of `npm run data:build`): turns the Natural Earth snapshot into one dissolved, simplified
// TopoJSON keyed by our country ids: public/map/world-50m.topo.json.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Feature, FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { datasetIds, type Overrides } from './build-dataset';
import { classifyUnit, moveCrimea } from './map-ids';

/** Share of vertices kept by the simplification (Visvalingam, shapes are never removed). */
const SIMPLIFY_PERCENT = '35%';
const QUANTIZATION = 100000;

const readJson = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;
type UnitFeature = Feature<Polygon | MultiPolygon, { id: string; neutral?: boolean }>;

const ids = datasetIds(
  readJson<unknown[]>('data/sources/mledoze-countries.json'),
  readJson<Overrides>('data/overrides/overrides.json'),
  readJson<Record<string, string>>('data/overrides/dependencies.json'),
);

const source = readJson<FeatureCollection<Polygon | MultiPolygon, Record<string, string>>>(
  'data/sources/ne_50m_admin_0_map_units.geojson',
);
const units: UnitFeature[] = [];
for (const f of source.features) {
  const kind = classifyUnit(
    f.properties as { ISO_A3_EH: string; ADM0_A3: string; SU_A3: string },
    ids,
  );
  if (!kind) continue;
  units.push({
    type: 'Feature',
    properties: { id: kind.id, ...(kind.kind === 'neutral' ? { neutral: true } : {}) },
    geometry: f.geometry,
  });
}
const prepared = moveCrimea(units);

const dir = mkdtempSync(join(tmpdir(), 'geogra-map-'));
const write = (name: string, features: UnitFeature[]) => {
  const path = join(dir, `${name}.json`);
  writeFileSync(path, JSON.stringify({ type: 'FeatureCollection', features }));
  return path;
};
const countriesFile = write(
  'countries',
  prepared.filter((f) => !f.properties.neutral),
);
const neutralFile = write(
  'neutral',
  prepared.filter((f) => f.properties.neutral),
);

mkdirSync('public/map', { recursive: true });
execFileSync(
  process.execPath,
  [
    'node_modules/mapshaper/bin/mapshaper',
    '-i',
    countriesFile,
    neutralFile,
    'combine-files',
    '-dissolve',
    'id',
    'target=*',
    // Explode into single polygons so that keep-shapes protects every island (tiny islands are
    // whole features while simplifying), then re-assemble the countries.
    '-explode',
    'target=*',
    '-simplify',
    'visvalingam',
    SIMPLIFY_PERCENT,
    'keep-shapes',
    'target=*',
    '-dissolve',
    'id',
    'target=*',
    '-o',
    'public/map/world-50m.topo.json',
    'format=topojson',
    'id-field=id',
    `quantization=${QUANTIZATION}`,
    'target=*',
    'force',
  ],
  { stdio: 'inherit' },
);
console.log('wrote public/map/world-50m.topo.json');
