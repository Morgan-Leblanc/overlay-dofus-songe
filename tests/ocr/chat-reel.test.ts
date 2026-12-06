// OCR de la VRAIE capture du chat de Dofus 3 (src/masque-chat/fixtures/dofus3-chat-reel.png : Commerce, Alliance, infos).
// Même moteur que le site (Tesseract.js 5, français, PSM 6), mais en Node et hors ligne : les données de langue viennent
// du paquet @tesseract.js-data/fra (node_modules, ~7 Mo), rien n'est téléchargé pendant le test.
// Le site lit une capture d'OBS prétraitée au canvas (forge/ocr.ts : cut) ; ici l'image brute, ce qui suffit à lire le texte.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { createWorker, type Worker } from 'tesseract.js';
import { gainsIn, infoMask } from '../../src/farm/parse';
import { ITEMS } from '../../src/farm/fixtures';
import type { Named } from '../../src/farm/match';

const require = createRequire(import.meta.url);
const LANG_PATH = join(dirname(require.resolve('@tesseract.js-data/fra/package.json')), '4.0.0_best_int');
const CAPTURE = 'src/masque-chat/fixtures/dofus3-chat-reel.png';

let worker: Worker;
let lines: string[];

beforeAll(async () => {
  worker = await createWorker('fra', 1, { langPath: LANG_PATH, gzip: true, cacheMethod: 'none' });
  await worker.setParameters({ tessedit_pageseg_mode: '6' as never });
  const { data } = await worker.recognize(readFileSync(CAPTURE));
  lines = data.text.split('\n').map((l) => l.trim()).filter(Boolean);
}, 60_000);

afterAll(async () => { await worker?.terminate(); });

/** Des objets dont le nom apparaît vraiment dans la capture, en plus des items de test du farm. */
const PIEGES: Named[] = [
  { id: 1, name: 'Dofus Pourpre' },
  { id: 2, name: 'Dofus des Glaces' },
  { id: 3, name: "Ardeur d'Oto Mustam" },
];
const items = [...ITEMS, ...PIEGES];
const all = () => new Set(lines.map((_, i) => i));

describe('OCR de la vraie capture Dofus 3', () => {
  it('lit les canaux et les infos système', () => {
    const text = lines.join('\n');
    expect(text).toMatch(/Commerce/);
    expect(text).toMatch(/\(Alliance\) Cabalex/);
    expect(text).toMatch(/Dofus Pourpre équipé/);
    expect(text).toMatch(/Dofus des Glaces équipé/);
    expect(text).toMatch(/Vous connaissez une nouvelle attitude/);
    expect(text).toMatch(/\[09:4[78]\]/);
  });

  it('les lignes de joueurs (Commerce, Alliance) sont écartées, les infos système gardées', () => {
    const mask = infoMask(lines);
    lines.forEach((l, i) => {
      if (/\((Alliance|Commerce)\)/.test(l)) expect(mask[i], l).toBe(false);
      if (/équipé\.?$/.test(l)) expect(mask[i], l).toBe(true);
    });
  });

  it('le farm ne compte aucun gain : pas de faux positif', () => {
    expect(gainsIn(lines, all(), items)).toEqual([]);
  });

  it('témoin : une vraie ligne de gain ajoutée au même chat est bien comptée', () => {
    const withGain = [...lines, '[09:49] Vous avez obtenu 2 Dofus Pourpre.'];
    const gains = gainsIn(withGain, new Set(withGain.map((_, i) => i)), items);
    expect(gains).toHaveLength(1);
    expect(gains[0]).toMatchObject({ item: { id: 1 }, qty: 2 });
  });
});
