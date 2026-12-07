// Moteur de butin commun (src/lib/loot/) sur les 6 VRAIES captures de fin de combat, dans les deux overlays :
// trois thèmes de fenêtre (violet-gris, bleu nuit, vert sombre), cadre serré, capture OBS plein écran, capture réduite.
// Tableau des captures et de ce qui est attendu : docs/butin-fin-de-combat.md.
//  - theme-vert-equipe-4.png (976 × 704, thème vert sombre) : « 01:41 • 2 », 4 gagnants aux noms verts ; Lance-Stroll
//    la Légende animale de Kwakarticho (poireau), Moul-Romh la Légende de Thanatena (croc), chacun un Reflet onirique ;
//  - obs-songes-reduit.png (1102 × 616, jeu entier réduit, texte de 5 px) : « 01:33 • 2 », 4 gagnants, chacun un Reflet
//    onirique ; Jeanbombeur la Légende animale de Magicrabe (pince orange) ;
//  - songes-equipe-4.png (thème bleu nuit) : Légende de Rykke Errel chez Elenttari, un Reflet onirique ×42 chacun.
// Même OCR que le site (Tesseract.js 5, français, PSM 6), hors ligne.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { createWorker, type Worker } from 'tesseract.js';
import { readPng } from '../../src/masque-chat/png.test-util';
import { crop, findWindow, readCombat, FARM_MODE, MATCH_MIN, SONGES_MODE, type CombatOcr, type IconRef, type Img, type OcrRow } from '../../src/lib/loot';
import { parseLegends, type Legend } from '../../src/overlay/legends';
import { dropsOf, legendItems } from '../../src/overlay/legendDrops';
import { AutoTracker } from '../../src/overlay/tracker';
import { DEFAULTS as SONGES_DEFAULTS, type OverlayState } from '../../src/overlay/model';
import { FarmTracker } from '../../src/farm/tracker';
import { DEFAULTS as FARM_DEFAULTS, type FarmItem, type FarmState } from '../../src/farm/model';
import type { Gain } from '../../src/farm/parse';
import type { OcrEngine } from '../../src/overlay/ocr';
import { encodePng } from './png';

const require = createRequire(import.meta.url);
const LANG_PATH = join(dirname(require.resolve('@tesseract.js-data/fra/package.json')), '4.0.0_best_int');
const DIR = 'tests/fixtures/farm/combat/';
const LEG = 'tests/fixtures/songes/legendes/';

const LEGENDS: Legend[] = parseLegends(JSON.parse(readFileSync(LEG + 'legendes.json', 'utf8')));
const ITEMS = legendItems(LEGENDS);
const iconFile = (url: string) => {
  const id = url.match(/(\d+)\.png$/)![1];
  try { return readPng(`${LEG}${id}.png`); } catch { return readPng(`${DIR}icons/${id}.png`); }
};
const REFS = ITEMS.map((item) => ({ item, icon: iconFile(item.legend.img) }));

const full = readPng(DIR + 'obs-plein-ecran.png');
const reduit = readPng(DIR + 'obs-songes-reduit.png');
const SCREENS: Record<string, Img> = {
  win1: readPng(DIR + 'combat-fin-reel.png'),
  win2: readPng(DIR + 'combat-fin-reel-2.png'),
  obs: full,
  equipe: readPng(DIR + 'songes-equipe-4.png'),
  vert: readPng(DIR + 'theme-vert-equipe-4.png'),
  reduit,
  brun: readPng(DIR + 'theme-brun-equipe-4.png'),
  nuit2: readPng(DIR + 'bleu-nuit-equipe-4b.png'),
  decor: crop(full, { x0: 0, y0: 0, x1: 440, y1: full.height }),
  decorSonges: crop(reduit, { x0: 0, y0: 0, x1: 215, y1: reduit.height }),
};

