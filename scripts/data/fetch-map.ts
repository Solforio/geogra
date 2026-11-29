// Manual network step: `npm run data:fetch:map`. Downloads the Natural Earth 50m map units snapshot
// (public domain) into data/sources/. Commit the result; CI never fetches.
import { mkdirSync, writeFileSync } from 'node:fs';

const URL =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_map_units.geojson';

async function main() {
  const res = await fetch(URL, { headers: { 'User-Agent': 'geogra-data-pipeline' } });
  if (!res.ok) throw new Error(`Natural Earth ${res.status}`);
  const text = await res.text();
  JSON.parse(text); // fail early on a truncated download
  mkdirSync('data/sources', { recursive: true });
  writeFileSync('data/sources/ne_50m_admin_0_map_units.geojson', text);
  console.log(`saved ${text.length} bytes`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
