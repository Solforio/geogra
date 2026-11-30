import { getCatalogEntry } from '../core/catalog';

export type Path = '/' | '/config' | '/quiz' | '/summary' | '/stats' | '/play';

interface Route {
  path: Path;
  /** The quiz id on `/play/<id>`; empty everywhere else. */
  arg: string;
}

function parse(): Route {
  const h = typeof location === 'undefined' ? '' : location.hash.replace(/^#/, '');
  if (h === '/config' || h === '/quiz' || h === '/summary' || h === '/stats') {
    return { path: h, arg: '' };
  }
  const play = /^\/play\/([a-z-]+)$/.exec(h);
  if (play && getCatalogEntry(play[1])) return { path: '/play', arg: play[1] };
  return { path: '/', arg: '' };
}

/** Hash-based router state: GitHub Pages cannot serve deep links, so routes live after the #. */
export const router = $state<Route>(parse());

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    Object.assign(router, parse());
  });
}

/**
 * User-initiated navigation pushes a history entry; guard redirects pass `replace: true`
 * so the Back button never bounces the user off an invalid route.
 */
export function navigate(path: Path, opts: { replace?: boolean; arg?: string } = {}): void {
  const arg = path === '/play' ? (opts.arg ?? '') : '';
  const hash = arg ? `${path}/${arg}` : path;
  if (opts.replace) history.replaceState(null, '', `#${hash}`);
  else location.hash = hash;
  router.path = path;
  router.arg = arg;
}
