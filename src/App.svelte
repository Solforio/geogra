<script lang="ts">
  import { isFinished } from './core/quiz/session';
  import { t } from './i18n/locale.svelte';
  import Config from './ui/Config.svelte';
  import Home from './ui/Home.svelte';
  import LanguageSwitch from './ui/LanguageSwitch.svelte';
  import Quiz from './ui/Quiz.svelte';
  import Stats from './ui/Stats.svelte';
  import { navigate, router } from './ui/router.svelte';
  import { app } from './ui/state.svelte';
  import Summary from './ui/Summary.svelte';

  $effect(() => {
    document.title = t('app.documentTitle');
  });

  // Deep links / reloads without an active session go back to the right screen.
  // Redirects replace the history entry so the Back button is never trapped.
  $effect(() => {
    const s = app.session;
    if (router.path === '/quiz' && !s) navigate('/', { replace: true });
    else if (router.path === '/summary' && (!s || !isFinished(s)))
      navigate(s ? '/quiz' : '/', { replace: true });
  });
</script>

<main>
  <header class="topbar">
    {#if router.path !== '/'}
      <a class="home-link" href="#/">{t('nav.home')}</a>
    {/if}
    <LanguageSwitch />
  </header>

  {#if router.path === '/config'}
    <Config />
  {:else if router.path === '/stats'}
    <Stats />
  {:else if router.path === '/quiz' && app.session}
    <Quiz />
  {:else if router.path === '/summary' && app.session && isFinished(app.session)}
    <Summary />
  {:else}
    <Home />
  {/if}
</main>
