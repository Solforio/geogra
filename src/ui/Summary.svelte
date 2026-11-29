<script lang="ts">
  import { score } from '../core/quiz/session';
  import { getCountry } from '../data';
  import { countryName } from '../i18n';
  import { localeState, t } from '../i18n/locale.svelte';
  import OptionLabel from './OptionLabel.svelte';
  import { app, reset } from './state.svelte';

  const session = $derived(app.session!);
  const result = $derived(score(session));
  const mistakes = $derived(
    session.answers
      .filter((a) => !a.correct)
      .map((a) => ({ a, q: session.questions.find((q) => q.id === a.questionId)! })),
  );
</script>

<section class="summary">
  <h2>{t('summary.title')}</h2>
  <p class="score">{t('summary.score', result)}</p>

  {#if mistakes.length === 0}
    <p>{t('summary.noMistakes')}</p>
  {:else}
    <h3>{t('summary.mistakes')}</h3>
    <ul class="mistakes">
      {#each mistakes as { a, q } (q.id)}
        <li data-mistake>
          <strong>{countryName(getCountry(q.subjectId), localeState.current)}</strong>
          <span>
            {t('summary.yourAnswer')}:
            {#if a.given !== null && q.mode === 'mcq'}
              <OptionLabel kind={q.optionKind} id={a.given} named />
            {:else}
              {a.given || '—'}
            {/if}
          </span>
          <span>
            {t('summary.correctAnswer')}: <OptionLabel kind={q.optionKind} id={q.correctId} named />
          </span>
        </li>
      {/each}
    </ul>
  {/if}

  <button type="button" class="primary" onclick={reset}>{t('summary.playAgain')}</button>
</section>
