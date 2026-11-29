<script lang="ts">
  import { isFinished } from './core/quiz/session';
  import { t } from './i18n/locale.svelte';
  import Home from './ui/Home.svelte';
  import Quiz from './ui/Quiz.svelte';
  import { navigate, router } from './ui/router.svelte';
  import { app } from './ui/state.svelte';
  import Summary from './ui/Summary.svelte';

  // Deep links / reloads without an active session go back to the right screen.
  $effect(() => {
    const s = app.session;
    if (router.path === '/quiz' && !s) navigate('/');
    else if (router.path === '/summary' && (!s || !isFinished(s))) navigate(s ? '/quiz' : '/');
  });
</script>

<main>
  {#if router.path !== '/'}
    <a class="home-link" href="#/">{t('nav.home')}</a>
  {/if}

  {#if router.path === '/quiz' && app.session}
    <Quiz />
  {:else if router.path === '/summary' && app.session && isFinished(app.session)}
    <Summary />
  {:else}
    <Home />
  {/if}
</main>
