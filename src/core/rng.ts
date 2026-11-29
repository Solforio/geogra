export interface Rng {
  /** Uniform float in [0, 1). */
  next(): number;
  /** Integer n with 0 <= n < maxExclusive. */
  int(maxExclusive: number): number;
  pick<T>(items: readonly T[]): T;
  /** Returns a new array (Fisher–Yates); never mutates the input. */
  shuffle<T>(items: readonly T[]): T[];
}

// xmur3 string hash -> 32-bit seed. Shared challenge links depend on this
// staying stable: never change the algorithms below without a dataset/link version bump.
function hashSeed(seed: string): number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

export function createRng(seed: string | number): Rng {
  // mulberry32
  let state = (typeof seed === 'number' ? seed >>> 0 : hashSeed(seed)) >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (maxExclusive: number) => Math.floor(next() * maxExclusive);
  return {
    next,
    int,
    pick(items) {
      if (items.length === 0) throw new Error('pick() from empty array');
      return items[int(items.length)];
    },
    shuffle(items) {
      const a = [...items];
      for (let i = a.length - 1; i > 0; i--) {
        const j = int(i + 1);
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },
  };
}
