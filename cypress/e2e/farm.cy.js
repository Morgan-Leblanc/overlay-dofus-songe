/// <reference types="cypress" />
// Overlay Farm : ajout d'un item par la recherche DofusDB (simulée), objectif, +/−, persistance dans le navigateur,
// et option Vitrine de l'atelier.
import { TEST_KEY } from '../support/commands';

const STORAGE_KEY = 'farm-overlay-v1';
const saved = () => cy.window().then((w) => JSON.parse(w.localStorage.getItem(STORAGE_KEY) || '{}'));

describe('farm : panneau, recherche DofusDB et persistance', () => {
  it('ajoute un item, règle objectif et compteur, et les retrouve au rechargement', () => {
    cy.intercept({ hostname: 'api.dofusdb.fr', pathname: '/items', query: { 'slug.fr[$search]': 'ble' } }, { fixture: 'dofusdb-ble.json' }).as('search');
    cy.visit('/farm?dock=1');
    cy.contains('h3', 'Items suivis (0/8)');

    cy.get('input[aria-label="Chercher un item"]').type('Blé');
    cy.wait('@search').its('request.url').should('include', 'api.dofusdb.fr/items').and('include', 'typeId');
    cy.get('ul[aria-label="Résultats DofusDB"] [role="option"]').should('have.length', 2).first().should('contain.text', 'Blé').and('contain.text', 'Ressource');
    cy.contains('ul[aria-label="Résultats DofusDB"] [role="option"]', /^Blé/).click();

    cy.get('[data-testid="tracked-item"]').should('have.length', 1).and('contain.text', 'Blé');
    cy.contains('h3', 'Items suivis (1/8)');
    cy.get('input[aria-label="Chercher un item"]').should('have.value', '');

    cy.get('input[aria-label="Objectif Blé"]').clear().type('50').blur();
    cy.get('button[aria-label="Ajouter 1 Blé"]').click().click().click();
    cy.get('button[aria-label="Retirer 1 Blé"]').click();
    cy.get('input[aria-label="Compteur Blé"]').should('have.value', '2');
    saved().its('items.0').should('include', { id: 289, name: 'Blé', count: 2, goal: 50 });

    cy.reload();
    cy.get('[data-testid="tracked-item"]').should('have.length', 1);
    cy.get('input[aria-label="Compteur Blé"]').should('have.value', '2');
    cy.get('input[aria-label="Objectif Blé"]').should('have.value', '50');

    // la source OBS (même navigateur) montre l'item avec son objectif
    cy.visit('/farm');
    cy.get('[data-testid="farm-item"]').should('have.length', 1);
    cy.get('[data-testid="farm-name"]').should('have.text', 'Blé');
    cy.get('[data-testid="farm-count"]').should('have.text', '2 / 50');
  });

  it('atelier : la Vitrine s’affiche dans l’aperçu quand on la coche', () => {
    cy.visit(`/reglages?k=${TEST_KEY}&o=farm`);
    cy.get('[data-testid="atelier-farm"]').should('be.visible');
    const preview = () => cy.get('iframe[title="Aperçu de mon overlay"]').iframeBody();
    preview().find('[data-testid="farm-item"]').should('have.length', 4);
    preview().find('[data-testid="vitrine"]').should('not.exist');

    cy.contains('label', 'Vitrine des items').find('input[type="checkbox"]').check();
    // la vitrine elle-même n'a pas de hauteur (images en position absolue) : on vérifie ses images, chargées
    preview().find('[data-testid="vitrine"] img').should('have.length.greaterThan', 0).first().should('be.visible')
      .and(($img) => expect($img[0].naturalWidth, 'image chargée').to.be.greaterThan(0));
    cy.wait('@saveStyle').its('request').should((req) => {
      expect(req.url).to.include('o=farm');
      expect(req.body.style.vitrine).to.equal(true);
    });
    cy.get('[data-testid="atelier-farm"]').screenshot('farm-vitrine', { overwrite: true });
  });
});
