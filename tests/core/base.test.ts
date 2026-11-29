import { afterEach, expect, test } from 'vitest';
import createConfig from '../../vite.config';

const original = process.env.BASE_PATH;
afterEach(() => {
  if (original === undefined) delete process.env.BASE_PATH;
  else process.env.BASE_PATH = original;
});

const baseOf = () => (createConfig as unknown as () => { base: string })().base;

test('base path is read from BASE_PATH', () => {
  process.env.BASE_PATH = '/geogra/';
  expect(baseOf()).toBe('/geogra/');
});

test('base path defaults to /', () => {
  delete process.env.BASE_PATH;
  expect(baseOf()).toBe('/');
});
