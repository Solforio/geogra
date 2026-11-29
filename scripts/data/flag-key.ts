import { createHash } from 'node:crypto';
import { Resvg } from '@resvg/resvg-js';

const WIDTH = 96;
const HEIGHT = 72;
const GRID_X = 12;
const GRID_Y = 9;
const SHIFT = 5; // keep 3 bits per channel: tolerant to tiny palette differences (e.g. NOR vs SJM)

/**
 * Visual identity key of a flag: render the SVG, sample a coarse grid at cell centers (away from
 * stripe edges, so antialiasing never matters), quantize colors, hash. Flags that look the same
 * (France / Guadeloupe, Norway / Svalbard…) get the same key even if their SVG sources differ.
 */
export function flagKey(svg: Buffer | string): string {
  const { pixels } = new Resvg(svg, { fitTo: { mode: 'width', value: WIDTH } }).render();
  const samples: number[] = [];
  for (let gy = 0; gy < GRID_Y; gy++) {
    for (let gx = 0; gx < GRID_X; gx++) {
      const x = Math.floor(((gx + 0.5) * WIDTH) / GRID_X);
      const y = Math.floor(((gy + 0.5) * HEIGHT) / GRID_Y);
      const o = (y * WIDTH + x) * 4;
      samples.push(pixels[o] >> SHIFT, pixels[o + 1] >> SHIFT, pixels[o + 2] >> SHIFT);
    }
  }
  return createHash('sha256').update(Buffer.from(samples)).digest('hex').slice(0, 12);
}
