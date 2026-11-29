import { describe, expect, test } from 'vitest';
import { clientToMap, fitBounds, identityView, panBy, zoomAt, type View } from '../../src/map/view';

const size = { w: 800, h: 400 };
const screenOf = (v: View, x: number, y: number): [number, number] => [
  v.x + v.k * x,
  v.y + v.k * y,
];

describe('zoomAt', () => {
  test('zooming by 2 at the center doubles k and keeps the anchor point fixed', () => {
    const v = zoomAt(identityView, 2, 400, 200, size);
    expect(v.k).toBe(2);
    expect(screenOf(v, 400, 200)).toEqual([400, 200]);
  });
  test('zooming around an off-center point keeps that point under the pointer', () => {
    const v = zoomAt(identityView, 3, 600, 100, size);
    const [sx, sy] = screenOf(v, 600, 100);
    expect(sx).toBeCloseTo(600);
    expect(sy).toBeCloseTo(100);
  });
  test('k is clamped to [1, 40]', () => {
    expect(zoomAt(identityView, 0.1, 400, 200, size).k).toBe(1);
    let v = identityView;
    for (let i = 0; i < 20; i++) v = zoomAt(v, 2, 400, 200, size);
    expect(v.k).toBe(40);
  });
  test('the map always covers the viewport', () => {
    const v = zoomAt(identityView, 4, 0, 0, size);
    expect(v.x).toBeLessThanOrEqual(0);
    expect(v.x).toBeGreaterThanOrEqual(size.w - size.w * v.k);
    expect(v.y).toBeLessThanOrEqual(0);
    expect(v.y).toBeGreaterThanOrEqual(size.h - size.h * v.k);
  });
});

describe('panBy', () => {
  test('cannot move the map away from the viewport edges at k = 1', () => {
    expect(panBy(identityView, 100, 100, size)).toEqual(identityView);
  });
  test('moves while zoomed and is clamped at the edges', () => {
    const zoomed: View = { x: -400, y: -200, k: 2 };
    expect(panBy(zoomed, 50, 0, size)).toEqual({ x: -350, y: -200, k: 2 });
    expect(panBy(zoomed, 5000, 5000, size)).toEqual({ x: 0, y: 0, k: 2 });
    expect(panBy(zoomed, -5000, -5000, size)).toEqual({ x: -800, y: -400, k: 2 });
  });
});

describe('fitBounds', () => {
  test('a small box gets k > 1 and ends up at the center of the viewport', () => {
    const v = fitBounds(
      [
        [100, 100],
        [140, 120],
      ],
      size,
    );
    expect(v.k).toBeGreaterThan(1);
    const [sx, sy] = screenOf(v, 120, 110);
    expect(sx).toBeCloseTo(400);
    expect(sy).toBeCloseTo(200);
  });
  test('a box bigger than the viewport gives the identity zoom', () => {
    const v = fitBounds(
      [
        [0, 0],
        [800, 400],
      ],
      size,
    );
    expect(v.k).toBe(1);
  });
});

describe('clientToMap', () => {
  test('inverts the transform for a non-trivial view and element size', () => {
    const v: View = { x: -100, y: -50, k: 2 };
    const rect = { left: 10, top: 20, width: 400, height: 200 };
    expect(clientToMap(v, rect, size, 210, 120)).toEqual([250, 125]);
  });
  test('a zero-size element falls back to the viewBox size', () => {
    const v: View = { x: -100, y: -50, k: 2 };
    expect(clientToMap(v, { left: 0, top: 0, width: 0, height: 0 }, size, 300, 100)).toEqual([
      200, 75,
    ]);
  });
});
