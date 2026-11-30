export type Path = '/' | '/config' | '/quiz' | '/summary' | '/stats';

function parse(): Path {
  const h = typeof location === 'undefined' ? '' : location.hash.replace(/^#/, '');
  return h === '/config' || h === '/quiz' || h === '/summary' || h === '/stats' ? h : '/';
}

/** Hash-based router state: GitHub Pages cannot serve deep links, so routes live after the #. */
export const router = $state<{ path: Path }>({ path: parse() });

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    router.path = parse();
  });
}

/**
 * User-initiated navigation pushes a history entry; guard redirects pass `replace: true`
 * so the Back button never bounces the user off an invalid route.
 */
export function navigate(path: Path, opts: { replace?: boolean } = {}): void {
  if (opts.replace) history.replaceState(null, '', `#${path}`);
  else location.hash = path;
  router.path = path;
}
