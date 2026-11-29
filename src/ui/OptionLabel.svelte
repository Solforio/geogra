<script lang="ts">
  import { getCountry } from '../data';
  import { capitalName, countryName } from '../i18n';
  import { localeState } from '../i18n/locale.svelte';
  import type { Kind } from '../core/questions/types';
  import Flag from './Flag.svelte';

  /** `named`: give flag images a text alternative (only where it does not reveal an answer). */
  let { kind, id, named = false }: { kind: Kind; id: string; named?: boolean } = $props();

  const country = $derived(getCountry(id));
</script>

{#if kind === 'flag'}
  <Flag {id} alt={named ? countryName(country, localeState.current) : ''} />
{:else if kind === 'capital'}
  {capitalName(country, localeState.current)}
{:else}
  {countryName(country, localeState.current)}
{/if}
