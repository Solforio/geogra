import type { Question } from '../core/questions/types';
import { getCountry } from '../data';
import type { Locale } from '../data/types';
import { capitalName, countryName, translate } from '../i18n';

/** The question (or, for true/false, the statement) as text in the given locale. */
export function promptText(q: Question, locale: Locale): string {
  const subject = getCountry(q.subjectId);
  const name = (id: string) => countryName(getCountry(id), locale);
  if (q.mode === 'boolean') {
    const candidate = q.candidateId ?? q.subjectId;
    switch (q.typeId) {
      case 'capital-of':
        return translate(locale, 'quiz.statement.capitalOf', {
          country: countryName(subject, locale),
          capital: capitalName(getCountry(candidate), locale),
        });
      case 'country-of-capital':
        return translate(locale, 'quiz.statement.countryOfCapital', {
          capital: capitalName(subject, locale),
          country: name(candidate),
        });
      case 'flag-to-country':
        return translate(locale, 'quiz.statement.flag', { country: name(candidate) });
      case 'country-to-flag':
        return translate(locale, 'quiz.statement.flag', { country: countryName(subject, locale) });
      case 'continent-of':
        return translate(locale, 'quiz.statement.continent', {
          country: countryName(subject, locale),
          continent: translate(locale, `continent.${candidate}`),
        });
      case 'shape-to-country':
        return translate(locale, 'quiz.statement.shape', { country: name(candidate) });
      case 'locate-on-map':
        return translate(locale, 'quiz.question.locate', { country: countryName(subject, locale) });
      case 'neighbor-of':
        return translate(locale, 'quiz.statement.neighbor', {
          country: countryName(subject, locale),
          other: name(candidate),
        });
    }
  }
  switch (q.typeId) {
    case 'capital-of':
      return translate(locale, 'quiz.question.capitalOf', {
        country: countryName(subject, locale),
      });
    case 'country-of-capital':
      return translate(locale, 'quiz.question.countryOfCapital', {
        capital: capitalName(subject, locale),
      });
    case 'flag-to-country':
      return translate(locale, 'quiz.question.flagToCountry');
    case 'country-to-flag':
      return translate(locale, 'quiz.question.countryToFlag', {
        country: countryName(subject, locale),
      });
    case 'continent-of':
      return translate(locale, 'quiz.question.continentOf', {
        country: countryName(subject, locale),
      });
    case 'shape-to-country':
      return translate(locale, 'quiz.question.shapeToCountry');
    case 'locate-on-map':
      return translate(locale, 'quiz.question.locate', { country: countryName(subject, locale) });
    case 'neighbor-of':
      return translate(locale, 'quiz.question.neighborOf', {
        country: countryName(subject, locale),
      });
  }
}

/** Id of the country whose flag is shown with the prompt, or null. */
export function promptFlagId(q: Question): string | null {
  if (q.typeId === 'flag-to-country') return q.subjectId;
  if (q.typeId === 'country-to-flag' && q.mode === 'boolean') return q.candidateId ?? q.subjectId;
  return null;
}

/**
 * Id of the country whose silhouette is shown with the prompt, or null. It is always the subject: for true/false
 * the statement names the candidate (as for flags), so the answer depends on the pair.
 */
export function promptShapeId(q: Question): string | null {
  return q.typeId === 'shape-to-country' ? q.subjectId : null;
}

/** The right answer as text (capital, country or continent name, or True/False). */
export function correctAnswerText(q: Question, locale: Locale): string {
  if (q.mode === 'boolean') return translate(locale, q.expected ? 'quiz.true' : 'quiz.false');
  if (q.optionKind === 'continent') return translate(locale, `continent.${q.correctId}`);
  // For neighbor questions the right answer is a neighbor (correctId), not the subject.
  if (q.typeId === 'neighbor-of') return countryName(getCountry(q.correctId), locale);
  const subject = getCountry(q.subjectId);
  return q.optionKind === 'capital' ? capitalName(subject, locale) : countryName(subject, locale);
}
