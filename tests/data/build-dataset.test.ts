import { describe, expect, test } from 'vitest';
import {
  assignDifficulty,
  buildCountries,
  datasetHash,
  type AliasMap,
  type Overrides,
} from '../../scripts/data/build-dataset';
import mledoze from '../fixtures/mledoze.sample.json';
import wikidata from '../fixtures/wikidata.sample.json';

const overrides: Overrides = {
  VAT: { status: 'observer' },
  PSE: { status: 'observer' },
  TWN: { status: 'partially_recognized' },
  XKX: { status: 'partially_recognized' },
  RUS: { continent: 'europe' },
};
const aliases: AliasMap = {
  MMR: { it: ['Myanmar'], en: ['Burma'] },
  CIV: { it: [], en: ["Côte d'Ivoire", 'Ivory Coast'] },
};
const deps: Record<string, string> = { GUM: 'USA' };
const flagKeys = Object.fromEntries(
  [...mledoze.map((m) => (m.cca3 === 'UNK' ? 'XKX' : m.cca3))].map((id, i) => [
    id,
    i.toString(16).padStart(12, '0'),
  ]),
);
const build = (
  o: Overrides = overrides,
  a: AliasMap = aliases,
  d: Record<string, string> = deps,
  m: unknown[] = mledoze,
  r: string[] = [],
) =>
  buildCountries({
    mledoze: m,
    wikidata,
    overrides: o,
    aliases: a,
    dependencies: d,
    flagKeys,
    borderRemovals: r,
    shapeIds: new Set(['ITA', 'USA']),
  });
const byId = (id: string) => build().find((c) => c.id === id)!;

describe('assignDifficulty', () => {
  const items = Array.from({ length: 10 }, (_, i) => ({
    id: `C${String(i).padStart(2, '0')}`,
    sitelinks: 100 - i,
  }));
  test('ranks by sitelinks descending into 5 bands', () => {
    const d = assignDifficulty(items);
    expect(d.C00).toBe(1);
    expect(d.C01).toBe(1);
    expect(d.C08).toBe(5);
    expect(d.C09).toBe(5);
  });
  test('ties are broken by id; missing sitelinks count as 0', () => {
    const d = assignDifficulty([
      { id: 'BBB', sitelinks: 5 },
      { id: 'AAA', sitelinks: 5 },
      { id: 'CCC', sitelinks: undefined as unknown as number },
    ]);
    expect(d.AAA).toBeLessThan(d.BBB);
    expect(d.CCC).toBeGreaterThan(d.BBB);
  });
});

describe('buildCountries', () => {
  test('keeps UN members, the four override entities and whitelisted dependencies, sorted by id', () => {
    const ids = build().map((c) => c.id);
    expect(ids).toEqual([
      'CIV',
      'GUM',
      'ITA',
      'MMR',
      'PSE',
      'RUS',
      'TWN',
      'USA',
      'VAT',
      'XKX',
      'ZAF',
    ]);
  });
  test('remaps Kosovo mledoze code UNK to XKX', () => {
    expect(byId('XKX').names.en).toBe('Kosovo');
  });
  test('status mapping', () => {
    expect(byId('ITA').status).toBe('un_member');
    expect(byId('VAT').status).toBe('observer');
    expect(byId('PSE').status).toBe('observer');
    expect(byId('TWN').status).toBe('partially_recognized');
    expect(byId('XKX').status).toBe('partially_recognized');
  });
  test('names: it from translations.ita, en from name.common', () => {
    expect(byId('CIV').names.it).toBe("Costa d'Avorio");
    expect(byId('ITA').names).toEqual({ it: 'Italia', en: 'Italy' });
  });
  test('aliases merged from alias map and official names, deduplicated, without the primary name', () => {
    const mmr = byId('MMR');
    expect(mmr.aliases.it).toContain('Myanmar');
    expect(mmr.aliases.it).not.toContain(mmr.names.it);
    expect(mmr.aliases.en).toContain('Burma');
    expect(new Set(mmr.aliases.en).size).toBe(mmr.aliases.en.length);
    expect(mmr.aliases.en).not.toContain(mmr.names.en);
    expect(byId('CIV').aliases.en).toContain("Côte d'Ivoire");
  });
  test('multiple capitals: exactly one primary, first by default, override can change it', () => {
    const zaf = byId('ZAF');
    expect(zaf.capitals).toHaveLength(3);
    expect(zaf.capitals.filter((c) => c.primary)).toHaveLength(1);
    expect(zaf.capitals.find((c) => c.primary)!.names.en).toBe('Pretoria');
    const o: Overrides = {
      ...overrides,
      ZAF: {
        capitals: [
          { names: { it: 'Città del Capo', en: 'Cape Town' }, primary: true },
          { names: { it: 'Pretoria', en: 'Pretoria' }, primary: false },
        ],
      },
    };
    const z2 = build(o).find((c) => c.id === 'ZAF')!;
    expect(z2.capitals.find((c) => c.primary)!.names.en).toBe('Cape Town');
  });
  test('transcontinental overrides apply; default continent from region', () => {
    expect(byId('RUS').continent).toBe('europe');
    expect(byId('ITA').continent).toBe('europe');
    expect(byId('ZAF').continent).toBe('africa');
    expect(byId('MMR').continent).toBe('asia');
  });
  test('population from wikidata, area from mledoze', () => {
    expect(byId('ITA').population).toBe(59000000);
    expect(byId('ITA').area).toBeGreaterThan(300000);
  });
  test('difficulty is 1..5 and most famous country is easiest', () => {
    const all = build();
    for (const c of all) expect([1, 2, 3, 4, 5]).toContain(c.difficulty);
    expect(byId('RUS').difficulty).toBe(1);
  });
});

