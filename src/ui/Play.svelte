<script lang="ts">
  import { onMount } from 'svelte';
  import { ROUND_SIZES, catalogSettings, getCatalogEntry } from '../core/catalog';
  import { defaultFilter, filterPool } from '../core/quiz/filter';
  import { getAllCountries } from '../data';
  import { t } from '../i18n/locale.svelte';
  import { navigate, router } from './router.svelte';
  import { screens } from './screens';
  import { settingsState, startCatalogQuiz } from './state.svelte';

  const entry = $derived(getCatalogEntry(router.arg));
  let count = $state<number | 'all'>(10);
  let modeIndex = $state(0);
  let failed = $state(false);
  let headingEl = $state<HTMLHeadingElement>();

  const countries = filterPool(getAllCountries(), defaultFilter).length;

  onMount(() => {
    headingEl?.focus();
    // Warm the quiz screen so Start does not wait for its code.
    void screens.quiz.load();
  });

  function start() {
    failed = !startCatalogQuiz(router.arg, count, modeIndex);
  }

  function customize() {
    if (!entry) return;
    settingsState.current = catalogSettings(entry, count, modeIndex);
    navigate('/config');
  }
</script>

{#if entry}
  <section class="play">
    <h1 bind:this={headingEl} tabindex="-1">{t(`catalog.${entry.id}.title`)}</h1>
    <p class="subtitle">{t(`catalog.${entry.id}.desc`)}</p>
    <ul class="chips">
      <li class="chip">{t('play.tag.countries', { n: countries })}</li>
      <li class="chip">{t('play.tag.noTimer')}</li>
    </ul>

    <div class="field" role="group" aria-label={t('play.rounds')}>
      <span class="field-label" aria-hidden="true">{t('play.rounds')}</span>
      <div class="toggles">
        {#each ROUND_SIZES as size (size)}
          <button type="button" aria-pressed={count === size} onclick={() => (count = size)}>
            {size === 'all' ? t('config.countAll') : size}
          </button>
        {/each}
      </div>
    </div>

    {#if entry.modes.length > 1}
      <div class="field" role="group" aria-label={t('play.mode')}>
        <span class="field-label" aria-hidden="true">{t('play.mode')}</span>
        <div class="toggles">
          {#each entry.modes as modes, i (i)}
            <button type="button" aria-pressed={modeIndex === i} onclick={() => (modeIndex = i)}>
              {t(`config.mode.${modes[0]}`)}
            </button>
          {/each}
        </div>
      </div>
    {/if}

    {#if failed}
      <p role="alert" class="error">{t('play.empty')}</p>
    {/if}

    <div class="actions">
      <button type="button" class="primary" onclick={start}>{t('play.start')}</button>
      <button type="button" onclick={customize}>{t('play.custom')}</button>
    </div>
  </section>
{/if}
