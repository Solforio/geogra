<script lang="ts">
  import { onMount } from 'svelte';
  import { getCountry } from '../data';
  import { countryName } from '../i18n';
  import { localeState, t } from '../i18n/locale.svelte';
  import Flag from './Flag.svelte';
  import MapView from './MapView.svelte';
  import { ensureMap, mapState } from './state.svelte';

  let { id, onclose }: { id: string; onclose: () => void } = $props();

  const country = $derived(getCountry(id));
  const locale = $derived(localeState.current);
  const other = $derived(locale === 'it' ? 'en' : 'it');
  const sovereign = $derived(country.sovereignId ? getCountry(country.sovereignId) : null);
  const numbers = $derived(new Intl.NumberFormat(locale));

  let dialogEl: HTMLDialogElement | undefined = $state();
  let closeEl: HTMLButtonElement | undefined = $state();

  onMount(() => {
    dialogEl?.showModal();
    closeEl?.focus();
    void ensureMap(); // the map is optional: it never blocks the card
  });

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      onclose();
    }
  }
</script>

<dialog
  bind:this={dialogEl}
  class="card"
  aria-labelledby="card-title"
  {onkeydown}
  oncancel={(e) => {
    e.preventDefault();
    onclose();
  }}
>
  <h3 id="card-title">{countryName(country, locale)}</h3>
  <p class="other-name" lang={other}>{country.names[other]}</p>
  <Flag {id} alt={countryName(country, locale)} />
  {#if mapState.status === 'ready' && mapState.world}
    <MapView
      world={mapState.world}
      pool={[country]}
      highlights={{ [id]: 'subject' }}
      focusId={id}
      interactive={false}
    />
  {/if}
  <dl>
    <dt>{t('card.capitals')}</dt>
    <dd>{country.capitals.map((c) => c.names[locale]).join(', ')}</dd>
    <dt>{t('card.continent')}</dt>
    <dd>{t(`continent.${country.continent}`)}</dd>
    <dt>{t('card.region')}</dt>
    <dd>{[country.region, country.subregion].filter(Boolean).join(' · ')}</dd>
    <dt>{t('card.population')}</dt>
    <dd>{numbers.format(country.population)}</dd>
    <dt>{t('card.area')}</dt>
    <dd>{t('card.areaValue', { n: numbers.format(country.area) })}</dd>
    <dt>{t('card.status')}</dt>
    <dd>
      {t(`status.${country.status}`)}
      {#if sovereign}
        — {t('card.dependencyOf', { country: countryName(sovereign, locale) })}
      {/if}
    </dd>
  </dl>
  <button type="button" class="primary" bind:this={closeEl} onclick={onclose}>
    {t('card.close')}
  </button>
</dialog>
