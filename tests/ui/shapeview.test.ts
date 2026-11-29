// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/svelte';
import { afterEach, describe, expect, test } from 'vitest';
import ShapeView from '../../src/ui/ShapeView.svelte';
import { realWorld, syntheticWorld } from '../fixtures/synthetic-map';

afterEach(() => cleanup());

const label = 'Sagoma da riconoscere';

describe('ShapeView', () => {
  test('renders one filled path with a finite, non-empty outline (synthetic map)', () => {
    const { container } = render(ShapeView, {
      props: { world: syntheticWorld(), id: 'FRA', label },
    });
    const paths = container.querySelectorAll('svg path');
    expect(paths).toHaveLength(1);
    const d = paths[0].getAttribute('d')!;
    expect(d.length).toBeGreaterThan(10);
    expect(d).not.toMatch(/NaN|Infinity/);
  });
  test('the svg is an image with the given label and shows no text at all', () => {
    const { container } = render(ShapeView, {
      props: { world: syntheticWorld(), id: 'ITA', label },
    });
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe(label);
    expect(svg.textContent!.trim()).toBe('');
  });
  test('the size prop sets the viewBox', () => {
    const { container } = render(ShapeView, {
      props: { world: syntheticWorld(), id: 'ITA', label, size: 160 },
    });
    expect(container.querySelector('svg')!.getAttribute('viewBox')).toBe('0 0 160 160');
  });
  test.each(['RUS', 'FJI', 'USA', 'PRT', 'FRA'])('%s has a real silhouette', (id) => {
    const { container } = render(ShapeView, { props: { world: realWorld(), id, label } });
    const d = container.querySelector('svg path')!.getAttribute('d')!;
    expect(d.length).toBeGreaterThan(50);
    expect(d).not.toMatch(/NaN|Infinity/);
  });
  test('an id without geometry renders an empty outline and does not throw', () => {
    const { container } = render(ShapeView, { props: { world: realWorld(), id: 'GIB', label } });
    expect(container.querySelector('svg')).toBeTruthy();
    expect(container.querySelector('svg path')?.getAttribute('d') ?? '').toBe('');
  });
});
