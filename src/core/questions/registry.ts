import { isFlagUnique, primaryCapital } from '../../data';
import type { Country } from '../../data/types';
import { normalize } from '../text';
import { poolNeighbors, poolNonNeighbors } from './neighbors';
import type { QuestionType, QuestionTypeId } from './types';

/** Capital questions skip countries whose capital has the same name as the country in either language (it gives the answer away). */
const sameNameAsCountry = (c: Country) => {
  const n = primaryCapital(c).names;
  return normalize(n.it) === normalize(c.names.it) || normalize(n.en) === normalize(c.names.en);
};
const hasCapital = (c: Country) => c.capitals.length > 0 && !sameNameAsCountry(c);
const always = isFlagUnique;

/** Silhouettes of smaller entities are unrecognizable, so shape questions skip them. */
export const SHAPE_MIN_AREA = 2000;

export const questionTypes: Record<QuestionTypeId, QuestionType> = {
  'capital-of': {
    id: 'capital-of',
    promptKind: 'country',
    optionKind: 'capital',
    eligible: hasCapital,
  },
  'country-of-capital': {
    id: 'country-of-capital',
    promptKind: 'capital',
    optionKind: 'country',
    eligible: hasCapital,
  },
  'flag-to-country': {
    id: 'flag-to-country',
    promptKind: 'flag',
    optionKind: 'country',
    eligible: always,
  },
  'country-to-flag': {
    id: 'country-to-flag',
    promptKind: 'country',
    optionKind: 'flag',
    eligible: always,
  },
  'continent-of': {
    id: 'continent-of',
    promptKind: 'country',
    optionKind: 'continent',
    eligible: () => true,
  },
  'shape-to-country': {
    id: 'shape-to-country',
    promptKind: 'shape',
    optionKind: 'country',
    eligible: (c) => c.hasShape && c.area >= SHAPE_MIN_AREA,
  },
  'locate-on-map': {
    id: 'locate-on-map',
    promptKind: 'country',
    optionKind: 'country',
    // Every entity has coordinates, so even polygon-less Gibraltar can be located (ring marker).
    eligible: () => true,
  },
  'neighbor-of': {
    id: 'neighbor-of',
    promptKind: 'country',
    optionKind: 'country',
    eligible: (c) => c.borders.length > 0,
    // Needs a neighbor in the pool and at least one non-neighbor to use as a distractor.
    usable: (c, pool) =>
      poolNeighbors(c, pool).length >= 1 && poolNonNeighbors(c, pool).length >= 1,
  },
};
