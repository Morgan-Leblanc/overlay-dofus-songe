// Génère des captures de jeu synthétiques (chat de Dofus 3 sur un décor) pour tester la lecture du chat de l'overlay Farm.
// Approximation : police sans empattement 13 px, fond du chat sombre translucide, messages d'information en vert,
// heure en gris. À remplacer par de vraies captures (voir docs/overlay-farm.md).
//   NODE_PATH=<dossier node_modules avec playwright> node tests/fixtures/farm/make-chat.mjs
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// require (et non import) : il suit NODE_PATH, playwright n'est pas une dépendance du dépôt
const { chromium } = createRequire(import.meta.url)('playwright');
const here = dirname(fileURLToPath(import.meta.url));
const BASE = [
  ['14:00', 'trade', '(Commerce) Vendeur : vends 1000 Blé pas cher'],
  ['14:00', 'info', 'Vous avez obtenu 4 Blé.'],
  ['14:01', 'player', 'Ami : tu viens farmer ?'],
  ['14:01', 'info', 'Vous avez obtenu 2 Bois de Frêne.'],
  ['14:01', 'info', 'Vous avez gagné 120 points d\'expérience.'],
];
const FRAMES = {
  'chat-1.png': BASE,
  'chat-2.png': [...BASE, ['14:02', 'info', 'Vous avez obtenu 5 Blé.']],
  'chat-3.png': [...BASE.slice(1), ['14:02', 'info', 'Vous avez obtenu 5 Blé.'], ['14:03', 'info', 'Vous avez obtenu 3 Bois de Frêne.']],
};
const COLORS = { info: '#9ee07a', player: '#f2f2f2', trade: '#e8b96a' };

const page = (lines) => `<!doctype html><html><body style="margin:0;width:1280px;height:720px;overflow:hidden;
  background: radial-gradient(60% 50% at 70% 30%, #9bbf6a, transparent 70%), radial-gradient(40% 40% at 20% 20%, #c9b27a, transparent 70%),
  linear-gradient(160deg, #6f9a4b, #3f6a33 60%, #2c4a26); font-family: Roboto, 'Segoe UI', Arial, sans-serif;">
  <div style="position:absolute;left:300px;top:120px;width:120px;height:60px;border-radius:50%;background:#d9c45a;box-shadow:0 0 0 6px #b79e3a"></div>
  <div style="position:absolute;left:12px;top:462px;width:470px;height:212px;border-radius:6px;background:rgba(18,21,26,.82);box-shadow:0 0 0 1px #3a3f48;
    padding:8px 10px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:flex-end;gap:3px;font-size:13px;line-height:17px;">
    ${lines.map(([t, k, txt]) => `<div><span style="color:#8d939c">[${t}]</span> <span style="color:${COLORS[k]}">${txt}</span></div>`).join('')}
  </div>
  <div style="position:absolute;left:12px;top:680px;width:470px;height:28px;border-radius:5px;background:rgba(10,12,15,.9);box-shadow:0 0 0 1px #3a3f48"></div>
</body></html>`;

const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
for (const [file, lines] of Object.entries(FRAMES)) {
  await p.setContent(page(lines));
  await p.screenshot({ path: join(here, file) });
  console.log('écrit', file);
}
await browser.close();
/** Zone du chat dans ces captures, en fractions (texte du chat, sans la barre de saisie). */
console.log('zone', JSON.stringify({ x: 12 / 1280, y: 462 / 720, w: 470 / 1280, h: 212 / 720 }));
