// Parcours complet du Farm avec les VRAIES captures envoyées par le streamer, comme dans OBS :
// capture → suivi (FarmTracker) → lecture de la fin de combat (vrai OCR Tesseract, hors ligne) → un comptage par
// combat → gains (onGains) → compteur. Seule la capture d'écran par OBS et le chargement des icônes sont simulés.
//  - obs-plein-ecran.png : capture OBS 1919 × 1076 (décor, chat, sorts, fenêtre « Combat terminé » 01:36 • 10, 1 Fragment)
//  - combat-fin-reel.png : la fenêtre seule (03:51 • 20, 1 Fragment)
//  - combat-fin-reel-2.png : la fenêtre seule (01:33 • 11, 1 Fragment + une icône turquoise non suivie)
// Les trois combats ont la même expérience (2 989 979) : seule la durée et les tours les distinguent.
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { createWorker, type Worker } from 'tesseract.js';
import { readPng } from '../../src/masque-chat/png.test-util';
import { crop, readCombat, type CombatOcr, type Img, type OcrRow } from '../../src/farm/loot';
import { FarmTracker, type CombatRead } from '../../src/farm/tracker';
import { DEFAULTS, type FarmItem, type FarmState } from '../../src/farm/model';
import type { Gain } from '../../src/farm/parse';
import type { OcrEngine } from '../../src/overlay/ocr';
import { encodePng } from './png';

const require = createRequire(import.meta.url);
const LANG_PATH = join(dirname(require.resolve('@tesseract.js-data/fra/package.json')), '4.0.0_best_int');
const DIR = 'tests/fixtures/farm/combat/';

/** Ce que « voit » OBS à chaque passage : une vraie capture, ou le jeu sans fenêtre (le décor de la capture OBS). */
const full = readPng(DIR + 'obs-plein-ecran.png');
const SCREENS: Record<string, Img> = {
  obs: full,
  decor: crop(full, { x0: 0, y0: 0, x1: 440, y1: full.height }),   // le jeu, fenêtre fermée
  win1: readPng(DIR + 'combat-fin-reel.png'),
  win2: readPng(DIR + 'combat-fin-reel-2.png'),
};
const item = (id: number, name: string, iconId: number): FarmItem =>
  ({ id, name, level: 1, img: `https://api.dofusdb.fr/img/items/${iconId}.png`, cat: 'res', count: 0, goal: 0, lastGain: null }) as FarmItem;
const FRAGMENT = item(26870, "Fragment d'anomalie", 176051);
const LAINE = item(384, 'Laine de Bouftou', 57056);   // la ressource témoin la plus ressemblante (blanche)
const BLE = item(289, 'Blé', 34009);

let worker: Worker;
const cache = new Map<string, OcrRow[]>();
const ocr: CombatOcr = {
  rows: async (img) => {
    const k = `${img.width}x${img.height}:` + createHash('sha1').update(img.data).digest('hex');
    if (!cache.has(k)) {
      const { data } = await worker.recognize(encodePng(img), {}, { text: true, blocks: true });
      cache.set(k, (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l): OcrRow => ({
        text: l.text, bbox: l.bbox, words: l.words.map((w) => ({ text: w.text, bbox: w.bbox })),
      })))));
    }
    return cache.get(k)!;
  },
};
/** Même lecture que le site (combatReader), la capture découpée selon la zone (fractions de la capture). */
const realRead: CombatRead = async (screen, _engine, region, refs, chars) => {
  const img = SCREENS[screen];
  const zone = crop(img, { x0: Math.round(region.x * img.width), y0: Math.round(region.y * img.height),
    x1: Math.round((region.x + region.w) * img.width), y1: Math.round((region.y + region.h) * img.height) });
  return readCombat(zone, refs, chars, ocr);
};
const engine = {} as OcrEngine;

