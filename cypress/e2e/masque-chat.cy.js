/// <reference types="cypress" />
// Le masque du chat sur la VRAIE capture du chat de Dofus 3 fournie par le propriétaire (Commerce, Alliance, infos).
const CAPTURE = 'src/masque-chat/fixtures/dofus3-chat-reel.png';
const SHADER = 'cypress/downloads/masque-chat-dofus.shader';
const COMMERCE = '#e5dddc';

/** Captures d'écran de la capture d'origine et du résultat masqué (chaque figure tient dans la fenêtre). */
const shots = (name) => {
  cy.contains('figure', 'Avant').screenshot(name + '-avant', { overwrite: true });
  cy.contains('figure', 'Après').screenshot(name + '-apres', { overwrite: true });
};

describe('masque du chat : vraie capture Dofus 3', () => {
  beforeEach(() => {
    cy.task('removeDownload', SHADER);
    cy.visit('/masque-chat');
    cy.get('input[type="file"]').selectFile(CAPTURE, { force: true });
    cy.contains('.mc-bar', '1300 × 320 px').should('be.visible');
  });

  it('réglages par défaut : seule la ligne Alliance est cachée', () => {
    cy.contains('.mc-bar b', /^1 zone masquée$/).should('be.visible');
    cy.get('canvas[aria-label="Capture d\'origine"]').should('be.visible');
    cy.get('canvas[aria-label="Capture avec le masque appliqué"]').should('be.visible');
    shots('masque-chat-1-defaut');
  });

  it('une couleur changée au code hexa met le compte à jour', () => {
    cy.contains('.mc-bar b', /^1 zone masquée$/);
    // Alliance décochée : plus rien de caché
    cy.get('input[aria-label="Code de la couleur 3"]').should('have.value', '#e4d9a2');
    cy.get('input[aria-label="Cacher la couleur 3"]').uncheck();
    cy.contains('.mc-bar b', /^0 zone masquée$/);
    // couleur 1 (Privé) remplacée par le blanc du Commerce : les deux lignes Commerce sont cachées
    cy.get('input[aria-label="Code de la couleur 1"]').clear().type(COMMERCE);
    cy.contains('.mc-bar b', /^2 zones masquées$/).should('be.visible');
    shots('masque-chat-2-commerce');
  });

  it('le .shader téléchargé contient les couleurs réglées', () => {
    cy.get('input[aria-label="Code de la couleur 1"]').clear().type(COMMERCE);
    cy.contains('.mc-bar b', /zones? masquées?/);
    cy.contains('button', 'Télécharger masque-chat-dofus.shader').click();
    cy.readFile(SHADER, { timeout: 10000 }).then((code) => {
      // couleur 1 : code hexa dans le libellé et valeur float4 de départ (0xe5/255, 0xdd/255, 0xdc/255)
      expect(code).to.contain('Couleur 1 (Privé, #e5dddc)');
      expect(code).to.match(/uniform float4 Color_1<[\s\S]*?> = \{0\.898, 0\.8667, 0\.8627, 1\.0\};/);
      expect(code).to.contain('Couleur 3 (Alliance, #e4d9a2)');
      expect(code).to.match(/uniform bool Enable_3<[\s\S]*?> = true;/);
      expect(code).to.match(/uniform bool Enable_4<[\s\S]*?> = false;/);   // emplacement libre
      // hauteur de ligne détectée sur la capture (34 px environ), écrite comme valeur de départ
      expect(code).to.match(/uniform int Line_Height<[\s\S]*?> = 3[345];/);
      expect(code).to.contain('float4 mainImage(VertData v_in)');
    });
    // le même code est affiché dans la page
    cy.contains('summary', 'Voir le code').click();
    cy.get('pre.mc-code').should('contain.text', '#e5dddc');
  });
});
