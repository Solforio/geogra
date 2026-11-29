<script lang="ts">
  import { tick } from 'svelte';
  import { getCountry } from '../data';
  import { capitalName, countryName } from '../i18n';
  import { localeState, t } from '../i18n/locale.svelte';
  import type { Question } from '../core/questions/types';
  import Flag from './Flag.svelte';
  import OptionLabel from './OptionLabel.svelte';
  import { navigate } from './router.svelte';
  import { answer, app } from './state.svelte';

  const session = $derived(app.session!);
  let shown = $state(
    Math.max(0, Math.min(app.session!.answers.length, app.session!.questions.length - 1)),
  );
  const q = $derived(session.questions[shown]);
  const record = $derived(session.answers[shown]);
  const isLast = $derived(shown + 1 >= session.questions.length);

  let startedAt = performance.now();
  let headingEl: HTMLElement | undefined = $state();
  let statusEl: HTMLElement | undefined = $state();

  function promptText(question: Question): string {
    const subject = getCountry(question.subjectId);
    const locale = localeState.current;
    switch (question.typeId) {
      case 'capital-of':
        return t('quiz.question.capitalOf', { country: countryName(subject, locale) });
      case 'country-of-capital':
        return t('quiz.question.countryOfCapital', { capital: capitalName(subject, locale) });
      case 'flag-to-country':
        return t('quiz.question.flagToCountry');
      case 'country-to-flag':
        return t('quiz.question.countryToFlag', { country: countryName(subject, locale) });
    }
  }

  const correctText = $derived.by(() => {
    const subject = getCountry(q.subjectId);
    return q.optionKind === 'capital'
      ? capitalName(subject, localeState.current)
      : countryName(subject, localeState.current);
  });

  async function choose(id: string) {
    if (record) return;
    answer(id, Math.round(performance.now() - startedAt));
    await tick();
    statusEl?.focus();
  }

  async function next() {
    if (isLast) {
      navigate('/summary');
      return;
    }
    shown += 1;
    startedAt = performance.now();
    await tick();
    headingEl?.focus();
  }
</script>

<section class="quiz">
  <p class="progress">
    {t('quiz.progress', { current: shown + 1, total: session.questions.length })}
  </p>
  <h2 id="prompt" tabindex="-1" bind:this={headingEl}>{promptText(q)}</h2>
  {#if q.promptKind === 'flag'}
    <Flag id={q.subjectId} alt={t('quiz.flagAlt')} prompt />
  {/if}

  <div role="group" aria-labelledby="prompt" class="options kind-{q.optionKind}">
    {#each q.optionIds as id, i (id)}
      <button
        type="button"
        data-option-id={id}
        disabled={!!record}
        class:correct={!!record && id === q.correctId}
        class:wrong={!!record && id === record.chosenId && !record.correct}
        aria-label={q.optionKind === 'flag' ? t('quiz.optionFlag', { n: i + 1 }) : undefined}
        onclick={() => choose(id)}
      >
        <OptionLabel kind={q.optionKind} {id} />
        {#if record && id === q.correctId}
          <span class="mark" aria-hidden="true">✓</span>
        {:else if record && id === record.chosenId}
          <span class="mark" aria-hidden="true">✗</span>
        {/if}
      </button>
    {/each}
  </div>

  <div class="feedback" role="status" aria-live="polite" tabindex="-1" bind:this={statusEl}>
    {#if record}
      {record.correct ? `✓ ${t('quiz.correct')}` : `✗ ${t('quiz.wrong', { answer: correctText })}`}
    {/if}
  </div>

  {#if record}
    <button type="button" class="primary" onclick={next}>
      {isLast ? t('quiz.finish') : t('quiz.next')}
    </button>
  {/if}
</section>
