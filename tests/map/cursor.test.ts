import { describe, expect, test } from 'vitest';
import { moveCursor, type CursorTarget } from '../../src/map/cursor';

const t = (id: string, x: number, y: number): CursorTarget => ({ id, x, y });
const targets = [
  t('C', 100, 100),
  t('E', 150, 100),
  t('E2', 200, 105),
  t('W', 50, 98),
  t('N', 102, 50),
  t('S', 99, 160),
  t('NE', 140, 60),
];
const center = { x: 100, y: 100 };

describe('moveCursor', () => {
  test('right goes to the nearest target to the right within 45 degrees', () => {
    expect(moveCursor('C', 'right', targets, center)).toBe('E');
  });
  test('left, up and down go to the nearest target in that direction', () => {
    expect(moveCursor('C', 'left', targets, center)).toBe('W');
    expect(moveCursor('C', 'up', targets, center)).toBe('N');
    expect(moveCursor('C', 'down', targets, center)).toBe('S');
  });
  test('a target outside the 45 degree cone is not chosen', () => {
    // NE is up and to the right (dx 40, dy -40 from C is exactly 45 deg; 41,-60 would be outside right).
    expect(moveCursor('E', 'left', targets, center)).toBe('C');
    expect(moveCursor('S', 'right', [t('S', 99, 160), t('far', 120, 100)], center)).toBe('S');
  });
  test('ties are broken by distance and then by id', () => {
    const tie = [t('A', 0, 0), t('B', 10, 0), t('C', 10, 0)];
    expect(moveCursor('A', 'right', tie, center)).toBe('B');
  });
  test('stays on the same target when nothing lies in that direction', () => {
    expect(moveCursor('E2', 'right', targets, center)).toBe('E2');
    expect(moveCursor('N', 'up', targets, center)).toBe('N');
  });
  test('without a current target it starts at the one nearest to the center', () => {
    expect(moveCursor(null, 'right', targets, center)).toBe('C');
    expect(moveCursor(null, 'down', targets, { x: 99, y: 150 })).toBe('S');
  });
  test('no targets gives null', () => {
    expect(moveCursor(null, 'up', [], center)).toBeNull();
    expect(moveCursor('X', 'up', [], center)).toBeNull();
  });
});
