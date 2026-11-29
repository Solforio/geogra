// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { getAllCountries, getCountries } from '../../src/data';
import MapView from '../../src/ui/MapView.svelte';
import { geoNaturalEarth1 } from 'd3-geo';
import { realWorld, syntheticWorld } from '../fixtures/synthetic-map';

afterEach(() => cleanup());

const world = syntheticWorld();
const sovereign = getCountries();
const everything = getAllCountries();

const mount = (props: Record<string, unknown> = {}) => {
  const onpick = vi.fn();
  const view = render(MapView, { props: { world, pool: sovereign, onpick, ...props } });
  return { ...view, onpick };
};
const group = (container: HTMLElement) => container.querySelector('svg g.view')!;
const transform = (container: HTMLElement) => group(container).getAttribute('transform')!;
const scaleOf = (container: HTMLElement) =>
  Number(/scale\(([\d.]+)\)/.exec(transform(container))![1]);
const countryPath = (c: HTMLElement, id: string) =>
  c.querySelector<SVGPathElement>(`path[data-country-id="${id}"]`)!;
const ring = (c: HTMLElement, id: string) =>
  c.querySelector<SVGCircleElement>(`circle[data-hit-id="${id}"]`)!;
const ringCenter = (c: HTMLElement, id: string): { clientX: number; clientY: number } => {
  const r = ring(c, id);
  return { clientX: Number(r.getAttribute('cx')), clientY: Number(r.getAttribute('cy')) };
};
const wrapper = () => screen.getByRole('application', { name: 'Mappa del mondo' });

describe('rendering', () => {
  test('one path per country plus the neutral area, which is not a country', () => {
    const { container } = mount();
    expect(container.querySelectorAll('path[data-country-id]')).toHaveLength(world.countries.size);
    expect(container.querySelectorAll('path.neutral')).toHaveLength(1);
    expect(container.querySelector('path.neutral')!.hasAttribute('data-country-id')).toBe(false);
  });
  test('the container is a labeled application with instructions', () => {
    mount();
    const el = wrapper();
    const described = document.getElementById(el.getAttribute('aria-describedby')!)!;
    expect(described.textContent).toContain('frecce');
  });
});

describe('clicks', () => {
  test('a click on a country path picks it', async () => {
    const { container, onpick } = mount();
    await fireEvent.click(countryPath(container, 'ITA'), { clientX: 0, clientY: 0 });
    expect(onpick).toHaveBeenCalledWith('ITA');
  });
  test('a click on the neutral area or on the background does nothing', async () => {
    const { container, onpick } = mount();
    await fireEvent.click(container.querySelector('path.neutral')!, { clientX: 0, clientY: 0 });
    await fireEvent.click(container.querySelector('svg')!, { clientX: 0, clientY: 0 });
    expect(onpick).not.toHaveBeenCalled();
  });
  test('with a sovereign-only pool a click on French Guiana answers France', async () => {
    const { container, onpick } = mount();
    await fireEvent.click(countryPath(container, 'GUF'), { clientX: 0, clientY: 0 });
    expect(onpick).toHaveBeenCalledWith('FRA');
  });
  test('with dependencies in the pool a click on French Guiana answers French Guiana', async () => {
    const { container, onpick } = mount({ pool: everything });
    await fireEvent.click(countryPath(container, 'GUF'), { clientX: 0, clientY: 0 });
    expect(onpick).toHaveBeenCalledWith('GUF');
  });
});