let worker: Worker;
let ocrMs = 0;
const cache = new Map<string, OcrRow[]>();
const ocr: CombatOcr = {
  rows: async (img) => {
    const k = `${img.width}x${img.height}:` + createHash('sha1').update(img.data).digest('hex');
    if (!cache.has(k)) {
      const t0 = performance.now();
      const { data } = await worker.recognize(encodePng(img), {}, { text: true, blocks: true });
      ocrMs += performance.now() - t0;
      cache.set(k, (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l): OcrRow => ({
        text: l.text, bbox: l.bbox, words: l.words.map((w) => ({ text: w.text, bbox: w.bbox })),
      })))));
    }
    return cache.get(k)!;
  },
};
const engine = { recognize: async () => '' } as unknown as OcrEngine;

beforeAll(async () => {
  worker = await createWorker('fra', 1, { langPath: LANG_PATH, gzip: true, cacheMethod: 'none' });
  await worker.setParameters({ tessedit_pageseg_mode: '6' as never });
}, 60_000);
afterAll(async () => { await worker?.terminate(); });

const legend = (name: string) => ITEMS.find((i) => i.name === name)!;
const drops = (r: Awaited<ReturnType<typeof readCombat>>, chars: string[]) =>
  dropsOf(r as never, chars).map((d) => [d.legend.name, d.mine ? 'moi' : 'groupe', d.row]);

describe('fenêtre retrouvée sans OCR, quel que soit le thème', () => {
  it('les 6 captures : une fenêtre ; le décor seul (plage, chat, interface des Songes) : aucune', () => {
    const t0 = performance.now();
    for (const name of ['win1', 'win2', 'obs', 'equipe', 'vert', 'reduit']) {
      const found = findWindow(SCREENS[name]);
      expect(found, name).not.toBeNull();
      expect(found!.share, name).toBeGreaterThan(0.85);
    }
    const ms = (performance.now() - t0) / 6;
    // la fenêtre de la capture réduite : au milieu, ≈ 640 × 470
    expect(findWindow(reduit)!.box).toMatchObject({ x0: expect.closeTo(220, -1), x1: expect.closeTo(858, -1) });
    for (const b of [{ x0: 0, y0: 0, x1: 215, y1: 616 }, { x0: 862, y0: 0, x1: 1102, y1: 616 }, { x0: 0, y0: 560, x1: 1102, y1: 616 }]) {
      expect(findWindow(crop(reduit, b)), JSON.stringify(b)).toBeNull();
    }
    expect(findWindow(SCREENS.decor)).toBeNull();
    expect(findWindow(crop(full, { x0: 0, y0: 860, x1: full.width, y1: full.height }))).toBeNull();
    console.log(`recherche de la fenêtre sans OCR : ${ms.toFixed(1)} ms par capture`);
  });
});

