// Capture d'exemple, dessinée dans le navigateur : un chat façon Dofus 3 (fond violet-gris, horodatages gris,
// commerce blanc rosé, infos jaunes, alliance or pâle) avec un message privé rose et un message de guilde violet.
// Couleurs mesurées sur une vraie capture (voir presets.ts) ; pseudos inventés.

import { DOFUS3_REFERENCE, PRESETS } from './presets';

const hex = (id: string) => PRESETS.find((p) => p.id === id)!.hex;

type Part = [string, string, boolean?];   // texte, couleur, gras
const LINES: Part[][] = [
  [['(Commerce) ', DOFUS3_REFERENCE.timestamp], ['Grobidou', '#ffffff', true], [' : vends ', '#e5dddc'], ['[Gelano]', '#f8f8c0', true], [' 2M', '#e5dddc']],
  [['(Alliance) ', DOFUS3_REFERENCE.timestamp], ['Cabrioline', hex('alliance'), true], [' : on part en percepteur dans 5 min', hex('alliance')]],
  [['de ', hex('prive')], ['Lilou-Sadida', hex('prive'), true], [' : mon numéro c’est le 06 12 34 56 78', hex('prive')]],
  [['Tikka', DOFUS3_REFERENCE.infoName, true], [' demande un changement de position.', '#e5dddc']],
  [['(Guilde) ', DOFUS3_REFERENCE.timestamp], ['Brakmarou', hex('guilde'), true], [' : le code du coffre est 4471', hex('guilde')]],
  [['Dofus Pourpre équipé.', DOFUS3_REFERENCE.infoSystem]],
  [['(Commerce) ', DOFUS3_REFERENCE.timestamp], ['Vendetta', '#ffffff', true], [' : achète ', '#e5dddc'], ['[Ardeur d’Oto Mustam]', '#f8f8c0', true]],
  [['à ', hex('prive')], ['Lilou-Sadida', hex('prive'), true], [' : ok je t’appelle après le stream, bisous', hex('prive')]],
  [['Vous connaissez une nouvelle attitude : ', DOFUS3_REFERENCE.infoSystem], ['Dofus Pourpre', DOFUS3_REFERENCE.infoSystem, true]],
];

export const SAMPLE_LINE_HEIGHT = 34;

/** Dessine la capture d'exemple et renvoie ses pixels ; null si le navigateur ne dessine pas (tests). */
export function drawSample(): ImageData | null {
  const w = 1100, lh = SAMPLE_LINE_HEIGHT, top = 14, h = top * 2 + LINES.length * lh;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  if (!g) return null;
  // décor du jeu sous le chat semi-transparent : un peu de herbe et de pierre floues
  const deco = g.createLinearGradient(0, 0, w, h);
  deco.addColorStop(0, '#3c5a34'); deco.addColorStop(0.5, '#6b6152'); deco.addColorStop(1, '#2f4a5a');
  g.fillStyle = deco; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(56, 48, 66, 0.82)';
  g.fillRect(0, 0, w, h);
  g.textBaseline = 'middle';
  LINES.forEach((parts, i) => {
    const y = top + i * lh + lh / 2;
    let x = 16;
    const all: Part[] = [[`[09:${47 + (i > 3 ? 1 : 0)}] `, DOFUS3_REFERENCE.timestamp], ...parts];
    for (const [text, color, bold] of all) {
      g.font = `${bold ? 700 : 500} 22px Lexend, "Segoe UI", system-ui, sans-serif`;
      g.fillStyle = color;
      g.fillText(text, x, y);
      x += g.measureText(text).width;
    }
  });
  return g.getImageData(0, 0, w, h);
}
