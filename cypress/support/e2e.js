/// <reference types="cypress" />
// Garde-fous communs à tous les tests :
// - un test échoue sur toute exception non rattrapée (comportement par défaut de Cypress) ou tout console.error de la page ;
// - aucun appel réseau réel : /api/* répond avec des données de test, les hôtes externes sont bloqués ou simulés.
import './commands';

/** console.error relevés pendant le test en cours (page principale). */
let consoleErrors = [];

Cypress.on('window:before:load', (win) => {
  const original = win.console.error;
  win.console.error = (...args) => {
    consoleErrors.push(args.map((a) => (a instanceof Error ? a.stack || a.message : String(a))).join(' '));
    original.apply(win.console, args);
  };
});

beforeEach(() => {
  consoleErrors = [];

  // Tout hôte autre que le serveur local : rien ne sort. Les plus spécifiques, définis ensuite, passent en premier.
  cy.intercept({ url: /^https?:\/\/(?!localhost(:\d+)?\/|127\.0\.0\.1(:\d+)?\/)/ }, { statusCode: 204, body: '' }).as('external');
  cy.intercept({ hostname: 'fonts.googleapis.com' }, { statusCode: 200, headers: { 'content-type': 'text/css' }, body: '' });
  cy.intercept({ hostname: 'api.dofusdb.fr', pathname: '/items' }, { statusCode: 200, body: { data: [], total: 0 } }).as('dofusdb');
  cy.intercept({ hostname: 'api.dofusdb.fr', pathname: /^\/img\// }, { fixture: 'item-icon.png', headers: { 'content-type': 'image/png' } });

  // API du site (fonctions Vercel) : pas de base de données en CI.
  cy.intercept('/api/**', { statusCode: 404, body: { error: 'non simulé dans les tests' } }).as('apiOther');
  cy.intercept('GET', '/api/me*', { fixture: 'api/me.json' }).as('me');
  cy.intercept('GET', '/api/images*', { fixture: 'api/images.json' }).as('images');
  cy.intercept('GET', '/api/gallery*', { fixture: 'api/gallery.json' }).as('gallery');
  cy.intercept('POST', '/api/style*', { statusCode: 200, body: { url: '/api/file?p=test-style.json&v=1' } }).as('saveStyle');
});

afterEach(() => {
  cy.then(() => {
    expect(consoleErrors, 'console.error pendant le test').to.deep.equal([]);
  });
});