describe('Songes : drops de légende sur les 6 captures', () => {
  it('thème vert sombre : Kwakarticho chez Lance-Stroll, Thanatena chez Moul-Romh, 4 Reflets, durée 01:41 2', async () => {
    const t0 = performance.now(), ms0 = ocrMs;
    const r = (await readCombat(SCREENS.vert, REFS, ['Lance-Stroll'], ocr, SONGES_MODE))!;
    console.log(`thème vert : ${Math.round(performance.now() - t0)} ms (OCR ${Math.round(ocrMs - ms0)} ms) ; `
      + r.loot.map((l) => `${l.item.name} ${l.score.toFixed(3)} (${l.row})`).join(', ') + ` ; « ${r.key} »`);
    expect(r.rows).toHaveLength(4);
    expect(r.key).toMatch(/^01:41 2 \|/);
    expect(drops(r, ['Lance-Stroll'])).toEqual([
      ['Légende animale de Kwakarticho', 'moi', 'Lance-Stroll'],
      ['Légende de Thanatena', 'groupe', expect.stringMatching(/Moul-Romh$/)],
    ]);
    expect(r.loot.filter((l) => l.item.name === 'Reflet onirique')).toHaveLength(4);
    expect(r.unknown).toEqual([]);
    for (const l of r.loot) expect(l.score).toBeGreaterThanOrEqual(MATCH_MIN);
    // Moul-Romh à moi (nom lu « Moul-Romi » ou « Mout-Romh » selon le réglage : rapproché quand même)
    expect(drops(r, []).map((d) => d[1])).toEqual(['moi', 'moi']);
  }, 60_000);

  it('capture réduite (texte de 5 px) : Magicrabe chez Jeanbombeur, 4 Reflets, rien d\'autre', async () => {
    const t0 = performance.now(), ms0 = ocrMs;
    const r = (await readCombat(reduit, REFS, ['Jeanbombeur'], ocr, SONGES_MODE))!;
    console.log(`capture réduite : ${Math.round(performance.now() - t0)} ms (OCR ${Math.round(ocrMs - ms0)} ms) ; `
      + r.loot.map((l) => `${l.item.name} ${l.score.toFixed(3)} (${l.row})`).join(', ') + ` ; « ${r.key} »`);
    expect(r.rows).toHaveLength(4);
    // durée lue de travers à cette taille (« 01:33 • 2 » → « 01:3x 2… ») mais toujours pareil : l'empreinte reste stable
    expect(r.key).toMatch(/^01:3\d \d+ \|/);
    expect(drops(r, ['Jeanbombeur'])).toEqual([['Légende animale de Magicrabe', 'moi', 'Jeanbombeur']]);
    expect(drops((await readCombat(reduit, REFS, ['Reiminem'], ocr, SONGES_MODE))!, ['Reiminem'])).toEqual([['Légende animale de Magicrabe', 'groupe', expect.stringMatching(/Jeanbombeur$/)]]);
    expect(r.loot.filter((l) => l.item.name === 'Reflet onirique')).toHaveLength(4);
    expect(r.unknown).toEqual([]);
  }, 60_000);

  it('aucune fausse légende : chaque capture ne donne que ses vraies légendes', async () => {
    const expected: Record<string, string[]> = {
      win1: [], win2: [], obs: [],
      equipe: ['Légende de Rykke Errel'],
      vert: ['Légende animale de Kwakarticho', 'Légende de Thanatena'],
      reduit: ['Légende animale de Magicrabe'],
    };
    for (const [name, legends] of Object.entries(expected)) {
      const r = await readCombat(SCREENS[name], REFS, [], ocr, SONGES_MODE);
      expect(r, name).not.toBeNull();
      expect(dropsOf(r!, []).map((d) => d.legend.name).sort(), name).toEqual([...legends].sort());
    }
  }, 120_000);
});

// ---------- parcours complets, comme dans OBS ----------

const songesRead = async (screen: string, _e: OcrEngine, _r: unknown, refs: IconRef<never>[], chars: string[]) =>
  readCombat(SCREENS[screen], refs, chars, ocr, SONGES_MODE);

function songes(chars: string[], over: Partial<OverlayState> = {}) {
  let state: OverlayState = { ...SONGES_DEFAULTS, ...over };
  const found: string[] = [];
  const t = new AutoTracker({
    getState: () => state, onReading: () => {}, read: async () => '',
    getLegends: () => LEGENDS, getChars: () => chars, readCombat: songesRead as never,
    loadIcon: async (url) => iconFile(url), iconCache: new Map(),
    onDrops: (d, fight) => { state = { ...state, lastFight: fight }; found.push(...d.map((x) => `${x.legend.name}/${x.mine ? 'moi' : 'groupe'}`)); },
  });
  let at = 1000;
  const see = async (...s: string[]) => { for (const x of s) await t.feed(x, engine, (at += 1500)); };
  return { t, see, found, state: () => state };
}

const farmItem = (id: number, name: string, iconId: number): FarmItem =>
  ({ id, name, level: 1, img: `https://api.dofusdb.fr/img/items/${iconId}.png`, cat: 'res', count: 0, goal: 0, lastGain: null }) as FarmItem;
