// @vitest-environment jsdom
import { render, screen } from '@testing-library/svelte';
import { expect, test } from 'vitest';
import Hello from './Hello.svelte';

test('svelte 5 runes component mounts in jsdom', () => {
  render(Hello);
  expect(screen.getByText('hi world')).toBeTruthy();
});
