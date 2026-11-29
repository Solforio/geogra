export type Path = '/' | '/quiz' | '/summary';

function parse(): Path {
  const h = typeof location === 'undefined' ? '' : location.hash.replace(/^#/, '');
  return h === '/quiz' || h === '/summary' ? h : '/';
}

/** Hash-based router state: GitHub Pages cannot serve deep links, so routes live after the #. */
export const router = $state<{ path: Path }>({ path: parse() });

if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    router.path = parse();
  });
}

export function navigate(path: Path): void {
  location.hash = path;
  router.path = path;
}