const REFLET = farmItem(32079, 'Reflet onirique', 164149);
const KWAK = farmItem(20964, 'Légende animale de Kwakarticho', 164630);
const FRAGMENT = farmItem(26870, "Fragment d'anomalie", 176051);
const BLE = farmItem(289, 'Blé', 34009);

function farm(items: FarmItem[], chars: string[]) {
  let state: FarmState = { ...FARM_DEFAULTS, items: items.map((i) => ({ ...i })) };
  const counted: string[] = [];
  const t = new FarmTracker({
    getState: () => state, getChars: () => chars,
    readCombat: async (screen, _e, _r, refs, c) => readCombat(SCREENS[screen], refs, c, ocr, FARM_MODE),
    loadIcon: async (url) => iconFile(url),
    onGains: (gains: Gain<FarmItem>[], fight?: string) => {
      counted.push(...gains.map((g) => `${g.qty}×${g.item.name}`));
      state = { ...state, lastFight: fight ?? state.lastFight,
        items: state.items.map((i) => ({ ...i, count: i.count + gains.filter((g) => g.item.id === i.id).reduce((n, g) => n + g.qty, 0) })) };
    },
  });
  let at = 1000;
  const see = async (...s: string[]) => { for (const x of s) await t.feed(x, engine, (at += 2000)); };
  return { t, see, counted, count: (id: number) => state.items.find((i) => i.id === id)!.count };
}

describe('Songes, parcours complet : une seule fois par combat sur chaque capture', () => {
  it.each([
    ['equipe', ['Elenttari'], ['Légende de Rykke Errel/moi']],
    ['equipe', ['Ne-oxx'], ['Légende de Rykke Errel/groupe']],
    ['vert', ['Lance-Stroll', 'Moul-Romh'], ['Légende animale de Kwakarticho/moi', 'Légende de Thanatena/moi']],
    ['vert', ['Drakyria'], ['Légende animale de Kwakarticho/groupe', 'Légende de Thanatena/groupe']],
    ['reduit', ['Jeanbombeur'], ['Légende animale de Magicrabe/moi']],
    ['reduit', ['Psartouffe'], ['Légende animale de Magicrabe/groupe']],
    ['win1', ['Tyrana'], []], ['win2', ['Tyrana'], []], ['obs', ['Tyrana'], []],
  ])('%s avec %j : %j', async (screen, chars, expected) => {
    const decor = screen === 'reduit' ? 'decorSonges' : 'decor';
    const s = songes(chars);
    await s.see(decor, screen, screen, screen, screen, decor, decor, screen, screen);
    expect(s.found.sort()).toEqual([...expected].sort());
  }, 60_000);
});

