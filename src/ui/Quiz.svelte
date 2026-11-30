<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { filterPool } from '../core/quiz/filter';
  import { isFinished, remainingMs } from '../core/quiz/session';
  import { getAllCountries } from '../data';
  import { localeState, t } from '../i18n/locale.svelte';
  import Countdown from './Countdown.svelte';
  import Flag from './Flag.svelte';
  import MapView from './MapView.svelte';
  import OptionLabel from './OptionLabel.svelte';
  import { correctAnswerText, promptFlagId, promptShapeId, promptText } from './question-text';
  import { navigate } from './router.svelte';
  import ShapeView from './ShapeView.svelte';
  import {
    advance,
    answer,
    app,
    ensureMap,
    expire,
    armClock,
    delayClock,
    questionNeedsMap,
    mapState,
    retryMap,
    sessionNeedsMap,
    timeoutCurrent,
  } from './state.svelte';

  const session = $derived(app.session!);
  let shown = $state(
    Math.max(0, Math.min(app.session!.answers.length, app.session!.questions.length - 1)),
  );
  const q = $derived(session.questions[shown]);
  const record = $derived(session.answers[shown]);
  const finished = $derived(isFinished(session));
  const isLast = $derived(shown + 1 >= session.questions.length || finished);
  const timerMode = $derived(session.config.timer.mode);
  // Sudden death always shows feedback; otherwise "end" feedback auto-advances.
  const autoAdvance = $derived(session.config.feedback === 'end' && !session.config.suddenDeath);

  // Map-dependent sessions wait for the topology; no timer runs or expires meanwhile.
  const needsMap = $derived(sessionNeedsMap(session));
  const mapBlocked = $derived(questionNeedsMap(q) && mapState.status !== 'ready');
  const sessionPool = $derived(filterPool(getAllCountries(), session.config.filter));
  let blockedSince: number | null = null;

  let typed = $state('');
  let recorded = $state(false);
  let headingEl: HTMLElement | undefined = $state();
  let statusEl: HTMLElement | undefined = $state();
  let inputEl: HTMLInputElement | undefined = $state();

  // Wall-clock for the timers (UI layer only; the core takes time as an argument).
  // Time spent before this screen first appeared (its code loading, a failed load and Retry) is
  // never charged to the first question. Runs in the script body, before any timer effect.
  armClock();
  let now = $state(Date.now());
  $effect(() => {
    if (timerMode === 'off' || mapBlocked) return;
    const id = setInterval(() => (now = Date.now()), 250);
    return () => clearInterval(id);
  });
  const remaining = $derived(remainingMs(session, now));

  // Start loading as soon as the quiz opens, so the map is usually ready by the first map question.
  $effect(() => {
    if (needsMap && mapState.status === 'idle') void ensureMap();
  });
  // Time spent waiting for the map on a map question is given back: no timer runs or expires meanwhile.
  $effect(() => {
    if (mapBlocked) {
      blockedSince ??= Date.now();
    } else if (blockedSince !== null) {
      const waited = Date.now() - blockedSince;
      blockedSince = null;
      delayClock(waited);
      now = Date.now();
    }
  });

  $effect(() => {
    if (mapBlocked || remaining === null || remaining > 0 || finished) return;
    if (timerMode === 'total') {
      expire();
      navigate('/summary');
    } else if (timerMode === 'perQuestion' && !record) {
      timeoutCurrent(q.id);
      // With feedback "end" nothing else would move the quiz on: advance (or finish) here.
      if (autoAdvance) {
        recorded = true;
        void next();
      }
    }
  });

  const locale = $derived(localeState.current);
  const flagId = $derived(promptFlagId(q));
  const shapeId = $derived(promptShapeId(q));
  const correctText = $derived(correctAnswerText(q, locale));
  const mapHighlights = $derived.by(() => {
    if (!record) return {};
    const out: Record<string, 'correct' | 'wrong'> = { [q.correctId]: 'correct' };
    if (record.given && !record.correct) out[record.given] = 'wrong';
    return out;
  });

  onMount(() => {
    // Coming back (browser Back) to a quiz that is already over: show the summary instead.
    if (isFinished(app.session!)) {
      navigate('/summary', { replace: true });
      return;
    }
    // An earlier failed load (e.g. from a country card) must not block a new map quiz.
    if (sessionNeedsMap(app.session!) && mapState.status === 'error') void retryMap();
    headingEl?.focus();
  });

  async function submit(given: string) {
    if (record || finished) return;
    answer(given, Date.now() - session.questionStartedAt, q.id);
    if (autoAdvance) {
      recorded = true;
      await next();
    } else {
      await tick();
      statusEl?.focus();
    }
  }

  const choose = (id: string) => submit(id);

  function submitTyped() {
    if (record || typed.trim() === '') return;
    submit(typed);
  }

  async function next() {
    if (isLast) {
      navigate('/summary');
      return;
    }
    shown += 1;
    typed = '';
    advance();
    await tick();
    (inputEl ?? headingEl)?.focus();
  }
