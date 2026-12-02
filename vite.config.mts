import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// Une page HTML par adresse du site : Vercel (cleanUrls) sert /overlay depuis overlay.html, etc.
// Les adresses déjà collées dans OBS (/overlay?k=…) restent donc valables.
const pages = ['index', 'overlay', 'reglages', 'galerie', 'admin', 'aide'];

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: { input: Object.fromEntries(pages.map((p) => [p, resolve(import.meta.dirname, p + '.html')])) },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/test/setup.ts'],
    css: false,
  },
});
