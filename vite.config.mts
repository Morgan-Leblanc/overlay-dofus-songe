import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

// Une page HTML par adresse du site : Vercel (cleanUrls) sert /overlay depuis overlay.html, etc.
// Les adresses déjà collées dans OBS (/overlay?k=…) restent donc valables.
const pages = ['index', 'songes', 'overlay', 'forge', 'reglages', 'galerie', 'forgemagie', 'admin', 'aide', 'multi', 'farm', 'masque-chat'];

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: { input: Object.fromEntries(pages.map((p) => [p, resolve(import.meta.dirname, p + '.html')])) },
  },
  test: {
    projects: [
      { extends: true, test: { name: 'web', include: ['src/**/*.test.{ts,tsx}'], environment: 'jsdom', globals: true, setupFiles: ['src/test/setup.ts'], css: false } },
      // fonctions serveur de api/ (CommonJS, Node) : hors de api/, sinon Vercel en ferait des routes
      { test: { name: 'api', include: ['tests/api/**/*.test.mjs'], environment: 'node', globals: true } },
      // OCR (Tesseract.js) de la vraie capture du chat, hors ligne : données de langue dans node_modules
      { test: { name: 'ocr', include: ['tests/ocr/**/*.test.ts'], environment: 'node', globals: true, testTimeout: 60_000 } },
    ],
  },
});
