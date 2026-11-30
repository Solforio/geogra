import { lazyScreen } from './lazy.svelte';

/** Screens loaded on demand, so the first paint only ships Home. */
export const screens = {
  config: lazyScreen(() => import('./Config.svelte')),
  stats: lazyScreen(() => import('./Stats.svelte')),
  quiz: lazyScreen(() => import('./Quiz.svelte')),
  summary: lazyScreen(() => import('./Summary.svelte')),
};
