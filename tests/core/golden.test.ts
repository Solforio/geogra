import { describe, expect, test } from 'vitest';
import { buildQuiz } from '../../src/core/quiz/engine';
import { defaultSettings } from '../../src/core/quiz/settings';

describe('determinism pin (recorded in M2; shared challenge links will depend on it)', () => {
  test('seed "geogra" with default settings: ten question ids and the first options', () => {
    const qs = buildQuiz({ ...defaultSettings, seed: 'geogra' });
    expect(qs.map((q) => q.id)).toEqual([
      '0:flag-to-country:DJI',
      '1:flag-to-country:VCT',
      '2:flag-to-country:BFA',
      '3:flag-to-country:NLD',
      '4:flag-to-country:MMR',
      '5:flag-to-country:GNQ',
      '6:flag-to-country:FJI',
      '7:country-of-capital:TTO',
      '8:country-to-flag:JPN',
      '9:capital-of:SVK',
    ]);
    expect(qs[0].optionIds).toEqual(['DJI', 'RWA', 'TZA', 'MUS']);
  });
});
