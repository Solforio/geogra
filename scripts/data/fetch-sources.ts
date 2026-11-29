// Manual network step: `npm run data:fetch`. Writes committed snapshots into data/sources/.
// Uses a generic User-Agent on purpose (no personal details in outgoing requests).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { WikidataRow } from './build-dataset';

const UA = 'geogra-data-pipeline';
const MLEDOZE_URL =
  'https://raw.githubusercontent.com/mledoze/countries/master/dist/countries.json';
const SPARQL_URL = 'https://query.wikidata.org/sparql';
const OUT = 'data/sources';

interface Mledoze {
  cca3: string;
  unMember: boolean;
}
const EXTRA = new Set(['PSE', 'TWN', 'UNK']); // not UN members but in the default pool
// Items whose P298 (ISO alpha-3) is missing or sits on a different item (e.g. Kingdom of …).
const SPECIAL_QIDS: Record<string, string> = { XKX: 'Q1246', NLD: 'Q55', DNK: 'Q35', NZL: 'Q664' };

async function sparql(query: string) {
  const res = await fetch(SPARQL_URL, {
    method: 'POST',
    headers: {
      'User-Agent': UA,
      Accept: 'application/sparql-results+json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ query }),
  });
  if (!res.ok) throw new Error(`SPARQL ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const json = (await res.json()) as {
    results: { bindings: Record<string, { value: string }>[] };
  };
  return json.results.bindings;
}

const qidOf = (uri: string) => uri.split('/').pop()!;

// `--dependencies`: fetch only the whitelisted dependencies into a separate snapshot and leave the
// sovereign snapshots untouched (so the 197 sovereign entries never drift).
const DEPS_MODE = process.argv.includes('--dependencies');

async function main() {
  mkdirSync(OUT, { recursive: true });

  let codes: string[];
  let specialQids: Record<string, string> = SPECIAL_QIDS;
  if (DEPS_MODE) {
    codes = Object.keys(JSON.parse(readFileSync('data/overrides/dependencies.json', 'utf8')));
    specialQids = {};
  } else {
    const res = await fetch(MLEDOZE_URL, { headers: { 'User-Agent': UA } });
    if (!res.ok) throw new Error(`mledoze ${res.status}`);
    const text = await res.text();
    writeFileSync(`${OUT}/mledoze-countries.json`, text);
    const mledoze = JSON.parse(text) as Mledozes;
    codes = mledoze
      .filter((m) => m.unMember || EXTRA.has(m.cca3))
      .map((m) => (m.cca3 === 'UNK' ? 'XKX' : m.cca3));
  }

  const special = Object.keys(specialQids);
  const values = codes
    .filter((c) => !special.includes(c))
    .map((c) => `"${c}"`)
    .join(' ');
  const rows1 = await sparql(`
    SELECT ?iso3 ?item ?sl ?pop WHERE {
      VALUES ?iso3 { ${values} }
      ?item wdt:P298 ?iso3 .
      ?item wikibase:sitelinks ?sl .
      OPTIONAL { ?item wdt:P1082 ?pop }
    }`);
  const qidToIso = new Map(Object.entries(specialQids).map(([iso, q]) => [q, iso]));
  const rows2 = (
    special.length === 0
      ? []
      : await sparql(`
    SELECT ?item ?sl ?pop WHERE {
      VALUES ?item { ${Object.values(specialQids)
        .map((q) => 'wd:' + q)
        .join(' ')} }
      ?item wikibase:sitelinks ?sl .
      OPTIONAL { ?item wdt:P1082 ?pop }
    }`)
  ).map((r): Record<string, { value: string }> => ({
    ...r,
    iso3: { value: qidToIso.get(qidOf(r.item.value))! },
  }));
  const itemRows = [...rows1, ...rows2];

  // One item per ISO3: highest sitelinks wins (drops "Kingdom of …" duplicates), ties -> lowest QID.
  const best = new Map<string, { qid: string; sitelinks: number }>();
  for (const r of itemRows) {
    const iso3 = r.iso3.value;
    const cand = { qid: qidOf(r.item.value), sitelinks: Number(r.sl.value) };
    const cur = best.get(iso3);
    if (
      !cur ||
      cand.sitelinks > cur.sitelinks ||
      (cand.sitelinks === cur.sitelinks && cand.qid < cur.qid)
    )
      best.set(iso3, cand);
  }
  const population = new Map<string, { pop: number }>();
  for (const r of itemRows) {
    const iso3 = r.iso3.value;
    if (qidOf(r.item.value) !== best.get(iso3)?.qid || !r.pop) continue;
    const v = Number(r.pop.value);
    const cur = population.get(iso3);
    if (!cur || v > cur.pop) population.set(iso3, { pop: v });
  }

  const qids = [...best.values()].map((b) => `wd:${b.qid}`).join(' ');
  const capRows = await sparql(`
    SELECT ?item ?cap ?capIt ?capEn ?rank WHERE {
      VALUES ?item { ${qids} }
      ?item p:P36 ?st . ?st ps:P36 ?cap . ?st wikibase:rank ?rank .
      FILTER NOT EXISTS { ?st pq:P582 ?end }
      FILTER (?rank != wikibase:DeprecatedRank)
      OPTIONAL { ?cap rdfs:label ?capIt . FILTER (lang(?capIt) = "it") }
      OPTIONAL { ?cap rdfs:label ?capEn . FILTER (lang(?capEn) = "en") }
    }`);
  const capsByQid = new Map<
    string,
    { id: string; it: string | null; en: string | null; preferred: boolean }[]
  >();
  for (const r of capRows) {
    const q = qidOf(r.item.value);
    const list = capsByQid.get(q) ?? [];
    const id = qidOf(r.cap.value);
    if (!list.some((c) => c.id === id))
      list.push({
        id,
        it: r.capIt?.value ?? null,
        en: r.capEn?.value ?? null,
        preferred: r.rank.value.endsWith('PreferredRank'),
      });
    capsByQid.set(q, list);
  }

  const rows: WikidataRow[] = codes.sort().map((iso3) => {
    const b = best.get(iso3);
    if (!b) throw new Error(`no Wikidata item for ${iso3}`);
    const caps = (capsByQid.get(b.qid) ?? []).sort(
      (a, c) => Number(c.preferred) - Number(a.preferred),
    );
    return {
      iso3,
      qid: b.qid,
      sitelinks: b.sitelinks,
      population: population.get(iso3)?.pop ?? null,
      capitals: caps.map((c) => ({ it: c.it, en: c.en })),
    };
  });
  writeFileSync(
    `${OUT}/${DEPS_MODE ? 'wikidata-dependencies' : 'wikidata-countries'}.json`,
    JSON.stringify(rows, null, 1),
  );
  writeFileSync(
    `${OUT}/${DEPS_MODE ? 'meta-dependencies' : 'meta'}.json`,
    JSON.stringify({ fetchedAt: new Date().toISOString(), countries: rows.length }, null, 2),
  );
  console.log(
    `fetched ${rows.length} countries; no-capital: ${rows
      .filter((r) => !r.capitals.length)
      .map((r) => r.iso3)
      .join(',')}`,
  );
}

type Mledozes = Mledoze[];
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
