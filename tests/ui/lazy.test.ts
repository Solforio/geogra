// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { setLocale } from '../../src/i18n/locale.svelte';
import { lazyScreen } from '../../src/ui/lazy.svelte';
import LazyRoute from '../../src/ui/LazyRoute.svelte';
import Marker from './Marker.svelte';

const Fake = (() => {}) as never;
afterEach(() => cleanup());

describe('lazyScreen', () => {
  test('component is null until load() resolves', async () => {
    const s = lazyScreen(() => Promise.resolve({ default: Fake }));
    expect(s.component).toBeNull();
    await s.load();
    expect(s.component).toBe(Fake);
    expect(s.failed).toBe(false);
  });

  test('loader runs once, even when load() is called twice', async () => {
    const loader = vi.fn(() => Promise.resolve({ default: Fake }));
    const s = lazyScreen(loader);
    await Promise.all([s.load(), s.load()]);
    await s.load();
    expect(loader).toHaveBeenCalledTimes(1);
  });

  test('a rejected load sets failed; a later load can recover', async () => {
    let ok = false;
    const s = lazyScreen(() =>
      ok ? Promise.resolve({ default: Fake }) : Promise.reject(new Error('x')),
    );
    await s.load();
    expect(s.failed).toBe(true);
    expect(s.component).toBeNull();
    ok = true;
    await s.load();
    expect(s.failed).toBe(false);
    expect(s.component).toBe(Fake);
  });
});

describe('LazyRoute', () => {
  test('loading status, then alert with Retry on failure, then the screen', async () => {
    setLocale('en');
    let ok = false;
    const s = lazyScreen(() =>
      ok ? Promise.resolve({ default: Marker }) : Promise.reject(new Error('x')),
    );
    render(LazyRoute, { screen: s });
    expect(screen.getByRole('status')).toBeTruthy();
    expect(await screen.findByRole('alert')).toBeTruthy();
    ok = true;
    await fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('loaded-marker')).toBeTruthy();
    await tick();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
