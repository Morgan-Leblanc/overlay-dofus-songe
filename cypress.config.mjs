import { rmSync } from 'node:fs';
import { defineConfig } from 'cypress';

// Tests de bout en bout sur le build de production servi en local (npm run build, puis vite preview sur le port 4173).
// Pas de base de données ni de réseau : /api/* et les hôtes externes (DofusDB, Google Fonts, CDN) sont simulés
// par cy.intercept (voir cypress/support/e2e.js).
export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:4173',
    specPattern: 'cypress/e2e/**/*.cy.js',
    supportFile: 'cypress/support/e2e.js',
    viewportWidth: 1280,
    viewportHeight: 900,
    defaultCommandTimeout: 8000,
    video: !!process.env.CI,
    screenshotOnRunFailure: true,
    retries: { runMode: 1, openMode: 0 },
    setupNodeEvents(on) {
      on('task', {
        /** Efface un fichier téléchargé avant un test (pour ne pas relire celui d'un test précédent). */
        removeDownload(path) { rmSync(path, { force: true }); return null; },
      });
    },
  },
});
