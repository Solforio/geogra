<script lang="ts">
  import { t } from '../i18n/locale.svelte';
  import { navigate } from './router.svelte';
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
    <button type="button" onclick={() => navigate('/config')}>{t('home.custom')}</button>
    <button type="button" onclick={() => navigate('/stats')}>{t('home.stats')}</button>
  </div>
</section>