/** Un overlay Farm qui suit `items`, avec les persos de Mon overlay ; compte comme l'overlay (count += qty). */
function farm(items: FarmItem[], over: Partial<FarmState> = {}, chars = ['Tyrana']) {
  let state: FarmState = { ...DEFAULTS, items: items.map((i) => ({ ...i })), ...over };
  const counted: string[] = [];
  const t = new FarmTracker({
    getState: () => state, getChars: () => chars, readCombat: realRead,
    loadIcon: async (url) => readPng(`${DIR}icons/${url.match(/(\d+)\.png$/)![1]}.png`),
    onGains: (gains: Gain<FarmItem>[], fight?: string) => {
      counted.push(...gains.map((g) => `${g.qty}×${g.item.name}`));
      state = { ...state, lastFight: fight ?? state.lastFight,
        items: state.items.map((i) => ({ ...i, count: i.count + gains.filter((g) => g.item.id === i.id).reduce((n, g) => n + g.qty, 0) })) };
    },
  });
  let at = 1000;
  const see = async (...screens: string[]) => { for (const s of screens) await t.feed(s, engine, (at += 2000)); };
  const count = (id: number) => state.items.find((i) => i.id === id)!.count;
  return { t, see, count, counted, state: () => state };
}

beforeAll(async () => {
  worker = await createWorker('fra', 1, { langPath: LANG_PATH, gzip: true, cacheMethod: 'none' });
  await worker.setParameters({ tessedit_pageseg_mode: '6' as never });
}, 60_000);
afterAll(async () => { await worker?.terminate(); });

describe('Farm, parcours complet sur les vraies captures', () => {
  it('capture OBS plein écran, rien de cadré : +1 Fragment, une seule fois tant que la fenêtre reste ouverte', async () => {
    const f = farm([FRAGMENT, BLE]);
    await f.see('decor');                         // icônes chargées, pas de fenêtre
    await f.see('obs', 'obs', 'obs', 'obs');      // la fenêtre reste ouverte 8 s
    expect(f.counted).toEqual(["1×Fragment d'anomalie"]);
    expect(f.count(FRAGMENT.id)).toBe(1);
    expect(f.count(BLE.id)).toBe(0);
    expect(f.t.snapshot().gainAt).toBeGreaterThan(0);   // le Multi bascule sur le Farm
  }, 60_000);

  it('les 3 vrais combats à la suite (fenêtre fermée entre chaque) : 3 Fragments, même avec la même expérience', async () => {
    const f = farm([FRAGMENT]);
    await f.see('decor', 'obs', 'obs', 'decor', 'decor', 'win1', 'win1', 'win1', 'decor', 'decor', 'win2', 'win2');
    expect(f.counted).toEqual(["1×Fragment d'anomalie", "1×Fragment d'anomalie", "1×Fragment d'anomalie"]);
    expect(f.count(FRAGMENT.id)).toBe(3);
  }, 60_000);

  it('fenêtre fermée puis rouverte sur le même combat, ou source OBS rechargée : pas de double comptage', async () => {
    const f = farm([FRAGMENT]);
    await f.see('decor', 'obs', 'obs', 'decor', 'decor', 'obs', 'obs');
    expect(f.count(FRAGMENT.id)).toBe(1);
    // rechargement de la source : nouvel overlay, mais l'empreinte du dernier combat est gardée dans l'état
    const g = farm([FRAGMENT], { lastFight: f.state().lastFight });
    await g.see('decor', 'obs', 'obs');
    expect(g.count(FRAGMENT.id)).toBe(0);
  }, 60_000);

  it('Fragment non suivi : rien, même avec la Laine de Bouftou (blanche) et le Blé suivis', async () => {
    const f = farm([LAINE, BLE]);
    await f.see('decor', 'obs', 'obs', 'decor', 'decor', 'win2', 'win2');
    expect(f.counted).toEqual([]);
  }, 60_000);

  it("persos de Mon overlay sans Tyrana : le butin d'un autre joueur ne compte pas", async () => {
    const f = farm([FRAGMENT], {}, ['Ombre-Lunaire']);
    await f.see('decor', 'obs', 'obs');
    expect(f.counted).toEqual([]);
  }, 60_000);

  it('cadre large posé dans le panneau (débord sur le décor) : compte aussi', async () => {
    const f = farm([FRAGMENT], { combat: { x: 0.2, y: 0.02, w: 0.66, h: 0.82 } });
    await f.see('decor', 'obs', 'obs');
    expect(f.count(FRAGMENT.id)).toBe(1);
  }, 60_000);

  it('comptage auto décoché : rien', async () => {
    const f = farm([FRAGMENT], { autoCount: false });
    await f.see('decor', 'obs', 'obs');
    expect(f.counted).toEqual([]);
  }, 60_000);
});
