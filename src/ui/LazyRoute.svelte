<script lang="ts">
  import { tick } from 'svelte';
  import { t } from '../i18n/locale.svelte';
  import type { LazyScreen } from './lazy.svelte';

  let { screen, reload = () => location.reload() }: { screen: LazyScreen; reload?: () => void } =
    $props();

  let host = $state<HTMLElement>();

  $effect(() => {
    void screen.load();
  });
  const Screen = $derived(screen.component);

  // A screen that just arrived owns the focus: the control that led here is gone. Screens that
  // focus their own heading are left alone, as is focus already inside the screen.
  $effect(() => {
    if (!Screen) return;
    void tick().then(() => {
      const active = document.activeElement;
      if (active && active !== document.body && host?.contains(active)) return;
      if (active && active !== document.body) return;
      const h = host?.querySelector<HTMLElement>('h1, h2');
      if (h) {
        h.tabIndex = -1;
        h.focus();
      }
    });
  });
</script>

{#if Screen}
  <div bind:this={host} class="lazy-host">
    <Screen />
  </div>
{:else if screen.failed}
  <div role="alert" class="lazy-error">
    <p>{t('lazy.failed')}</p>
    <div class="actions">
      <button type="button" onclick={() => void screen.load()}>{t('lazy.retry')}</button>
      <button type="button" onclick={reload}>{t('lazy.reload')}</button>
    </div>
  </div>
{:else}
  <p role="status" class="subtitle">{t('lazy.loading')}</p>
{/if}
