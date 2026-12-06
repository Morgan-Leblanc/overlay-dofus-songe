/// <reference types="cypress" />
// Chaque page se charge sans erreur (exception ou console.error : voir support/e2e.js) et montre son contenu clé.
import { TEST_KEY } from '../support/commands';

describe('smoke : toutes les pages', () => {
  it('/ : accueil avec les 4 cartes d’overlay', () => {
    cy.visit('/');
    for (const id of ['songes', 'forge', 'farm', 'masque']) cy.get(`[data-testid="overlay-${id}"]`).should('be.visible');
    cy.get('[data-testid^="overlay-"]').should('have.length', 4);
    cy.get('[data-testid="overlay-farm"] iframe').should('have.attr', 'src', '/farm?demo=1');
  });

  it('/songes : présentation du compteur', () => {
    cy.visit('/songes');
    cy.contains('h1', 'Ta run des Songes').should('be.visible');
    cy.get('iframe[src="/overlay?demo=1"]').should('exist');
  });

  it('/forgemagie : présentation de la forge', () => {
    cy.visit('/forgemagie');
    cy.contains('h1', 'Ta forgemagie en direct').should('be.visible');
  });

  it('/overlay?demo=1 : le compteur tourne', () => {
    cy.visit('/overlay?demo=1');
    cy.get('[data-testid="panel"]').should('be.visible');
    cy.get('[data-testid="room"]').invoke('text').should('match', /^\d+$/);
    cy.get('[data-testid="runs"]').should('be.visible');
  });

  it('/forge?demo=1 : la carte de forgemagie', () => {
    cy.visit('/forge?demo=1');
    cy.get('[data-testid="forge-card"]').should('be.visible');
    cy.get('[data-testid="forge-line"]').should('have.length.greaterThan', 0);
  });

  it('/farm?demo=1 : les 4 items de la démo', () => {
    cy.visit('/farm?demo=1');
    cy.get('[data-testid="farm-card"]').should('be.visible');
    cy.get('[data-testid="farm-item"]').should('have.length', 4).and('be.visible');
    cy.get('[data-testid="farm-name"]').first().should('have.text', 'Blé');
  });

  it('/farm?dock=1 : le panneau seul (dock OBS)', () => {
    cy.visit('/farm?dock=1');
    cy.contains('h2', 'Réglages – Farm').should('be.visible');
    cy.get('[data-testid="item-picker"]').should('be.visible');
    cy.get('[data-testid="farm-card"]').should('not.exist');
  });

  it('/multi?atelier=1 : les 3 couches, Songes affiché', () => {
    cy.visit('/multi?atelier=1');
    for (const m of ['songes', 'forge', 'farm']) cy.get(`[data-testid="multi-${m}"]`).should('exist');
    cy.get('[data-testid="multi-songes"]').should('not.have.class', 'off').find('[data-testid="panel"]').should('exist');
    cy.get('[data-testid="multi-farm"]').should('have.class', 'off').find('[data-testid="farm-card"]').should('exist');
  });

  describe('/reglages', () => {
    it('sans clé : onglets et création d’overlay', () => {
      cy.visit('/reglages');
      cy.wait('@me');
      cy.get('[role="tab"]').should('have.length', 4);
      cy.contains('[role="tab"]', 'Songes Infinis').should('have.attr', 'aria-selected', 'true');
      cy.contains('button', 'Créer mon overlay').should('be.visible');
    });

    for (const [o, tab, testid] of [['songes', 'Songes Infinis', 'atelier-songes'], ['forge', 'Forgemagie', 'atelier-forge'], ['multi', 'Multi', 'atelier-multi'], ['farm', 'Farm', 'atelier-farm']]) {
      it(`?o=${o} avec une clé : onglet ${tab} et son atelier`, () => {
        cy.visit(`/reglages?k=${TEST_KEY}${o === 'songes' ? '' : '&o=' + o}`);
        cy.wait(['@me', '@images']);
        cy.contains('[role="tab"]', tab).should('have.attr', 'aria-selected', 'true');
        cy.get(`[data-testid="${testid}"]`).should('be.visible');
      });
    }
  });

  it('/galerie : galerie vide', () => {
    cy.visit('/galerie');
    cy.wait('@gallery');
    cy.contains('h1', 'Galerie des designs').should('be.visible');
    cy.contains('Aucun design publié').should('be.visible');
  });

  it('/aide : sections d’aide', () => {
    cy.visit('/aide');
    cy.contains('h1', 'Aide').should('be.visible');
    for (const id of ['obs', 'songes', 'forge', 'multi', 'farm']) cy.get(`h2#${id}`).should('exist');
  });

  it('/masque-chat : zone de dépôt', () => {
    cy.visit('/masque-chat');
    cy.contains('h1', 'Masque du chat').should('be.visible');
    cy.contains('button', 'Choisir une image').should('be.visible');
    cy.get('input[type="file"]').should('exist');
  });
});