describe('Farm, parcours complet sur les nouvelles captures (Reflet onirique suivi)', () => {
  // Le nombre dessiné sur le nuage (« 42 ») est gris sur un nuage blanc, 5 px de haut : illisible par l'OCR. Il n'est
  // jamais lu de travers (pas de fausse quantité) : chaque nuage compte 1.
  it('thème bleu nuit : un Reflet par perso à moi, une seule fois tant que la fenêtre reste ouverte', async () => {
    const f = farm([REFLET, BLE], ['Elenttari', 'Cheops']);
    await f.see('decor', 'equipe', 'equipe', 'equipe', 'decor', 'decor', 'equipe', 'equipe');
    expect(f.counted).toEqual(['1×Reflet onirique', '1×Reflet onirique']);
    expect(f.count(REFLET.id)).toBe(2);
    expect(f.count(BLE.id)).toBe(0);
  }, 60_000);

  it('thème vert : Reflets des 4 persos, et la légende suivie comme un item (Kwakarticho chez Lance-Stroll)', async () => {
    const f = farm([REFLET, KWAK, FRAGMENT], ['Lance-Stroll', 'Moul-Romh', 'Drakyria', 'Adralys']);
    await f.see('decor', 'vert', 'vert', 'vert', 'decor', 'decor', 'vert');
    expect(f.count(REFLET.id)).toBe(4);
    expect(f.count(KWAK.id)).toBe(1);
    expect(f.count(FRAGMENT.id)).toBe(0);
  }, 60_000);

  it('capture réduite : le Reflet de Jeanbombeur seul (perso à moi), une fois', async () => {
    const f = farm([REFLET], ['Jeanbombeur']);
    await f.see('decorSonges', 'reduit', 'reduit', 'reduit', 'decorSonges', 'decorSonges', 'reduit');
    expect(f.counted).toEqual(['1×Reflet onirique']);
  }, 60_000);

  it('puis les 6 captures à la suite (fenêtre fermée entre chaque) : chaque combat compté une fois', async () => {
    const f = farm([REFLET, FRAGMENT], ['Tyrana', 'Elenttari', 'Lance-Stroll', 'Jeanbombeur']);
    await f.see('decor', 'win1', 'win1', 'decor', 'decor', 'win2', 'win2', 'decor', 'decor', 'obs', 'obs',
      'decor', 'decor', 'equipe', 'equipe', 'decor', 'decor', 'vert', 'vert', 'decorSonges', 'decorSonges', 'reduit', 'reduit');
    expect(f.count(FRAGMENT.id)).toBe(3);
    expect(f.count(REFLET.id)).toBe(3);
  }, 120_000);
});

describe('VRAIES captures 7 et 8 : thème brun (Fallanster) et bleu nuit (Kwakarticho)', () => {
  it('brun « 23:24 • 8 » : Légende de Fallanster chez Triple-Filtre, 4 Reflets, rien d\'autre comme légende', async () => {
    const r = (await readCombat(SCREENS.brun, REFS, ['Triple-Filtre'], ocr, SONGES_MODE))!;
    expect(r.rows).toHaveLength(4);
    expect(r.key).toMatch(/^23:24 8 \|/);
    expect(drops(r, ['Triple-Filtre'])).toEqual([['Légende de Fallanster', 'moi', expect.stringMatching(/Triple-Filtre$/)]]);
    const g = (await readCombat(SCREENS.brun, REFS, ['Shibukkai'], ocr, SONGES_MODE))!;
    expect(drops(g, ['Shibukkai']).map((d) => d.slice(0, 2))).toEqual([['Légende de Fallanster', 'groupe']]);
    expect(r.loot.filter((l) => l.item.name === 'Reflet onirique')).toHaveLength(4);
  }, 60_000);

  it('bleu nuit « 03:42 • 4 » : Légende animale de Kwakarticho chez Man-ditrix', async () => {
    const r = (await readCombat(SCREENS.nuit2, REFS, ['Man-ditrix'], ocr, SONGES_MODE))!;
    expect(r.rows).toHaveLength(4);
    expect(r.key).toMatch(/^03:42 4 \|/);
    expect(drops(r, ['Man-ditrix'])).toEqual([['Légende animale de Kwakarticho', 'moi', expect.stringMatching(/Man-ditrix$/)]]);
  }, 60_000);

  it('suivi Songes : les 8 vraies captures à la suite, chaque légende une seule fois', async () => {
    const s = songes(['Elenttari', 'Lance-Stroll', 'Moul-Romh', 'Jeanbombeur', 'Triple-Filtre', 'Man-ditrix']);
    await s.see('decor', 'win1', 'win1', 'decor', 'decor', 'equipe', 'equipe', 'equipe', 'decor', 'decor', 'vert', 'vert',
      'decor', 'decor', 'brun', 'brun', 'brun', 'decor', 'decor', 'nuit2', 'nuit2');
    expect([...s.found].sort()).toEqual(['Légende animale de Kwakarticho/moi', 'Légende animale de Kwakarticho/moi', 'Légende de Fallanster/moi',
      'Légende de Rykke Errel/moi', 'Légende de Thanatena/moi']);
  }, 120_000);
});
