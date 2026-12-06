import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

const backend = `http://127.0.0.1:${process.env.WATCHLESS_PORT ?? '8765'}`;

export default defineConfig({
  plugins: [svelte()],
  server: { proxy: { '/api': backend } },
});
