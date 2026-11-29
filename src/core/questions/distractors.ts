import { primaryCapital } from '../../data';
import type { Country } from '../../data/types';
import type { Rng } from '../rng';
import { normalize } from '../text';
import { capitalKeys } from './capitals';
import type { Kind } from './types';

/** Keys of what the player sees for an option (the primary capital, the country name, or the flag image). */
function labelKeys(c: Country, kind: Kind): string[] {
  if (kind === 'flag') return [c.flagKey]; // identical-looking flags must not be offered together
  if (kind === 'capital') {
    const n = primaryCapital(c).names;
    return [normalize(n.it), normalize(n.en)];
  }
  return [normalize(c.names.it), normalize(c.names.en)];
}

/** Keys the subject blocks: for capitals ALL of its capitals count as right answers, not only the primary. */
function subjectKeys(c: Country, kind: Kind): string[] {
  return kind === 'capital' ? capitalKeys(c, 'all') : labelKeys(c, kind);
}

/**
 * Picks up to `count` distractors, preferring the subject subregion, then continent, then the whole pool.
 * Never returns the subject, duplicates, or countries whose option label collides with a chosen one
 * (or, for capitals, with any capital of the subject).
 */
export function pickDistractors(
  subject: Country,
  pool: readonly Country[],
  count: number,
  optionKind: Kind,
  rng: Rng,
): Country[] {
  const taken = new Set(subjectKeys(subject, optionKind));
  const chosen: Country[] = [];
  const tiers = [
    pool.filter((c) => c.subregion === subject.subregion),
    pool.filter((c) => c.continent === subject.continent),
    pool,
  ];
  for (const tier of tiers) {
    const candidates = rng.shuffle(tier.filter((c) => c.id !== subject.id));
    for (const c of candidates) {
      if (chosen.length >= count) return chosen;
      if (chosen.some((x) => x.id === c.id)) continue;
      const keys = labelKeys(c, optionKind);
      if (keys.some((k) => taken.has(k))) continue;
      keys.forEach((k) => taken.add(k));
      chosen.push(c);
    }
  }
  return chosen;
}
