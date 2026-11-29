<script lang="ts">
  import { getCountry } from '../data';
  import { capitalName, countryName } from '../i18n';
  import { localeState, t } from '../i18n/locale.svelte';
  import type { Kind } from '../core/questions/types';
  import Flag from './Flag.svelte';

  /** `named`: give flag images a text alternative (only where it does not reveal an answer). */
  let { kind, id, named = false }: { kind: Kind; id: string; named?: boolean } = $props();
</script>

{#if kind === 'continent'}
  {t(`continent.${id}`)}
{:else if kind === 'flag'}
  <Flag {id} alt={named ? countryName(getCountry(id), localeState.current) : ''} />
{:else if kind === 'capital'}
  {capitalName(getCountry(id), localeState.current)}
{:else}
  {countryName(getCountry(id), localeState.current)}
{/if}
