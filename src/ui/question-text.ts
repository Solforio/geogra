import type { Question } from '../core/questions/types';
import { getCountry } from '../data';
import type { Locale } from '../data/types';
import { capitalName, countryName, translate } from '../i18n';

/** The question (or, for true/false, the statement) as text in the given locale. */
export function promptText(q: Question, locale: Locale): string {
  const subject = getCountry(q.subjectId);
  if (q.mode === 'boolean') {
    const candidate = getCountry(q.candidateId ?? q.subjectId);
    switch (q.typeId) {
      case 'capital-of':
        return translate(locale, 'quiz.statement.capitalOf', {
          country: countryName(subject, locale),
          capital: capitalName(candidate, locale),
        });
      case 'country-of-capital':
        return translate(locale, 'quiz.statement.countryOfCapital', {
          capital: capitalName(subject, locale),
          country: countryName(candidate, locale),
        });
      case 'flag-to-country':
        return translate(locale, 'quiz.statement.flag', {
          country: countryName(candidate, locale),
        });
      case 'country-to-flag':
        return translate(locale, 'quiz.statement.flag', { country: countryName(subject, locale) });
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
  }
}

/** Id of the country whose flag is shown with the prompt, or null. */
export function promptFlagId(q: Question): string | null {
  if (q.typeId === 'flag-to-country') return q.subjectId;
  if (q.typeId === 'country-to-flag' && q.mode === 'boolean') return q.candidateId ?? q.subjectId;
  return null;
}

/** The right answer as text (capital name, country name, or True/False). */
export function correctAnswerText(q: Question, locale: Locale): string {
  if (q.mode === 'boolean') return translate(locale, q.expected ? 'quiz.true' : 'quiz.false');
  const subject = getCountry(q.subjectId);
  return q.optionKind === 'capital' ? capitalName(subject, locale) : countryName(subject, locale);
}
