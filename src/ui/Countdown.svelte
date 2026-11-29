<script lang="ts">
  import { t } from '../i18n/locale.svelte';

  let { ms }: { ms: number } = $props();

  const label = $derived.by(() => {
    const total = Math.ceil(ms / 1000);
    return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  });
</script>

<!-- role="timer" is not a live region: the ticking value is not announced every second. -->
<span class="countdown" role="timer" aria-label={t('quiz.timer')}>{label}</span>
