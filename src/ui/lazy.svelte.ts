import type { Component } from 'svelte';

export interface LazyScreen {
  readonly component: Component | null;
  readonly failed: boolean;
  /** Starts loading (once); after a failure, calling it again retries. */
  load(): Promise<void>;
}

/** Loads a screen's code on demand. A failed load can be retried (brief offline); a stale deploy needs a full reload, which LazyRoute offers. */
export function lazyScreen(loader: () => Promise<{ default: Component }>): LazyScreen {
  let component = $state.raw<Component | null>(null);
  let failed = $state(false);
  let pending: Promise<void> | null = null;

  return {
    get component() {
      return component;
    },
    get failed() {
      return failed;
    },
    load() {
      if (component) return Promise.resolve();
      if (pending) return pending;
      failed = false;
      pending = loader().then(
        (m) => {
          component = m.default;
          pending = null;
        },
        () => {
          failed = true;
          pending = null;
        },
      );
      return pending;
    },
  };
}
