import { describe, expect, test } from 'vitest';
import { validateAnswer } from '../../src/core/answers/modes';
import { generateQuestion } from '../../src/core/questions/generate';
import { questionTypes } from '../../src/core/questions/registry';
import type { Question } from '../../src/core/questions/types';
import { createRng } from '../../src/core/rng';
import { getAllCountries, getCountry, primaryCapital } from '../../src/data';
import { normalize } from '../../src/core/text';

const pool = getAllCountries(); // includes dependencies: JAM/NFK share "Kingston", ABW/BES share "Oranjestad"

describe('countries that share a capital name never produce two right answers', () => {
  test('country-of-capital mcq: the prompt capital never has a second matching country among the options', () => {
    for (const [subject, twin] of [
      ['NFK', 'JAM'],
      ['JAM', 'NFK'],
      ['ABW', 'BES'],
    ] as const) {
      for (let s = 0; s < 150; s++) {
        const q = generateQuestion(
          questionTypes['country-of-capital'],
          getCountry(subject),
          pool,
          6,
          createRng(`${subject}${s}`),
        );
        expect(q.optionIds, `${subject} seed ${s}`).not.toContain(twin);
      }
    }
  });

  test('capital-of mcq for BES never offers ABW (its primary capital is a capital of BES)', () => {
    for (let s = 0; s < 150; s++) {
      const q = generateQuestion(
        questionTypes['capital-of'],
        getCountry('BES'),
        pool,
        6,
        createRng(`bes${s}`),
      );
      expect(q.optionIds).not.toContain('ABW');
    }
  });

  test('capital option labels are pairwise distinct and never equal any capital of the subject', () => {
    for (let s = 0; s < 100; s++) {
      const subject = getCountry('BES');
      const q = generateQuestion(questionTypes['capital-of'], subject, pool, 6, createRng(`k${s}`));
      const subjectNames = new Set(
        subject.capitals.flatMap((c) => [normalize(c.names.it), normalize(c.names.en)]),
      );
      const labels = q.optionIds
        .filter((id) => id !== 'BES')
        .map((id) => normalize(primaryCapital(getCountry(id)).names.en));
      expect(new Set(labels).size).toBe(labels.length);
      for (const l of labels) expect(subjectNames.has(l)).toBe(false);
    }
  });

  test('boolean country-of-capital: a country sharing the prompt capital is never a false candidate', () => {
    for (let s = 0; s < 300; s++) {
      const q = generateQuestion(
        questionTypes['country-of-capital'],
        getCountry('JAM'),
        pool,
        4,
        createRng(`bool${s}`),
        'boolean',
      );
      expect(q.candidateId).not.toBe('NFK');
    }
  });

  test('typed country-of-capital accepts every country that has that capital', () => {
    const q: Question = {
      id: '0:country-of-capital:NFK',
      typeId: 'country-of-capital',
      subjectId: 'NFK',
      promptKind: 'capital',
      optionKind: 'country',
      mode: 'typed',
      optionIds: [],
      correctId: 'NFK',
    };
    const opts = { typoTolerance: 1 as const };
    expect(validateAnswer(q, 'Norfolk Island', opts)).toBe(true);
    expect(validateAnswer(q, 'Giamaica', opts)).toBe(true);
    expect(validateAnswer(q, 'Italia', opts)).toBe(false);
  });
});
