import { describe, expect, test } from 'vitest';
import { buildQuiz } from '../../src/core/quiz/engine';
import { defaultSettings } from '../../src/core/quiz/settings';

describe('determinism pin (recorded in M2; shared challenge links will depend on it)', () => {
  test('seed "geogra" with default settings: ten question ids and the first options', () => {
    const qs = buildQuiz({ ...defaultSettings, seed: 'geogra' });
    expect(qs.map((q) => q.id)).toEqual([
      '0:country-of-capital:FJI',
      '1:flag-to-country:NZL',
      '2:country-to-flag:CPV',
      '3:country-of-capital:MMR',
      '4:country-of-capital:MWI',
      '5:capital-of:FRA',
      '6:country-to-flag:MHL',
      '7:country-of-capital:SWE',
      '8:country-of-capital:GEO',
      '9:flag-to-country:KAZ',
    ]);
    expect(qs[0].optionIds).toEqual(['FJI', 'VUT', 'PNG', 'SLB']);
  });
});
