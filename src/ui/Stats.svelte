<script lang="ts">
  import { onMount, tick } from 'svelte';
  import {
    accuracy,
    avgMs,
    byContinent,
    byType,
    mostMissed,
    overall,
    trend,
    type Tally,
  } from '../core/stats/aggregate';
  import type { SessionRecord } from '../core/stats/record';
  import { getCountry } from '../data';
  import { countryName } from '../i18n';
  import { localeState, t } from '../i18n/locale.svelte';
  import { exportHistory, MAX_IMPORT_BYTES, parseImport } from '../core/stats/codec';
  import { clearHistory, listSessions, saveMany } from '../storage/history';
  import CountryCard from './CountryCard.svelte';
  import { historyState } from './state.svelte';

  const TYPE_KEYS: Record<string, string> = {
    'capital-of': 'config.type.capitalOf',
    'country-of-capital': 'config.type.countryOfCapital',
    'flag-to-country': 'config.type.flagToCountry',
    'country-to-flag': 'config.type.countryToFlag',
    'continent-of': 'config.type.continentOf',
    'neighbor-of': 'config.type.neighborOf',
    'shape-to-country': 'config.type.shapeToCountry',
    'locate-on-map': 'config.type.locate',
  };
  const CONTINENTS = ['africa', 'asia', 'europe', 'north-america', 'south-america', 'oceania'];
  const RECENT = 20;

  let sessions = $state<SessionRecord[]>([]);
  let storageOk = $state(true);
  let loaded = $state(false);
  let headingEl: HTMLElement | undefined = $state();
  let message = $state('');
  let confirmingClear = $state(false);
  let clearEl: HTMLButtonElement | undefined = $state();
  let cancelEl: HTMLButtonElement | undefined = $state();
  let cardId = $state<string | null>(null);
  let opener: HTMLElement | null = null;

  const locale = $derived(localeState.current);
  const percentOf = (tally: { attempts: number; correct: number }) =>
    Math.round(accuracy(tally as Tally) * 100);
  const timeText = (tally: Tally) => {
    const ms = avgMs(tally);
    if (ms === null) return t('stats.noTime');
    const s = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(ms / 1000);
    return t('stats.seconds', { s });
  };
  const continentOf = (id: string) => {
    try {
      return getCountry(id).continent;
    } catch {
      return undefined; // country removed from the dataset since the session was saved
    }
  };

  const total = $derived(overall(sessions));
  const types = $derived(byType(sessions));
  const continents = $derived(byContinent(sessions, continentOf));
  const points = $derived(trend(sessions, RECENT));
  const missed = $derived(
    mostMissed(sessions).filter((m) => continentOf(m.subjectId) !== undefined),
  );
  const recent = $derived([...sessions].reverse().slice(0, RECENT));
  const dates = $derived(new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }));

  const W = 300;
  const H = 80;
  const PAD = 6;
  const line = $derived.by(() => {
    const n = points.length;
    const x = (i: number) =>
      n === 1 ? (i === 0 ? PAD : W - PAD) : PAD + (i * (W - 2 * PAD)) / (n - 1);
    const y = (acc: number) => PAD + (1 - acc) * (H - 2 * PAD);
    return (n === 1 ? [points[0], points[0]] : points)
      .map((p, i) => `${x(i).toFixed(1)},${y(p.accuracy).toFixed(1)}`)
      .join(' ');
  });
  const trendAlt = $derived(
    points.length
      ? t('stats.trendAlt', {
          n: points.length,
          first: Math.round(points[0].accuracy * 100),
          last: Math.round(points[points.length - 1].accuracy * 100),
        })
      : '',
  );

  const sessionScore = (r: SessionRecord) => ({
    correct: r.answers.filter((a) => a.correct).length,
    total: r.answers.length,
  });
  const sessionTypes = (r: SessionRecord) =>
    [...new Set(r.answers.map((a) => a.typeId))].map((id) => t(TYPE_KEYS[id])).join(', ');

  async function load() {
    const result = await listSessions();
    storageOk = result.ok;
    sessions = result.sessions;
    loaded = true;
  }
  // Reload on mount and whenever a quiz is recorded or the history is changed.
  $effect(() => {
    void historyState.revision;
    void load();
  });
  onMount(() => headingEl?.focus());

  function exportFile() {
    const text = exportHistory(sessions, Date.now());
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `geogra-history-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  async function importFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = ''; // the same file can be chosen again
    if (!file) return;
    if (file.size > MAX_IMPORT_BYTES) {
      message = t('stats.importError.too-large');
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      message = t('stats.importError.read');
      return;
    }
    const parsed = parseImport(text);
    if (!parsed.ok) {
      message = t(`stats.importError.${parsed.reason}`);
      return;
    }
    const saved = await saveMany(parsed.sessions);
    if (!saved.ok) {
      message = t('stats.importError.storage');
      return;
    }
    message = t('stats.importDone', {
      added: saved.added,
      skipped: parsed.skipped + (parsed.sessions.length - saved.added),
    });
    historyState.revision++;
  }

  // The focused button disappears at every step, so focus is moved on purpose (keyboard and screen-reader users).
  async function askClear() {
    confirmingClear = true;
    await tick();
    cancelEl?.focus();
  }
  async function cancelClear() {
    confirmingClear = false;
    await tick();
    clearEl?.focus();
  }
  async function clearAll() {
    confirmingClear = false;
    if (await clearHistory()) {
      message = t('stats.cleared');
      historyState.revision++;
    } else message = t('stats.importError.storage');
    await tick();
    headingEl?.focus();
  }

  function openCard(id: string, e: MouseEvent) {
    opener = e.currentTarget as HTMLElement;
    cardId = id;
  }
  function closeCard() {
    cardId = null;
    opener?.focus();
  }
</script>

<section class="stats">
  <h2 tabindex="-1" bind:this={headingEl}>{t('stats.title')}</h2>
  <p class="note">{t('stats.private')}</p>

  {#if !loaded}
    <!-- nothing yet: the read is local and fast -->
  {:else if !storageOk}
    <p class="notice" role="status">{t('stats.unavailable')}</p>
  {:else if sessions.length === 0}
    <p>{t('stats.empty')}</p>
  {:else}
    <p class="totals">
      {t('stats.sessions', { n: total.sessions })} ·
      {t('stats.overall', {
        correct: total.correct,
        attempts: total.attempts,
        percent: percentOf(total),
      })}
    </p>

    <table aria-label={t('stats.byType')}>
      <thead>
        <tr>
          <th scope="col">{t('stats.colType')}</th>
          <th scope="col">{t('stats.colAccuracy')}</th>
          <th scope="col">{t('stats.colAttempts')}</th>
          <th scope="col">{t('stats.colTime')}</th>
        </tr>
      </thead>
      <tbody>
        {#each Object.keys(TYPE_KEYS).filter((id) => types[id]) as id (id)}
          <tr>
            <th scope="row">{t(TYPE_KEYS[id])}</th>
            <td>{percentOf(types[id])}%</td>
            <td>{types[id].attempts}</td>
            <td>{timeText(types[id])}</td>
          </tr>
        {/each}
      </tbody>
    </table>

    <table aria-label={t('stats.byContinent')}>
      <thead>
        <tr>
          <th scope="col">{t('stats.colContinent')}</th>
          <th scope="col">{t('stats.colAccuracy')}</th>
          <th scope="col">{t('stats.colAttempts')}</th>
          <th scope="col">{t('stats.colTime')}</th>
        </tr>
      </thead>
      <tbody>
        {#each CONTINENTS.filter((id) => continents[id]) as id (id)}
          <tr>
            <th scope="row">{t(`continent.${id}`)}</th>
            <td>{percentOf(continents[id])}%</td>
            <td>{continents[id].attempts}</td>
            <td>{timeText(continents[id])}</td>
          </tr>
        {/each}
      </tbody>
    </table>

    <h3>{t('stats.trend')}</h3>
    <svg class="trend" viewBox="0 0 {W} {H}" role="img" aria-label={trendAlt}>
      <polyline points={line} fill="none" stroke="currentColor" stroke-width="2" />
    </svg>

    {#if missed.length > 0}
      <h3 id="missed-title">{t('stats.mostMissed')}</h3>
      <ul class="missed" aria-labelledby="missed-title">
        {#each missed as m (m.subjectId)}
          <li>
            <button type="button" onclick={(e) => openCard(m.subjectId, e)}>
              {countryName(getCountry(m.subjectId), locale)}
            </button>
            <span>{t('stats.missedCount', { wrong: m.wrong, attempts: m.attempts })}</span>
          </li>
        {/each}
      </ul>
    {/if}

    <h3 id="recent-title">{t('stats.recent')}</h3>
    <ul class="recent" aria-labelledby="recent-title">
      {#each recent as r (r.id)}
        <li>
          <time datetime={new Date(r.finishedAt).toISOString()}>
            {dates.format(new Date(r.finishedAt))}
          </time>
          — {t('summary.score', sessionScore(r))}
          {#if r.suddenDeath}<strong>· {t('stats.suddenDeath')}</strong>{/if}
          <br /><small>{sessionTypes(r)}</small>
        </li>
      {/each}
    </ul>
  {/if}

  {#if loaded && storageOk}
    <h3>{t('stats.data')}</h3>
    <div class="data-actions">
      <button type="button" onclick={exportFile} disabled={sessions.length === 0}>
        {t('stats.export')}
      </button>
      <label class="button">
        {t('stats.import')}
        <input type="file" accept="application/json,.json" onchange={importFile} />
      </label>
      {#if confirmingClear}
        <p role="alert">{t('stats.clearWarning')}</p>
        <button type="button" class="danger" onclick={clearAll}>{t('stats.clearConfirm')}</button>
        <button type="button" bind:this={cancelEl} onclick={cancelClear}>
          {t('stats.clearCancel')}
        </button>
      {:else}
        <button
          type="button"
          bind:this={clearEl}
          onclick={askClear}
          disabled={sessions.length === 0}
        >
          {t('stats.clear')}
        </button>
      {/if}
    </div>
  {/if}
  <p class="notice" role="status" aria-live="polite">{message}</p>

  {#if cardId}
    <CountryCard id={cardId} onclose={closeCard} />
  {/if}
</section>
