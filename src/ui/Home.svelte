<script lang="ts">
  import { catalog } from '../core/catalog';
  import { t } from '../i18n/locale.svelte';
</script>

<section class="home">
  <div class="hero">
    <h1>{t('app.title')}</h1>
    <p class="subtitle">{t('home.subtitle')}</p>
  </div>

  <ul class="cards" aria-label={t('home.quizzes')}>
    {#each catalog as entry (entry.id)}
      <li>
        <a
          class="card"
          href={`#/play/${entry.id}`}
          aria-labelledby={`card-${entry.id}-title`}
          aria-describedby={`card-${entry.id}-desc`}
        >
          <span class="bar" aria-hidden="true"></span>
          <span class="card-title" id={`card-${entry.id}-title`}>
            {t(`catalog.${entry.id}.title`)}
          </span>
          <span class="card-desc" id={`card-${entry.id}-desc`}>
            {t(`catalog.${entry.id}.desc`)}
          </span>
        </a>
      </li>
    {/each}
  </ul>

  <h2>{t('home.yourWay')}</h2>
  <ul class="cards cards-small">
    <li><a class="card" href="#/config"><span class="card-title">{t('home.custom')}</span></a></li>
    <li><a class="card" href="#/stats"><span class="card-title">{t('home.stats')}</span></a></li>
  </ul>
</section>
