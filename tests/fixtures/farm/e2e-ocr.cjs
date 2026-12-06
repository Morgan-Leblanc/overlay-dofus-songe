// Usage : npm run build && npx vite preview --port 4173, puis
//   OUT=<dossier des captures d'écran> FIX=tests/fixtures/farm NODE_PATH=<node_modules avec playwright> node tests/fixtures/farm/e2e-ocr.cjs
// Remplacer chat-1/2/3.png et la zone par de vraies captures pour valider la lecture sur le vrai jeu.
// Bout en bout : faux serveur WebSocket d'OBS qui renvoie des captures synthétiques du chat ; vrai Tesseract.js.
const { chromium } = require('playwright');
const fs = require('fs');
const OUT = process.env.OUT, FIX = process.env.FIX;
const img = (f) => 'data:image/png;base64,' + fs.readFileSync(FIX + '/' + f).toString('base64');
const frames = [img('chat-1.png'), img('chat-2.png'), img('chat-3.png')];
const zone = { x: 0.009375, y: 0.6416666666666667, w: 0.3671875, h: 0.29444444444444445 };
const it = (id, name, icon) => ({ id, name, level: 1, img: `https://api.dofusdb.fr/img/items/${icon}.png`, cat: 'res', count: 0, goal: 0, lastGain: null });
const state = { items: [it(289, 'Blé', 34009), it(303, 'Bois de Frêne', 38017), it(421, 'Ortie', 36642)], regions: [zone] };

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 620, height: 1000 } });
  page.on('console', (m) => { if (/error/i.test(m.type())) console.log('[console]', m.text()); });
  await page.addInitScript(({ frames, state }) => {
    localStorage.setItem('farm-overlay-v1', JSON.stringify(state));
    window.__frame = 0; window.__shots = 0;
    class FakeObs {
      constructor() { setTimeout(() => this.onmessage?.({ data: JSON.stringify({ op: 0, d: { rpcVersion: 1 } }) }), 20); }
      send(raw) {
        const m = JSON.parse(raw);
        const reply = (d) => setTimeout(() => this.onmessage?.({ data: JSON.stringify(d) }), 10);
        if (m.op === 1) reply({ op: 2, d: { negotiatedRpcVersion: 1 } });
        if (m.op === 6) {
          const { requestType, requestId } = m.d;
          let responseData = {};
          if (requestType === 'GetInputList') responseData = { inputs: [{ inputName: 'Dofus', inputKind: 'game_capture' }] };
          if (requestType === 'GetSourceScreenshot') { window.__shots++; responseData = { imageData: frames[window.__frame] }; }
          reply({ op: 7, d: { requestId, requestStatus: { result: true }, responseData } });
        }
      }
      close() {}
    }
    window.WebSocket = FakeObs;
  }, { frames, state });
  await page.goto('http://localhost:4173/farm');
  const counts = () => page.getByTestId('farm-count').allInnerTexts();
  const waitShots = async (n) => { const start = await page.evaluate(() => window.__shots); await page.waitForFunction((s) => window.__shots >= s, start + n, { timeout: 90000 }); };
  // OCR prêt et première lecture confirmée (point de départ)
  await page.getByTestId('farm-card').click();
  await page.waitForFunction(() => /chat lu : \d+ lignes/.test(document.querySelector('[data-testid=auto-state]')?.textContent || ''), null, { timeout: 90000 });
  console.log('statut :', await page.getByTestId('auto-state').innerText());
  await waitShots(3);
  console.log('départ (chat-1, déjà affiché) :', await counts());
  await page.evaluate(() => { window.__frame = 1; });
  await waitShots(4);
  console.log('chat-2 (+5 Blé) :', await counts());
  await waitShots(4);
  console.log('chat-2 relu 4 fois de plus :', await counts());
  await page.screenshot({ path: OUT + '/5-ocr-apres-gain.png', fullPage: true });
  await page.evaluate(() => { window.__frame = 2; });
  await waitShots(4);
  console.log('chat-3 (défilement, +3 Frêne) :', await counts());
  console.log('dernière ligne :', await page.getByTestId('last-line').innerText());
  // cadrage : la capture s'affiche, on trace la zone
  await page.getByRole('button', { name: 'Recadrer la zone du chat' }).click();
  const shot = page.getByTestId('shot');
  await shot.waitFor({ timeout: 15000 });
  const b = await shot.boundingBox();
  await page.mouse.move(b.x + b.width * zone.x, b.y + b.height * zone.y);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width * (zone.x + zone.w), b.y + b.height * (zone.y + zone.h), { steps: 5 });
  await page.mouse.up();
  await page.screenshot({ path: OUT + '/6-cadrage-chat.png', fullPage: true });
  await page.getByRole('button', { name: 'Enregistrer le cadre' }).click();
  console.log('zone enregistrée :', await page.evaluate(() => JSON.parse(localStorage.getItem('farm-overlay-v1')).regions));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
