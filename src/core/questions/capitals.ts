import { primaryCapital } from '../../data';
import type { Country } from '../../data/types';
import { normalize } from '../text';

/** Normalized capital names (it and en) of a country: only the primary capital, or all of them. */
export function capitalKeys(c: Country, scope: 'primary' | 'all'): string[] {
  const capitals = scope === 'primary' ? [primaryCapital(c)] : c.capitals;
  return [
    ...new Set(capitals.flatMap((cap) => [normalize(cap.names.it), normalize(cap.names.en)])),
  ];
}

/**
 * True when `other` has a capital with the same name as the capital shown for `prompt`
 * (e.g. Jamaica and Norfolk Island both have Kingston): "X is the capital of ?" would have two answers.
 */
export function sharesPromptCapital(prompt: Country, other: Country): boolean {
  if (prompt.id === other.id) return false;
  const shown = new Set(capitalKeys(prompt, 'primary'));
  return capitalKeys(other, 'all').some((k) => shown.has(k));
}
