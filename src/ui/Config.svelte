<script lang="ts">
  import { compatibleModes } from '../core/answers/modes';
  import { builtInPresets, type Preset } from '../core/presets';
  import { countUsableSubjects } from '../core/quiz/engine';
  import { defaultFilter, filterOptions, filterPool } from '../core/quiz/filter';
  import type { QuizSettings } from '../core/quiz/settings';
  import type { AnswerModeId, QuestionTypeId } from '../core/questions/types';
  import type { Continent } from '../data/types';
  import { getAllCountries } from '../data';
  import { t } from '../i18n/locale.svelte';
  import { deletePreset, loadSavedPresets, savePreset } from '../storage/presets';
  import { settingsState, startQuizWith } from './state.svelte';

  const s = settingsState.current;
  const all = getAllCountries();

  const TYPES: { id: QuestionTypeId; key: string }[] = [
    { id: 'capital-of', key: 'config.type.capitalOf' },
    { id: 'country-of-capital', key: 'config.type.countryOfCapital' },
    { id: 'flag-to-country', key: 'config.type.flagToCountry' },
    { id: 'country-to-flag', key: 'config.type.countryToFlag' },
    { id: 'continent-of', key: 'config.type.continentOf' },
    { id: 'neighbor-of', key: 'config.type.neighborOf' },
    { id: 'shape-to-country', key: 'config.type.shapeToCountry' },
    { id: 'locate-on-map', key: 'config.type.locate' },
  ];
  const MODES: { id: AnswerModeId; key: string }[] = [
    { id: 'mcq', key: 'config.mode.mcq' },
    { id: 'typed', key: 'config.mode.typed' },
    { id: 'boolean', key: 'config.mode.boolean' },
    { id: 'map', key: 'config.mode.map' },
  ];
  const CONTINENTS: Continent[] = [
    'africa',
    'asia',
    'europe',
    'north-america',
    'south-america',
    'oceania',
  ];

  // count: number input + "all" checkbox kept in local state, mirrored into the settings.
  let countAll = $state(s.count === 'all');
  let countNum = $state<number>(typeof s.count === 'number' ? s.count : 10);
  $effect(() => {
    s.count = countAll ? 'all' : Math.max(1, Math.floor(Number(countNum)) || 10);
  });

  const pool = $derived(filterPool(all, s.filter));
  const options = $derived(
    filterOptions(
      filterPool(all, {
        ...defaultFilter,
        continents: s.filter.continents,
        includeDependencies: s.filter.includeDependencies,
      }),
    ),
  );
  const subregionChoices = $derived(
    options.regions
      .filter((r) => s.filter.regions.length === 0 || s.filter.regions.includes(r.region))
      .flatMap((r) => r.subregions),
  );

  // Drop selections that disappeared after narrowing the continents/regions.
  $effect(() => {
    const regions = new Set(options.regions.map((r) => r.region));
    const keptRegions = s.filter.regions.filter((r) => regions.has(r));
    if (keptRegions.length !== s.filter.regions.length) s.filter.regions = keptRegions;
    const subs = new Set(subregionChoices);
    const keptSubs = s.filter.subregions.filter((x) => subs.has(x));
    if (keptSubs.length !== s.filter.subregions.length) s.filter.subregions = keptSubs;
  });

  const usableTypes = $derived(
    s.typeIds.filter((id) => compatibleModes(id).some((m) => s.answerModes.includes(m))),
  );
  const incompatible = $derived(
    s.typeIds.length > 0 && s.answerModes.length > 0 && usableTypes.length === 0,
  );
  const configured = $derived(
    s.typeIds.length > 0 && s.answerModes.length > 0 && !incompatible && pool.length >= 2,
  );
  // Countries that can really be asked about (eligibility rules, at least two options per question).
  const usable = $derived(configured ? countUsableSubjects($state.snapshot(s) as QuizSettings) : 0);
  const canStart = $derived(configured && usable >= 1);

  let saved = $state<Preset[]>(loadSavedPresets());
  let selectedPreset = $state(builtInPresets[0].id);
  let presetName = $state('');
  let noQuestions = $state(false);
  const selected = $derived(
    [...builtInPresets, ...saved].find((p) => p.id === selectedPreset) ?? builtInPresets[0],
  );

  function applySettings(next: QuizSettings) {
    Object.assign(s, structuredClone($state.snapshot(next)));
    countAll = s.count === 'all';
    countNum = typeof s.count === 'number' ? s.count : 10;
    noQuestions = false;
  }

  function onSave() {
    saved = savePreset(presetName, $state.snapshot(s) as QuizSettings);
    presetName = '';
  }

  function onStart() {
    noQuestions = !startQuizWith($state.snapshot(s) as QuizSettings);
  }
</script>

