/** Pan and zoom of an SVG of a fixed size: screen = (x, y) + k * map. */
export interface View {
  x: number;
  y: number;
  k: number;
}
export interface Size {
  w: number;
  h: number;
}

export const identityView: View = { x: 0, y: 0, k: 1 };
const DEFAULT_LIMITS = { min: 1, max: 40 };

/** Keeps the map covering the whole viewport. */
function clampView(v: View, size: Size): View {
  return {
    k: v.k,
    x: Math.min(0, Math.max(size.w - size.w * v.k, v.x)),
    y: Math.min(0, Math.max(size.h - size.h * v.k, v.y)),
  };
}

/** Zooms by `factor` keeping the map point under (px, py) fixed; k is clamped. */
export function zoomAt(
  v: View,
  factor: number,
  px: number,
  py: number,
  size: Size,
  limits = DEFAULT_LIMITS,
): View {
  const k = Math.min(limits.max, Math.max(limits.min, v.k * factor));
  const ratio = k / v.k;
  return clampView({ k, x: px - (px - v.x) * ratio, y: py - (py - v.y) * ratio }, size);
}

export function panBy(v: View, dx: number, dy: number, size: Size): View {
  return clampView({ ...v, x: v.x + dx, y: v.y + dy }, size);
}

/** The view that shows the box [[x0, y0], [x1, y1]] (map units) centered with some padding. */
export function fitBounds(
  b: [[number, number], [number, number]],
  size: Size,
  pad = 20,
  limits = DEFAULT_LIMITS,
): View {
  const bw = Math.max(b[1][0] - b[0][0], 1e-6);
  const bh = Math.max(b[1][1] - b[0][1], 1e-6);
  const k = Math.min(
    limits.max,
    Math.max(limits.min, Math.min((size.w - 2 * pad) / bw, (size.h - 2 * pad) / bh)),
  );
  return clampView(
    {
      k,
      x: size.w / 2 - (k * (b[0][0] + b[1][0])) / 2,
      y: size.h / 2 - (k * (b[0][1] + b[1][1])) / 2,
    },
    size,
  );
}

/** Pointer position (client pixels) to map coordinates; falls back to the viewBox size for a zero-size element (jsdom). */
export function clientToMap(
  v: View,
  rect: { left: number; top: number; width: number; height: number },
  size: Size,
  cx: number,
  cy: number,
): [number, number] {
  const hasSize = rect.width > 0 && rect.height > 0;
  const sx = hasSize ? ((cx - rect.left) * size.w) / rect.width : cx - rect.left;
  const sy = hasSize ? ((cy - rect.top) * size.h) / rect.height : cy - rect.top;
  return [(sx - v.x) / v.k, (sy - v.y) / v.k];
}
