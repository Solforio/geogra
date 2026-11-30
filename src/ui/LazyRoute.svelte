<script lang="ts">
  import { t } from '../i18n/locale.svelte';
  import type { LazyScreen } from './lazy.svelte';

  let { screen }: { screen: LazyScreen } = $props();

  $effect(() => {
    void screen.load();
  });
  const Screen = $derived(screen.component);
</script>

{#if Screen}
  <Screen />
{:else if screen.failed}
  <div role="alert" class="lazy-error">
    <p>{t('lazy.failed')}</p>
    <button type="button" onclick={() => void screen.load()}>{t('lazy.retry')}</button>
  </div>
{:else}
  <p role="status" class="subtitle">{t('lazy.loading')}</p>
{/if}
