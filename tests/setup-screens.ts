import { beforeAll } from 'vitest';

// UI tests render <App/> and read screens synchronously, so the lazy chunks are loaded up front.
// Lazy loading itself (loading, failure, retry) is covered in tests/ui/lazy.test.ts.
beforeAll(async () => {
  if (typeof document === 'undefined') return;
  const { screens } = await import('../src/ui/screens');
  await Promise.all(Object.values(screens).map((s) => s.load()));
});
