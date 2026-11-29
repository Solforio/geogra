import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

// BASE_PATH is set by CI (/<repo>/) and by the build:pages script; default is '/'.
export default defineConfig(() => ({
  base: process.env.BASE_PATH ?? '/',
  plugins: [svelte()],
}));
