<script lang="ts">
  import { isFinished } from './core/quiz/session';
  import { t } from './i18n/locale.svelte';
  import Home from './ui/Home.svelte';
  import LanguageSwitch from './ui/LanguageSwitch.svelte';
  import LazyRoute from './ui/LazyRoute.svelte';
  import Play from './ui/Play.svelte';
  import { navigate, router } from './ui/router.svelte';
  import { screens } from './ui/screens';
  import { app } from './ui/state.svelte';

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

<header class="topbar">
  <div class="topbar-inner">
    <a class="brand" href="#/">{t('app.title')}</a>
    <div class="topbar-nav">
      {#if router.path !== '/'}
        <a class="home-link" href="#/">{t('nav.home')}</a>
      {/if}
      <LanguageSwitch />
    </div>
  </div>
</header>

<main class:wide={router.path === '/'}>
  {#if router.path === '/config'}
    <LazyRoute screen={screens.config} />
  {:else if router.path === '/play'}
    <Play />
  {:else if router.path === '/stats'}
    <LazyRoute screen={screens.stats} />
  {:else if router.path === '/quiz' && app.session}
    <LazyRoute screen={screens.quiz} />
  {:else if router.path === '/summary' && app.session && isFinished(app.session)}
    <LazyRoute screen={screens.summary} />
  {:else}
    <Home />
  {/if}
</main>
