import { describe, expect, test } from 'vitest';
import { createRng } from '../../src/core/rng';

const take = (seed: string | number, n: number) => {
  const r = createRng(seed);
  return Array.from({ length: n }, () => r.next());
};

describe('createRng', () => {
  test('same seed gives identical sequence', () => {
    expect(take('a', 10)).toEqual(take('a', 10));
  });
  test('different seeds give different sequences', () => {
    expect(take('a', 10)).not.toEqual(take('b', 10));
    expect(take(1, 10)).not.toEqual(take(2, 10));
  });
  test('next() is in [0,1)', () => {
    for (const v of take('range', 1000)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
  test('int(n) stays in range for n = 1, 2, 197', () => {
    const r = createRng('int');
    for (const n of [1, 2, 197]) {
      for (let i = 0; i < 1000; i++) {
        const v = r.int(n);
        expect(Number.isInteger(v)).toBe(true);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThan(n);
      }
    }
  });
  test('shuffle is a reproducible permutation and does not mutate input', () => {
    const input = Array.from({ length: 50 }, (_, i) => i);
    const copy = [...input];
    const a = createRng('s').shuffle(input);
    const b = createRng('s').shuffle(input);
    expect(input).toEqual(copy);
    expect(a).toEqual(b);
    expect([...a].sort((x, y) => x - y)).toEqual(input);
    expect(a).not.toEqual(input);
  });
  test('pick of empty array throws', () => {
    expect(() => createRng('p').pick([])).toThrow();
  });
  test('golden values for seed "geogra" (determinism pin)', () => {
    const r = createRng('geogra');
    const got = Array.from({ length: 5 }, () => r.int(1000));
    expect(got).toEqual([57, 607, 751, 277, 705]);
  });
});
