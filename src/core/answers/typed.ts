import { getAllCountries } from '../../data';
import type { Country } from '../../data/types';
import { levenshtein, normalize } from '../text';

export type TypedKind = 'country' | 'capital';
export type Tolerance = 0 | 1 | 2;

const ARTICLE = /^(il|lo|la|le|i|gli|l|the|el|al)\s+/;
/** Inputs longer than this (after normalization) are never fuzzy-matched. */
const MAX_FUZZY_LENGTH = 64;

/** Normalized variants of a name: plain, apostrophe-split (L'Avana -> l avana), each also without a leading article. */
function variants(name: string): string[] {
  const plain = normalize(name);
  const split = normalize(name.replace(/['’]/g, ' '));
  const out = new Set<string>();
  for (const v of [plain, split]) {
    if (!v) continue;
    out.add(v);
    const stripped = v.replace(ARTICLE, '');
    if (stripped) out.add(stripped);
  }
  return [...out];
}

const cache = new Map<string, string[]>();

/** Every form accepted as an answer for this country (normalized, deduplicated). */
export function acceptedForms(c: Country, kind: TypedKind): string[] {
  const key = `${c.id}:${kind}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const names: string[] =
    kind === 'country'
      ? [c.names.it, c.names.en, ...c.aliases.it, ...c.aliases.en]
      : c.capitals.flatMap((cap) => [cap.names.it, cap.names.en]);
  const forms = [...new Set(names.flatMap(variants))];
  cache.set(key, forms);
  return forms;
}

function allowedDistance(tolerance: Tolerance, formLength: number): number {
  return Math.min(tolerance, Math.floor(formLength / 4));
}

/** Smallest distance between any input variant and any form, only counting distances within `limit(form)`. */
function bestDistance(
  inputs: string[],
  forms: string[],
  limit: (form: string) => number,
): number | null {
  let best: number | null = null;
  for (const form of forms) {
    const max = limit(form);
    for (const input of inputs) {
      if (Math.abs(input.length - form.length) > max) continue;
      const d = levenshtein(input, form);
      if (d <= max && (best === null || d < best)) best = d;
    }
  }
  return best;
}

/**
 * Checks a typed answer. Exact (normalized) matches are always correct. With tolerance > 0 a near miss is
 * accepted only when it is not at least as close to a *different* valid entity (Niger vs Nigeria, Iran vs Iraq).
 */
export function checkTyped(
  input: string,
  target: Country,
  kind: TypedKind,
  tolerance: Tolerance,
  pool: readonly Country[] = getAllCountries(),
): { correct: boolean; exact: boolean } {
  const inputs = variants(input);
  if (inputs.length === 0) return { correct: false, exact: false };

  const targetForms = acceptedForms(target, kind);
  if (inputs.some((i) => targetForms.includes(i))) return { correct: true, exact: true };
  if (tolerance === 0 || inputs.every((i) => i.length > MAX_FUZZY_LENGTH)) {
    return { correct: false, exact: false };
  }

  const best = bestDistance(inputs, targetForms, (f) => allowedDistance(tolerance, f.length));
  if (best === null) return { correct: false, exact: false };

  for (const other of pool) {
    if (other.id === target.id) continue;
    const forms = acceptedForms(other, kind);
    if (inputs.some((i) => forms.includes(i))) return { correct: false, exact: false };
    if (bestDistance(inputs, forms, () => best) !== null) return { correct: false, exact: false };
  }
  return { correct: true, exact: false };
}
