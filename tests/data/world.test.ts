import { existsSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import type { Dataset } from '../../src/data/types';
import world from '../../src/data/world.json';

const data = world as unknown as Dataset;
const all = data.countries;
const get = (id: string) => all.find((c) => c.id === id)!;
const primary = (id: string) => get(id).capitals.find((c) => c.primary)!;

describe('world.json', () => {
  test('has a version hash', () => {
    expect(data.version).toMatch(/^[0-9a-f]{12}$/);
  });
  test('197 countries: 193 UN members + VAT, PSE, TWN, XKX; unique alpha-3 ids', () => {
    expect(all).toHaveLength(197);
    expect(all.filter((c) => c.status === 'un_member')).toHaveLength(193);
    for (const id of ['VAT', 'PSE', 'TWN', 'XKX']) expect(get(id)).toBeDefined();
    expect(new Set(all.map((c) => c.id)).size).toBe(197);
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
