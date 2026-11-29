<script lang="ts">
  import { localeState, setLocale, t } from '../i18n/locale.svelte';
</script>

<div class="lang" role="group" aria-label={t('home.language')}>
  <button type="button" aria-pressed={localeState.current === 'it'} onclick={() => setLocale('it')}>
    {t('lang.it')}
  </button>
  <button type="button" aria-pressed={localeState.current === 'en'} onclick={() => setLocale('en')}>
    {t('lang.en')}
  </button>
</div>