</script>

{#if mapBlocked}
  <section class="quiz map-status" aria-live="polite">
    <p class="progress">
      {t('quiz.progress', { current: shown + 1, total: session.questions.length })}
    </p>
    {#if mapState.status === 'error'}
      <p>{t('map.error')}</p>
      <button type="button" class="primary" onclick={() => retryMap()}>{t('map.retry')}</button>
    {:else}
      <p>{t('map.loading')}</p>
    {/if}
  </section>
{:else}
  <section class="quiz">
    <div class="quiz-head">
      <p class="progress">
        {t('quiz.progress', { current: shown + 1, total: session.questions.length })}
      </p>
      {#if remaining !== null && (timerMode === 'total' || !record)}
        <Countdown ms={remaining} />
      {/if}
    </div>
    <h2 id="prompt" tabindex="-1" bind:this={headingEl}>{promptText(q, locale)}</h2>
    {#if flagId}
      <Flag id={flagId} alt={t('quiz.flagAlt')} prompt />
    {/if}
    {#if shapeId && mapState.world}
      <ShapeView world={mapState.world} id={shapeId} label={t('quiz.shapeAlt')} />
    {/if}

    {#if q.mode === 'mcq'}
      <div role="group" aria-labelledby="prompt" class="options kind-{q.optionKind}">
        {#each q.optionIds as id, i (id)}
          <button
            type="button"
            data-option-id={id}
            disabled={!!record}
            class:correct={!!record && id === q.correctId}
            class:wrong={!!record && id === record.given && !record.correct}
            aria-label={q.optionKind === 'flag' ? t('quiz.optionFlag', { n: i + 1 }) : undefined}
            onclick={() => choose(id)}
          >
            <OptionLabel kind={q.optionKind} {id} />
            {#if record && id === q.correctId}
              <span class="mark" aria-hidden="true">✓</span>
            {:else if record && id === record.given}
              <span class="mark" aria-hidden="true">✗</span>
            {/if}
          </button>
        {/each}
      </div>
    {:else if q.mode === 'boolean'}
      <div role="group" aria-labelledby="prompt" class="options kind-boolean">
        {#each ['true', 'false'] as value (value)}
          <button
            type="button"
            data-option-id={value}
            disabled={!!record}
            class:correct={!!record && value === String(q.expected)}
            class:wrong={!!record && value === record.given && !record.correct}
            onclick={() => choose(value)}
          >
            {t(value === 'true' ? 'quiz.true' : 'quiz.false')}
            {#if record && value === String(q.expected)}
              <span class="mark" aria-hidden="true">✓</span>
            {:else if record && value === record.given}
              <span class="mark" aria-hidden="true">✗</span>
            {/if}
          </button>
        {/each}
      </div>
    {:else if q.mode === 'map' && mapState.world}
      <MapView
        world={mapState.world}
        pool={sessionPool}
        highlights={mapHighlights}
        onpick={(id) => submit(id)}
        focusId={record ? q.correctId : null}
      />
      <div class="typed-actions">
        <button type="button" disabled={!!record} onclick={() => submit('')}>
          {t('quiz.skip')}
        </button>
      </div>
    {:else}
      <form
        class="typed"
        onsubmit={(e) => {
          e.preventDefault();
          submitTyped();
        }}
      >
        <label for="typed-answer">{t('quiz.typeAnswer')}</label>
        <input
          id="typed-answer"
          type="text"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          disabled={!!record}
          bind:value={typed}
          bind:this={inputEl}
        />
        <div class="typed-actions">
          <button type="submit" class="primary" disabled={!!record || typed.trim() === ''}>
            {t('quiz.submit')}
          </button>
          <button type="button" disabled={!!record} onclick={() => submit('')}>
            {t('quiz.skip')}
          </button>
        </div>
      </form>
    {/if}

    <div class="feedback" role="status" aria-live="polite" tabindex="-1" bind:this={statusEl}>
      {#if record && !autoAdvance}
        {#if record.timedOut}
          ⏱ {t('quiz.timeUp', { answer: correctText })}
        {:else if record.correct}
          ✓ {t('quiz.correct')}
        {:else}
          ✗ {t('quiz.wrong', { answer: correctText })}
        {/if}
      {:else if recorded}
        <span class="sr-only">{t('quiz.recorded')}</span>
      {/if}
    </div>

    {#if record && !autoAdvance}
      <button type="button" class="primary" onclick={next}>
        {isLast ? t('quiz.finish') : t('quiz.next')}
      </button>
    {/if}
  </section>
{/if}