<section class="config">
  <h2>{t('config.title')}</h2>

  <fieldset>
    <legend>{t('config.presets')}</legend>
    <div class="row">
      <label>
        {t('config.presets')}
        <select bind:value={selectedPreset}>
          <optgroup label={t('config.presets')}>
            {#each builtInPresets as p (p.id)}
              <option value={p.id}>{t(p.nameKey!)}</option>
            {/each}
          </optgroup>
          {#if saved.length > 0}
            <optgroup label="★">
              {#each saved as p (p.id)}
                <option value={p.id}>{p.name}</option>
              {/each}
            </optgroup>
          {/if}
        </select>
      </label>
      <button type="button" onclick={() => applySettings(selected.settings)}>
        {t('config.presetLoad')}
      </button>
      {#if !selected.builtIn}
        <button
          type="button"
          onclick={() => {
            saved = deletePreset(selected.id);
            selectedPreset = builtInPresets[0].id;
          }}
        >
          {t('config.presetDelete')}
        </button>
      {/if}
    </div>
    <div class="row">
      <label>
        {t('config.presetName')}
        <input type="text" bind:value={presetName} maxlength="40" autocomplete="off" />
      </label>
      <button type="button" onclick={onSave}>{t('config.presetSave')}</button>
    </div>
  </fieldset>

  <fieldset>
    <legend>{t('config.types')}</legend>
    {#each TYPES as ty (ty.id)}
      <label class="check">
        <input type="checkbox" bind:group={s.typeIds} value={ty.id} />
        {t(ty.key)}
      </label>
    {/each}
  </fieldset>

  <fieldset>
    <legend>{t('config.modes')}</legend>
    {#each MODES as m (m.id)}
      <label class="check">
        <input type="checkbox" bind:group={s.answerModes} value={m.id} />
        {t(m.key)}
      </label>
    {/each}
    {#if incompatible}
      <p class="warn" role="alert">{t('config.incompatible')}</p>
    {/if}
  </fieldset>

  <fieldset>
    <legend>{t('config.count')}</legend>
    <label>
      {t('config.count')}
      <input type="number" min="1" max="500" bind:value={countNum} disabled={countAll} />
    </label>
    <label class="check">
      <input type="checkbox" bind:checked={countAll} />
      {t('config.countAll')}
    </label>
    {#if s.answerModes.includes('mcq')}
      <label>
        {t('config.optionCount')}
        <select bind:value={s.optionCount}>
          {#each [2, 3, 4, 5, 6] as n (n)}
            <option value={n}>{n}</option>
          {/each}
        </select>
      </label>
    {/if}
    {#if s.answerModes.includes('typed')}
      <label>
        {t('config.typo')}
        <select bind:value={s.typoTolerance}>
          {#each [0, 1, 2] as n (n)}
            <option value={n}>{t(`config.typo.${n}`)}</option>
          {/each}
        </select>
      </label>
    {/if}
  </fieldset>

  <fieldset>
    <legend>{t('config.filters')}</legend>
    <p class="group-title">{t('config.continents')}</p>
    {#each CONTINENTS as c (c)}
      <label class="check">
        <input type="checkbox" bind:group={s.filter.continents} value={c} />
        {t(`continent.${c}`)}
      </label>
    {/each}
    <details>
      <summary>{t('config.regions')}</summary>
      {#each options.regions as r (r.region)}
        <label class="check">
          <input type="checkbox" bind:group={s.filter.regions} value={r.region} />
          {r.region}
        </label>
      {/each}
    </details>
    <details>
      <summary>{t('config.subregions')}</summary>
      {#each subregionChoices as sub (sub)}
        <label class="check">
          <input type="checkbox" bind:group={s.filter.subregions} value={sub} />
          {sub}
        </label>
      {/each}
    </details>
    <div class="row">
      <label>
        {t('config.difficultyMin')}
        <select bind:value={s.filter.difficultyMin}>
          {#each [1, 2, 3, 4, 5] as n (n)}
            <option value={n}>{n}</option>
          {/each}
        </select>
      </label>
      <label>
        {t('config.difficultyMax')}
        <select bind:value={s.filter.difficultyMax}>
          {#each [1, 2, 3, 4, 5] as n (n)}
            <option value={n}>{n}</option>
          {/each}
        </select>
      </label>
    </div>
    <label class="check">
      <input type="checkbox" bind:checked={s.filter.includeDependencies} />
      {t('config.dependencies')}
    </label>
    <p class="pool" role="status">{t('config.poolSize', { n: pool.length })}</p>
  </fieldset>

  <fieldset>
    <legend>{t('config.timer')}</legend>
    {#each ['off', 'total', 'perQuestion'] as mode (mode)}
      <label class="check">
        <input type="radio" name="timer-mode" bind:group={s.timer.mode} value={mode} />
        {t(`config.timer.${mode}`)}
      </label>
    {/each}
    {#if s.timer.mode !== 'off'}
      <label>
        {t('config.timer.seconds')}
        <input type="number" min="5" max="600" bind:value={s.timer.seconds} />
      </label>
    {/if}
  </fieldset>

  <fieldset>
    <legend>{t('config.feedback')}</legend>
    {#each ['immediate', 'end'] as f (f)}
      <label class="check">
        <input
          type="radio"
          name="feedback"
          bind:group={s.feedback}
          value={f}
          disabled={s.suddenDeath}
        />
        {t(`config.feedback.${f}`)}
      </label>
    {/each}
    <label class="check">
      <input type="checkbox" bind:checked={s.suddenDeath} />
      {t('config.suddenDeath')}
    </label>
    {#if s.suddenDeath}
      <p class="hint">{t('config.suddenDeathNote')}</p>
    {/if}
  </fieldset>

  {#if noQuestions || (configured && usable === 0)}
    <p class="warn" role="alert">{t('config.noQuestions')}</p>
  {/if}
  <button type="button" class="primary" disabled={!canStart} onclick={onStart}>
    {t('config.start')}
  </button>
</section>
