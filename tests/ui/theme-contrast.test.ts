import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

const css = readFileSync('src/app.css', 'utf8');

function tokens(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out[m[1]] = m[2].trim();
  return out;
}

const light = tokens(/:root\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '');
const darkBlock = /@media \(prefers-color-scheme: dark\)\s*\{\s*:root\s*\{([\s\S]*?)\n\s*\}/.exec(
  css,
)?.[1];
const dark = { ...light, ...tokens(darkBlock ?? '') };

function luminance(hex: string): number {
  const n = parseInt(hex.replace('#', ''), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const PAIRS: [string, string, number][] = [
  ['--text', '--bg', 7],
  ['--text', '--surface', 7],
  ['--muted', '--surface', 4.5],
  ['--muted', '--bg', 4.5],
  ['--primary-text', '--primary', 4.5],
  ['--primary', '--surface', 4.5],
  ['--topbar-text', '--topbar-bg', 7],
  ['--topbar-focus', '--topbar-bg', 3],
  ['--ok', '--ok-bg', 4.5],
  ['--bad', '--bad-bg', 4.5],
  ['--bad', '--surface', 4.5],
  ['--accent', '--surface', 3],
];

describe.each([
  ['light', light],
  ['dark', dark],
])('%s theme contrast', (_name, t) => {
  test.each(PAIRS)('%s on %s is at least %s:1', (fg, bg, min) => {
    expect(t[fg], `${fg} is defined`).toMatch(/^#[0-9a-f]{6}$/i);
    expect(t[bg], `${bg} is defined`).toMatch(/^#[0-9a-f]{6}$/i);
    expect(ratio(t[fg], t[bg])).toBeGreaterThanOrEqual(min);
  });
});

test('headings use a serif stack defined as a token', () => {
  expect(light['--heading-font']).toMatch(/serif/);
});
