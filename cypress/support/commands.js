/// <reference types="cypress" />

/** Une clé d'overlay valide (24 à 64 caractères [A-Za-z0-9_-]), propre aux tests. */
export const TEST_KEY = 'cypress-test-key-000000000000';

/** Le document d'une iframe de même origine, une fois son body rempli par React. */
Cypress.Commands.add('iframeBody', { prevSubject: 'element' }, ($iframe) =>
  cy.wrap($iframe).its('0.contentDocument.body').should('not.be.empty').then(cy.wrap));
