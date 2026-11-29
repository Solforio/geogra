import type { Country } from '../../data/types';
import type { QuestionType, QuestionTypeId } from './types';

const hasCapital = (c: Country) => c.capitals.length > 0;
const always = () => true;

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
};
