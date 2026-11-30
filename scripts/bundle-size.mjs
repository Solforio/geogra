// Prints the gzip size of every JS chunk in dist/assets and fails when the entry chunk
// (the one index.html loads) is over budget. Run after `npm run build`.
import { readFileSync, readdirSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const ENTRY_BUDGET_KB = 65;
const dist = 'dist';

const html = readFileSync(join(dist, 'index.html'), 'utf8');
const entry = /assets\/(index-[\w-]+\.js)/.exec(html)?.[1];
if (!entry) {
  console.error('size: entry chunk not found in dist/index.html (run `npm run build` first)');
  process.exit(1);
}

let entryKb = 0;
for (const f of readdirSync(join(dist, 'assets')).filter((n) => n.endsWith('.js'))) {
  const kb = gzipSync(readFileSync(join(dist, 'assets', f))).length / 1024;
  if (f === entry) entryKb = kb;
  console.log(`${f === entry ? '*' : ' '} ${kb.toFixed(1).padStart(6)} KB  ${f}`);
}
console.log(`entry chunk: ${entryKb.toFixed(1)} KB gzip (budget ${ENTRY_BUDGET_KB} KB)`);
if (entryKb > ENTRY_BUDGET_KB) {
  console.error('size: entry chunk is over budget');
  process.exit(1);
}