describe('dependencies', () => {
  test('a whitelisted dependency is built with status dependency and its sovereignId', () => {
    const gum = byId('GUM');
    expect(gum.status).toBe('dependency');
    expect(gum.sovereignId).toBe('USA');
    expect(gum.names.it).toBe('Guam');
  });
  test('a non-whitelisted dependency is dropped', () => {
    expect(build(overrides, aliases, {}).map((c) => c.id)).not.toContain('GUM');
  });
  test('a dependency whose sovereign is missing from the output throws', () => {
    expect(() => build(overrides, aliases, { GUM: 'FRA' })).toThrow();
  });
  test('sovereign entries never carry a sovereignId', () => {
    expect(byId('ITA').sovereignId).toBeUndefined();
  });
  test('sovereign difficulty is identical with and without dependencies (separate ranking)', () => {
    const withDeps = build();
    const without = build(overrides, aliases, {});
    for (const c of without)
      expect(withDeps.find((x) => x.id === c.id)!.difficulty).toBe(c.difficulty);
  });
  test('flagKey comes from the provided flagKeys map', () => {
    expect(byId('ITA').flagKey).toBe(flagKeys.ITA);
  });
});

describe('datasetHash', () => {
  test('stable for identical input and sensitive to changes', () => {
    const a = build();
    expect(datasetHash(a)).toBe(datasetHash(build()));
    const b = build();
    b[0] = { ...b[0], names: { ...b[0].names, en: 'Changed' } };
    expect(datasetHash(b)).not.toBe(datasetHash(a));
    expect(datasetHash(a)).toMatch(/^[0-9a-f]{12}$/);
  });
});

describe('borders and coordinates', () => {
  const withBorders = (patch: Record<string, string[]>) =>
    mledoze.map((m) => (m.cca3 in patch ? { ...m, borders: patch[m.cca3] } : m));
  const byIdOf = (list: ReturnType<typeof build>) => (id: string) => list.find((c) => c.id === id)!;

  test('borders are the union of both directions and are sorted', () => {
    const get = byIdOf(build(overrides, aliases, deps, withBorders({ ITA: ['VAT'], VAT: [] })));
    expect(get('ITA').borders).toEqual(['VAT']);
    expect(get('VAT').borders).toEqual(['ITA']);
  });
  test('ids outside the dataset are dropped', () => {
    const get = byIdOf(build(overrides, aliases, deps, withBorders({ ITA: ['VAT', 'ZZZ'] })));
    expect(get('ITA').borders).toEqual(['VAT']);
  });
  test('a removal entry deletes the edge from both sides, in either order', () => {
    const base = withBorders({ ITA: ['VAT'], VAT: ['ITA'] });
    for (const entry of ['ITA-VAT', 'VAT-ITA']) {
      const get = byIdOf(build(overrides, aliases, deps, base, [entry]));
      expect(get('ITA').borders).toEqual([]);
      expect(get('VAT').borders).toEqual([]);
    }
  });
  test('UNK in another country list becomes XKX', () => {
    const get = byIdOf(build(overrides, aliases, deps, withBorders({ RUS: ['UNK'], UNK: [] })));
    expect(get('RUS').borders).toEqual(['XKX']);
    expect(get('XKX').borders).toEqual(['RUS']);
  });
  test('latlng is copied from the source', () => {
    expect(build().find((c) => c.id === 'ITA')!.latlng).toEqual([42.83333333, 12.83333333]);
  });
});

describe('hasShape', () => {
  test('is true exactly for ids in shapeIds', () => {
    expect(byId('ITA').hasShape).toBe(true);
    expect(byId('USA').hasShape).toBe(true);
    expect(byId('VAT').hasShape).toBe(false);
  });
});
