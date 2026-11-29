import { existsSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import type { Dataset } from '../../src/data/types';
import world from '../../src/data/world.json';

const data = world as unknown as Dataset;
const all = data.countries;
const sov = all.filter((c) => c.status !== 'dependency');
const deps = all.filter((c) => c.status === 'dependency');
const get = (id: string) => all.find((c) => c.id === id)!;
const primary = (id: string) => get(id).capitals.find((c) => c.primary)!;

describe('world.json', () => {
  test('has a version hash', () => {
    expect(data.version).toMatch(/^[0-9a-f]{12}$/);
  });
  test('242 entries: 197 sovereign (193 UN members + VAT, PSE, TWN, XKX) + 45 dependencies; unique alpha-3 ids', () => {
    expect(all).toHaveLength(242);
    expect(sov).toHaveLength(197);
    expect(deps).toHaveLength(45);
    expect(sov.filter((c) => c.status === 'un_member')).toHaveLength(193);
    for (const id of ['VAT', 'PSE', 'TWN', 'XKX']) expect(get(id)).toBeDefined();
    expect(new Set(all.map((c) => c.id)).size).toBe(242);
    for (const c of all) expect(c.id).toMatch(/^[A-Z]{3}$/);
  });
  test('every country has it/en names, a primary capital with both names, continent, difficulty', () => {
    for (const c of all) {
      expect(c.names.it.length, c.id).toBeGreaterThan(0);
      expect(c.names.en.length, c.id).toBeGreaterThan(0);
      expect(c.capitals.length, c.id).toBeGreaterThanOrEqual(1);
      expect(
        c.capitals.filter((x) => x.primary),
        c.id,
      ).toHaveLength(1);
      for (const cap of c.capitals) {
        expect(cap.names.it.length, c.id).toBeGreaterThan(0);
        expect(cap.names.en.length, c.id).toBeGreaterThan(0);
      }
      expect(c.continent, c.id).toBeTruthy();
      expect([1, 2, 3, 4, 5], c.id).toContain(c.difficulty);
    }
  });
  test('alias spot checks', () => {
    expect(get('MMR').names.it).toBe('Birmania');
    expect(get('MMR').aliases.it).toContain('Myanmar');
    expect(get('MMR').aliases.en.some((a) => /burma/i.test(a))).toBe(true);
    expect(get('CIV').names.it).toBe("Costa d'Avorio");
    expect(get('CIV').aliases.en.concat(get('CIV').names.en)).toContain("Côte d'Ivoire");
  });
  test('multi-capital spot checks', () => {
    expect(get('ZAF').capitals).toHaveLength(3);
    expect(primary('ZAF').names.en).toBe('Pretoria');
    expect(primary('NRU').names.en).toBe('Yaren');
  });
  test('capitals are current, not historical', () => {
    expect(primary('DEU').names.en).toBe('Berlin');
    expect(primary('NGA').names.en).toBe('Abuja');
    expect(primary('KAZ').names.en).toBe('Astana');
    expect(primary('BRA').names.en).toBe('Brasília');
    expect(primary('MMR').names.en).toBe('Naypyidaw');
    const all2 = all.flatMap((c) => c.capitals.map((x) => x.names.en));
    for (const former of ['Bonn', 'Lagos', 'Almaty', 'Rio de Janeiro', 'Yangon']) {
      expect(all2.includes(former), former).toBe(false);
    }
  });
  test('one population value per country (NLD, DNK, NZL)', () => {
    for (const id of ['NLD', 'DNK', 'NZL']) {
      expect(all.filter((c) => c.id === id)).toHaveLength(1);
      expect(get(id).population).toBeGreaterThan(1_000_000);
    }
  });
  test('every country has a flag svg', () => {
    for (const c of all) expect(existsSync(`public/flags/${c.id}.svg`), c.id).toBe(true);
  });
});

describe('dependencies', () => {
  test('each has a sovereignId pointing to an existing sovereign entry', () => {
    for (const d of deps) {
      expect(d.sovereignId, d.id).toBeTruthy();
      const sovereign = get(d.sovereignId!);
      expect(sovereign, d.id).toBeDefined();
      expect(sovereign.status, d.id).not.toBe('dependency');
    }
    for (const c of sov) expect(c.sovereignId, c.id).toBeUndefined();
  });
  test('spot checks: Greenland, Puerto Rico, Hong Kong, Macao', () => {
    expect(get('GRL').sovereignId).toBe('DNK');
    expect(primary('GRL').names.en).toBe('Nuuk');
    expect(get('PRI').sovereignId).toBe('USA');
    expect(primary('PRI').names.en).toBe('San Juan');
    expect(get('HKG').sovereignId).toBe('CHN');
    expect(primary('MAC').names.en).toBe('Macao');
  });
  test('Falkland Islands and French Guiana are south-american', () => {
    expect(get('FLK').continent).toBe('south-america');
    expect(get('GUF').continent).toBe('south-america');
  });
  test('excluded territories are absent', () => {
    for (const id of ['ATA', 'BVT', 'HMD', 'SGS', 'UMI', 'ATF', 'IOT', 'ESH']) {
      expect(
        all.some((c) => c.id === id),
        id,
      ).toBe(false);
    }
  });
  test('primary capitals pinned for multi-capital sovereigns', () => {
    expect(primary('BEN').names.en).toBe('Porto-Novo');
    expect(primary('MYS').names.en).toBe('Kuala Lumpur');
    expect(primary('PSE').names.en).toBe('Ramallah');
    expect(primary('SWZ').names.en).toBe('Mbabane');
    expect(primary('YEM').names.en).toBe('Sanaa');
    expect(primary('ZAF').names.en).toBe('Pretoria');
  });
});

describe('flagKey', () => {
  test('every entry has a 12-hex flagKey', () => {
    for (const c of all) expect(c.flagKey, c.id).toMatch(/^[0-9a-f]{12}$/);
  });
  test('known look-alike groups share keys: France with its overseas territories, Norway/Svalbard', () => {
    for (const id of ['BLM', 'GLP', 'GUF', 'MAF', 'MYT', 'REU', 'SPM', 'WLF']) {
      expect(get(id).flagKey, id).toBe(get('FRA').flagKey);
    }
    expect(get('SJM').flagKey).toBe(get('NOR').flagKey);
    expect(get('BES').flagKey).toBe(get('NLD').flagKey);
    expect(get('SHN').flagKey).toBe(get('GBR').flagKey);
  });
  test('sovereign entries share a flagKey only inside the documented look-alike group Monaco/Indonesia', () => {
    const groups = new Map<string, string[]>();
    for (const c of sov) groups.set(c.flagKey, [...(groups.get(c.flagKey) ?? []), c.id]);
    const shared = [...groups.values()].filter((g) => g.length > 1).map((g) => g.sort().join('='));
    expect(shared).toEqual(['IDN=MCO']);
  });
});

describe('Italian names of dependencies', () => {
  test('Saint-Barthélemy and Guadalupa are named correctly', () => {
    expect(get('BLM').names.it).toBe('Saint-Barthélemy');
    expect(get('GLP').names.it).toBe('Guadalupa');
  });
});

describe('borders and coordinates', () => {
  test('every entry has sorted borders and a valid latlng', () => {
    for (const c of all) {
      expect(Array.isArray(c.borders), c.id).toBe(true);
      expect([...c.borders].sort(), c.id).toEqual(c.borders);
      expect(c.latlng[0], c.id).toBeGreaterThanOrEqual(-90);
      expect(c.latlng[0], c.id).toBeLessThanOrEqual(90);
      expect(c.latlng[1], c.id).toBeGreaterThanOrEqual(-180);
      expect(c.latlng[1], c.id).toBeLessThanOrEqual(180);
    }
  });
  test('borders are symmetric and only reference dataset entries', () => {
    const ids = new Set(all.map((c) => c.id));
    for (const c of all) {
      for (const b of c.borders) {
        expect(ids.has(b), c.id + '->' + b).toBe(true);
        expect(get(b).borders.includes(c.id), c.id + '<->' + b).toBe(true);
      }
    }
  });
  test('spot checks', () => {
    expect(get('ITA').borders).toEqual(['AUT', 'CHE', 'FRA', 'SMR', 'SVN', 'VAT']);
    expect(get('XKX').borders).toContain('SRB');
    expect(get('LKA').borders).not.toContain('IND');
    expect(get('AUS').borders).toEqual([]);
    expect(get('GIB').borders).toEqual(['ESP']);
    expect(get('ESP').borders).toContain('GIB');
    expect(get('GUF').borders).toEqual(expect.arrayContaining(['BRA', 'SUR']));
    expect(get('BRA').borders).toContain('GUF');
  });
  test('Svalbard has an explicit area so it is not treated as unknown', () => {
    expect(get('SJM').area).toBe(62422);
  });
});
