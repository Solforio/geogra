export interface CursorTarget {
  id: string;
  x: number;
  y: number;
}
export type Direction = 'up' | 'down' | 'left' | 'right';

/**
 * Keyboard cursor over map regions: moves from `from` to the nearest target lying within 45 degrees of the
 * direction (ties broken by distance, then id). Without a current target it starts at the one nearest to `center`.
 * When nothing lies in that direction the cursor stays where it is. Screen coordinates: y grows downwards.
 */
export function moveCursor(
  from: string | null,
  dir: Direction,
  targets: readonly CursorTarget[],
  center: { x: number; y: number },
): string | null {
  if (targets.length === 0) return null;
  const origin = from === null ? undefined : targets.find((t) => t.id === from);
  if (!origin) {
    return nearest(targets, center.x, center.y)?.id ?? null;
  }
  const inCone = (dx: number, dy: number) => {
    switch (dir) {
      case 'right':
        return dx > 0 && Math.abs(dy) <= dx;
      case 'left':
        return dx < 0 && Math.abs(dy) <= -dx;
      case 'down':
        return dy > 0 && Math.abs(dx) <= dy;
      case 'up':
        return dy < 0 && Math.abs(dx) <= -dy;
    }
  };
  const candidates = targets.filter(
    (t) => t.id !== origin.id && inCone(t.x - origin.x, t.y - origin.y),
  );
  return nearest(candidates, origin.x, origin.y)?.id ?? origin.id;
}

function nearest(targets: readonly CursorTarget[], x: number, y: number): CursorTarget | undefined {
  let best: CursorTarget | undefined;
  let bestDistance = Infinity;
  for (const t of targets) {
    const d = Math.hypot(t.x - x, t.y - y);
    if (d < bestDistance || (d === bestDistance && best !== undefined && t.id < best.id)) {
      best = t;
      bestDistance = d;
    }
  }
  return best;
}
