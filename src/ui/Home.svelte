<script lang="ts">
  import { localeState, setLocale, t } from '../i18n/locale.svelte';
  import { startQuiz } from './state.svelte';
</script>

<section class="home">
  <h1>{t('app.title')}</h1>
  <p class="subtitle">{t('home.subtitle')}</p>

  <div class="actions">
    <button type="button" class="primary" onclick={() => startQuiz('capitals')}>
      {t('home.capitals')}
    </button>
    <button type="button" class="primary" onclick={() => startQuiz('flags')}>
      {t('home.flags')}
    </button>
    <button type="button" class="primary" onclick={() => startQuiz('mixed')}>
      {t('home.mixed')}
    </button>
  </div>

  <div class="lang" role="group" aria-label={t('home.language')}>
    <button
      type="button"
      aria-pressed={localeState.current === 'it'}
      onclick={() => setLocale('it')}
    >
      {t('lang.it')}
    </button>
    <button
      type="button"
      aria-pressed={localeState.current === 'en'}
      onclick={() => setLocale('en')}
    >
      {t('lang.en')}
    </button>
  </div>
</section>
