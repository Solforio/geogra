<script lang="ts">
  import { onMount } from 'svelte';
  import { score } from '../core/quiz/session';
  import { localeState, t } from '../i18n/locale.svelte';
  import CountryCard from './CountryCard.svelte';
  import Flag from './Flag.svelte';
  import OptionLabel from './OptionLabel.svelte';
  import { correctAnswerText, promptFlagId, promptShapeId, promptText } from './question-text';
  import ShapeView from './ShapeView.svelte';
  import { app, ensureMap, mapState, reset } from './state.svelte';

  const session = $derived(app.session!);
  const result = $derived(score(session));
  const rows = $derived(session.answers.map((a, i) => ({ a, q: session.questions[i] })));
  const mistakes = $derived(rows.filter((r) => !r.a.correct).length);
  const locale = $derived(localeState.current);

  let headingEl: HTMLElement | undefined = $state();
  let cardId = $state<string | null>(null);
  let opener: HTMLElement | null = null;

  onMount(() => headingEl?.focus());

  // Silhouette thumbnails need the map; it is only requested when there is a shape question.
  $effect(() => {
    if (rows.some((r) => promptShapeId(r.q)) && mapState.status === 'idle') void ensureMap();
  });

  function openCard(id: string, e: MouseEvent) {
    opener = e.currentTarget as HTMLElement;
    cardId = id;
  }
  function closeCard() {
    cardId = null;
    opener?.focus();
  }
</script>

<section class="summary">
  <h2 tabindex="-1" bind:this={headingEl}>{t('summary.title')}</h2>
  <p class="score">
    {session.config.suddenDeath
      ? t('summary.streak', { correct: result.correct })
      : t('summary.score', result)}
  </p>

  {#if mistakes === 0}
    <p>{t('summary.noMistakes')}</p>
  {/if}

  <h3>{t('summary.review')}</h3>
  <ol class="rows">
    {#each rows as { a, q } (q.id)}
      {@const flagId = promptFlagId(q)}
      <li data-row data-mistake={a.correct ? undefined : ''}>
        <p class="row-head">
          <span class="mark" aria-hidden="true">{a.timedOut ? '⏱' : a.correct ? '✓' : '✗'}</span>
          <span class="sr-only">
            {t(
              a.timedOut
                ? 'summary.markTimeout'
                : a.correct
                  ? 'summary.markCorrect'
                  : 'summary.markWrong',
            )}
          </span>
          <span class="prompt">{promptText(q, locale)}</span>
        </p>
        {#if flagId}
          <Flag id={flagId} alt="" />
        {/if}
        {#if promptShapeId(q) && mapState.world}
          <ShapeView
            world={mapState.world}
            id={promptShapeId(q)!}
            size={96}
            label={t('summary.shapeAlt')}
          />
        {/if}
        <span>
          {t('summary.yourAnswer')}
          {#if a.timedOut || !a.given}
            {t('summary.noAnswer')}
          {:else if q.mode === 'mcq' || q.mode === 'map'}
            <OptionLabel kind={q.optionKind} id={a.given} named />
          {:else if q.mode === 'boolean'}
            {t(a.given === 'true' ? 'quiz.true' : 'quiz.false')}
          {:else}
            {a.given}
          {/if}
        </span>
        <span>
          {t('summary.correctAnswer')}
          {#if q.mode === 'mcq' && q.optionKind === 'flag'}
            <OptionLabel kind="flag" id={q.correctId} named />
          {:else}
            {correctAnswerText(q, locale)}
          {/if}
        </span>
        <button type="button" onclick={(e) => openCard(q.subjectId, e)}>
          {t('summary.countryCard')}
        </button>
      </li>
    {/each}
  </ol>

  <button type="button" class="primary" onclick={reset}>{t('summary.playAgain')}</button>

  {#if cardId}
    <CountryCard id={cardId} onclose={closeCard} />
  {/if}
</section>
