/// <reference types="cypress" />
// Onglet Multi de Mon overlay : ordre de priorité (↑ ↓), overlay par défaut, et aperçu qui bascule.
import { TEST_KEY } from '../support/commands';

const order = () => cy.get('[data-testid="multi-order"] li span').then(($s) => [...$s].map((s) => s.textContent));

describe('multi : atelier de bascule', () => {
  beforeEach(() => {
    cy.visit(`/reglages?k=${TEST_KEY}&o=multi`);
    // attendre les réglages enregistrés : sinon leur arrivée écrase un clic fait trop tôt (vu en CI, machine lente)
    cy.wait('@images');
    cy.get('[data-testid="atelier-multi"]').should('be.visible');
  });

  it('réordonne la priorité, met Farm par défaut et enregistre', () => {
    order().should('deep.equal', ['Songes', 'Forge', 'Farm']);
    cy.get('button[aria-label="Monter Songes"]').should('be.disabled');
    cy.get('button[aria-label="Monter Farm"]').click();
    order().should('deep.equal', ['Songes', 'Farm', 'Forge']);
    cy.get('button[aria-label="Monter Farm"]').click();
    order().should('deep.equal', ['Farm', 'Songes', 'Forge']);
    cy.get('button[aria-label="Descendre Songes"]').click();
    order().should('deep.equal', ['Farm', 'Forge', 'Songes']);

    cy.get('[role="radiogroup"][aria-label="Affiché par défaut"]').contains('button', 'Farm').click()
      .should('have.attr', 'aria-checked', 'true');

    // enregistrement groupé (600 ms après le dernier changement), sur la clé
    cy.wait('@saveStyle').its('request').should((req) => {
      expect(req.url).to.include('o=multi');
      expect(req.body.style).to.include({ defaultMode: 'farm', order: 'farm,forge,songes' });
    });
    cy.get('[data-testid="multi-save"]').should('contain.text', 'Enregistré');
  });

  it('l’aperçu bascule de Songes à Farm', () => {
    const preview = () => cy.get('iframe[title="Aperçu de mon overlay multi"]').iframeBody();
    preview().find('[data-testid="multi-songes"]').should('not.have.class', 'off');
    preview().find('[data-testid="multi-farm"]').should('have.class', 'off');

    cy.get('[role="radiogroup"][aria-label="Overlay montré dans l\'aperçu"]').contains('button', 'Farm').click();
    preview().find('[data-testid="multi-farm"]').should('not.have.class', 'off').find('[data-testid="farm-item"]').should('have.length', 4);
    preview().find('[data-testid="multi-songes"]').should('have.class', 'off');

    // l'onglet Apparence Forge montre la forge dans l'aperçu
    cy.contains('[role="tab"]', 'Apparence Forgemagie').click();
    preview().find('[data-testid="multi-forge"]').should('not.have.class', 'off');
    cy.get('.multi-preview').screenshot('multi-apercu-forge', { overwrite: true });
  });
});