describe('rings for micro-states', () => {
  test('a tiny entity gets a visible ring, a big one does not', () => {
    const { container } = mount();
    expect(ring(container, 'VAT')).toBeTruthy();
    expect(ring(container, 'ITA')).toBeNull();
  });
  test('a click inside the ring picks the micro-state', async () => {
    const { container, onpick } = mount();
    await fireEvent.click(ring(container, 'VAT'), ringCenter(container, 'VAT'));
    expect(onpick).toHaveBeenCalledWith('VAT');
  });
  test('a click inside Italy but outside every ring picks Italy', async () => {
    const { container, onpick } = mount();
    const rings = [...container.querySelectorAll('circle[data-hit-id]')].map((c) => ({
      x: Number(c.getAttribute('cx')),
      y: Number(c.getAttribute('cy')),
      r: Number(c.getAttribute('r')),
    }));
    const vat = ringCenter(container, 'VAT');
    let free: { clientX: number; clientY: number } | null = null;
    for (let dx = -24; dx <= 24 && !free; dx += 2) {
      for (let dy = -24; dy <= 24 && !free; dy += 2) {
        const x = vat.clientX + dx;
        const y = vat.clientY + dy;
        if (rings.every((r) => Math.hypot(x - r.x, y - r.y) > r.r + 1))
          free = { clientX: x, clientY: y };
      }
    }
    expect(free).not.toBeNull();
    await fireEvent.click(countryPath(container, 'ITA'), free!);
    expect(onpick).toHaveBeenCalledWith('ITA');
  });
  test('with two overlapping rings the nearest centroid wins', async () => {
    const { container, onpick } = mount();
    const vat = ringCenter(container, 'VAT');
    const smr = ringCenter(container, 'SMR');
    const nearSmr = {
      clientX: smr.clientX + (vat.clientX - smr.clientX) * 0.2,
      clientY: smr.clientY + (vat.clientY - smr.clientY) * 0.2,
    };
    await fireEvent.click(ring(container, 'VAT'), nearSmr);
    expect(onpick).toHaveBeenCalledWith('SMR');
  });
  test('after zooming in the ring grows on screen but stays within 8..16 px', async () => {
    const { container } = mount();
    const screenRadius = () =>
      Number(ring(container, 'VAT').getAttribute('r')) * scaleOf(container);
    expect(screenRadius()).toBeCloseTo(8);
    await fireEvent.click(screen.getByRole('button', { name: 'Ingrandisci' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Ingrandisci' }));
    expect(screenRadius()).toBeGreaterThan(8);
    expect(screenRadius()).toBeLessThanOrEqual(16.001);
  });
});

describe('zoom and pan', () => {
  test('zoom in, zoom out and reset change and restore the transform', async () => {
    const { container } = mount();
    expect(scaleOf(container)).toBe(1);
    await fireEvent.click(screen.getByRole('button', { name: 'Ingrandisci' }));
    expect(scaleOf(container)).toBeGreaterThan(1);
    await fireEvent.click(screen.getByRole('button', { name: 'Riduci' }));
    expect(scaleOf(container)).toBe(1);
    await fireEvent.click(screen.getByRole('button', { name: 'Ingrandisci' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Ripristina vista' }));
    expect(transform(container)).toBe(transform(mount().container));
  });
  test('the wheel zooms', async () => {
    const { container } = mount();
    await fireEvent.wheel(container.querySelector('svg')!, {
      deltaY: -200,
      clientX: 300,
      clientY: 150,
    });
    expect(scaleOf(container)).toBeGreaterThan(1);
  });
  test('keyboard: + and - zoom, Shift+arrows pan when zoomed', async () => {
    const { container } = mount();
    wrapper().focus();
    await fireEvent.keyDown(wrapper(), { key: '+' });
    expect(scaleOf(container)).toBeGreaterThan(1);
    const before = transform(container);
    await fireEvent.keyDown(wrapper(), { key: 'ArrowRight', shiftKey: true });
    expect(transform(container)).not.toBe(before);
    await fireEvent.keyDown(wrapper(), { key: '-' });
    expect(scaleOf(container)).toBe(1);
  });
  test('a drag pans the map and is never read as a click', async () => {
    const { container, onpick } = mount();
    await fireEvent.click(screen.getByRole('button', { name: 'Ingrandisci' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Ingrandisci' }));
    const path = countryPath(container, 'ITA');
    const before = transform(container);
    await fireEvent.pointerDown(path, { pointerId: 1, clientX: 300, clientY: 150, button: 0 });
    await fireEvent.pointerMove(path, { pointerId: 1, clientX: 312, clientY: 150 });
    await fireEvent.pointerUp(path, { pointerId: 1, clientX: 312, clientY: 150 });
    await fireEvent.click(path, { clientX: 312, clientY: 150 });
    expect(transform(container)).not.toBe(before);
    expect(onpick).not.toHaveBeenCalled();
  });
  test('a tiny pointer movement is still a click', async () => {
    const { container, onpick } = mount();
    const path = countryPath(container, 'ITA');
    await fireEvent.pointerDown(path, { pointerId: 1, clientX: 0, clientY: 0, button: 0 });
    await fireEvent.pointerMove(path, { pointerId: 1, clientX: 2, clientY: 1 });
    await fireEvent.pointerUp(path, { pointerId: 1, clientX: 2, clientY: 1 });
    await fireEvent.click(path, { clientX: 0, clientY: 0 });
    expect(onpick).toHaveBeenCalledWith('ITA');
  });
});

describe('keyboard cursor', () => {
  test('arrows move a visible cursor and Enter answers with that region', async () => {
    const { container, onpick } = mount();
    wrapper().focus();
    await fireEvent.keyDown(wrapper(), { key: 'ArrowRight' });
    expect(container.querySelectorAll('[data-cursor]')).toHaveLength(1);
    await fireEvent.keyDown(wrapper(), { key: 'ArrowRight' });
    expect(container.querySelectorAll('[data-cursor]')).toHaveLength(1);
    const id =
      (container.querySelector('[data-cursor]') as HTMLElement).getAttribute('data-country-id') ??
      (container.querySelector('[data-cursor]') as HTMLElement).getAttribute('data-hit-id');
    await fireEvent.keyDown(wrapper(), { key: 'Enter' });
    expect(onpick).toHaveBeenCalledTimes(1);
    expect(onpick).toHaveBeenCalledWith(id);
  });
  test('the live region never contains a country name while the cursor moves', async () => {
    const { container } = mount();
    wrapper().focus();
    for (const key of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowRight']) {
      await fireEvent.keyDown(wrapper(), { key });
    }
    const live = container.querySelector('[aria-live]')!.textContent!;
    expect(live).toContain('Regione selezionata');
    for (const c of everything) {
      expect(live).not.toContain(c.names.it);
      expect(live).not.toContain(c.names.en);
    }
  });
  test('Enter without a cursor does nothing', async () => {
    const { onpick } = mount();
    wrapper().focus();
    await fireEvent.keyDown(wrapper(), { key: 'Enter' });
    expect(onpick).not.toHaveBeenCalled();
  });
});

describe('highlights and focus', () => {
  test('highlights set data-state and the subject is outlined too', () => {
    const { container } = mount({
      highlights: { ITA: 'correct', FRA: 'wrong', ESP: 'subject' },
    });
    expect(countryPath(container, 'ITA').getAttribute('data-state')).toBe('correct');
    expect(countryPath(container, 'FRA').getAttribute('data-state')).toBe('wrong');
    expect(countryPath(container, 'ESP').getAttribute('data-state')).toBe('subject');
    expect(countryPath(container, 'ESP').classList.contains('subject')).toBe(true);
  });
  test('focusId zooms to the entity', async () => {
    const { container, rerender } = mount();
    expect(scaleOf(container)).toBe(1);
    await rerender({ world, pool: sovereign, focusId: 'ITA' });
    expect(scaleOf(container)).toBeGreaterThan(1);
  });
});

describe('initial view', () => {
  test('a regional pool opens zoomed on its region', () => {
    const europe = sovereign.filter((c) => c.continent === 'europe');
    const { container } = mount({ pool: europe });
    expect(scaleOf(container)).toBeGreaterThan(1.5);
  });
  test('a world-wide pool shows the whole map', () => {
    const { container } = mount();
    expect(scaleOf(container)).toBe(1);
  });
  test('the picks of a zoomed regional map still work', async () => {
    const europe = sovereign.filter((c) => c.continent === 'europe');
    const { container, onpick } = mount({ pool: europe });
    await fireEvent.click(countryPath(container, 'ITA'), { clientX: 0, clientY: 0 });
    expect(onpick).toHaveBeenCalledWith('ITA');
  });
});

describe('rings only for genuine micro-states', () => {
  test('mid-size countries never get a ring, even when they look small on the map', () => {
    const { container } = mount();
    for (const id of ['DEU', 'SVN', 'BEL', 'PRT']) expect(ring(container, id), id).toBeNull();
    for (const id of ['VAT', 'SMR', 'MCO', 'KIR']) expect(ring(container, id), id).toBeTruthy();
  });
  test('ring size follows the rendered scale: about 8 screen px on a narrow map', () => {
    const spy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 400,
      bottom: 210,
      width: 400,
      height: 210,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    } as DOMRect);
    try {
      const { container } = mount();
      const r = Number(ring(container, 'VAT').getAttribute('r'));
      expect(r * 0.5).toBeCloseTo(8, 0);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('real geography', () => {
  const real = realWorld();
  const europe = sovereign.filter((c) => c.continent === 'europe');
  const projection = geoNaturalEarth1().fitExtent(
    [
      [4, 4],
      [796, 416],
    ],
    { type: 'Sphere' },
  );
  const clientAt = (container: HTMLElement, lon: number, lat: number) => {
    const [px, py] = projection([lon, lat])!;
    const m = /translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+)\)/.exec(transform(container))!;
    return { clientX: Number(m[1]) + Number(m[3]) * px, clientY: Number(m[2]) + Number(m[3]) * py };
  };

  test.each([
    ['ITA', 'Florence', 11.25, 43.77],
    ['ITA', 'Turin', 7.69, 45.07],
    ['ITA', 'Palermo', 13.36, 38.11],
    ['ITA', 'Milan', 9.19, 45.46],
    ['ITA', 'Naples', 14.27, 40.85],
    ['ITA', 'Bari', 16.87, 41.12],
    ['FRA', 'Paris', 2.35, 48.86],
    ['DEU', 'Berlin', 13.4, 52.52],
    ['AUT', 'Vienna', 16.37, 48.2],
    ['HRV', 'Zagreb', 15.98, 45.8],
  ])('on the Europe map a click on %s (%s) answers that country', async (id, _city, lon, lat) => {
    const onpick = vi.fn();
    const { container } = render(MapView, { props: { world: real, pool: europe, onpick } });
    await fireEvent.click(countryPath(container, id), clientAt(container, lon, lat));
    expect(onpick).toHaveBeenCalledWith(id);
  });
  test('a click on Rome itself is the Vatican ring (documented: it is the Vatican)', async () => {
    const onpick = vi.fn();
    const { container } = render(MapView, { props: { world: real, pool: europe, onpick } });
    await fireEvent.click(countryPath(container, 'ITA'), clientAt(container, 12.45, 41.9));
    expect(onpick).toHaveBeenCalledWith('VAT');
  });
  test('Kiribati ring sits in the Pacific, not on the other side of the map', () => {
    const { container } = render(MapView, { props: { world: real, pool: sovereign } });
    expect(Number(ring(container, 'KIR').getAttribute('cx'))).toBeLessThan(100);
  });
  test.each(['KIR', 'FJI', 'NZL'])(
    'feedback zooms in on %s instead of showing the whole world',
    async (id) => {
      const { container, rerender } = render(MapView, { props: { world: real, pool: sovereign } });
      expect(scaleOf(container)).toBe(1);
      await rerender({ world: real, pool: sovereign, focusId: id });
      expect(scaleOf(container)).toBeGreaterThan(2);
    },
  );
});

describe('non-interactive mini-map', () => {
  test('has no instructions and does not capture touch gestures', () => {
    const { container } = mount({ interactive: false });
    expect(container.querySelector('.map-help')).toBeNull();
    expect(container.querySelector('.map')!.classList.contains('interactive')).toBe(false);
  });
  test('the interactive map is marked interactive', () => {
    const { container } = mount();
    expect(container.querySelector('.map')!.classList.contains('interactive')).toBe(true);
  });
});
