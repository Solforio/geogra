import { describe, expect, test } from 'vitest';
import { levenshtein, normalize } from '../../src/core/text';

describe('normalize', () => {
  test.each([
    ["Côte d'Ivoire", 'cote divoire'],
    ['  São   Tomé e Príncipe ', 'sao tome e principe'],
    ['Łódź', 'lodz'],
    ['København', 'kobenhavn'],
    ['Straße', 'strasse'],
    ['Đà Nẵng', 'da nang'],
    ['Guinea-Bissau', 'guinea bissau'],
  ])('%s -> %s', (input, expected) => {
    expect(normalize(input)).toBe(expected);
  });
});

describe('levenshtein', () => {
  test('known distances', () => {
    expect(levenshtein('niger', 'nigeria')).toBe(2);
    expect(levenshtein('', 'abc')).toBe(3);
    expect(levenshtein('iran', 'iran')).toBe(0);
  });
});
