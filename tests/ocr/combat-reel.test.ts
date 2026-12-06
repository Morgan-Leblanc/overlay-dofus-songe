// Butin de VRAIES fenêtres de fin de combat de Dofus 3 (tests/fixtures/farm/combat/combat-fin-reel.png, 792 × 564,
// la zone que le streamer cadre) : « Combat terminé », un gagnant « Tyrana » (niv. 76, 2 989 979 XP, 0 kamas) et, dans
// la colonne Butin, une seule petite icône : un Fragment d'anomalie (DofusDB 26870, icône 176051), quantité 1.
// Même moteur que le site (Tesseract.js 5, français, PSM 6), hors ligne, comme chat-reel.test.ts.
// Les icônes DofusDB (128 px) sont dans tests/fixtures/farm/combat/icons/ : le fragment et des ressources témoins.
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { createWorker, type Worker } from 'tesseract.js';
import { readPng } from '../../src/masque-chat/png.test-util';
import { CombatFollower, crop, findIcons, readCombat, windowBox, MATCH_MIN, type CombatOcr, type Img, type IconRef, type OcrRow } from '../../src/farm/loot';
import type { Named } from '../../src/farm/match';
import { encodePng } from './png';

const require = createRequire(import.meta.url);
const LANG_PATH = join(dirname(require.resolve('@tesseract.js-data/fra/package.json')), '4.0.0_best_int');
const DIR = 'tests/fixtures/farm/combat/';

const FRAGMENT: Named = { id: 26870, name: "Fragment d'anomalie" };
const icon = (iconId: number) => readPng(`${DIR}icons/${iconId}.png`);
/** Ressources témoins : couleurs et silhouettes variées, dont des pierres (Fragment de Pierre Polie) et du blanc (Laine). */
const NEGATIVES: IconRef[] = [
  [289, 'Blé', 34009], [303, 'Bois de Frêne', 38017], [421, 'Ortie', 36642], [384, 'Laine de Bouftou', 57056],
  [414, 'Plume du Kwak de Glace', 53112], [2304, 'Fragment de Pierre Polie', 51454], [2305, 'Fragment de Pierre Pointue', 51455],
  [308, 'Coquille de Dragoeuf Calcaire', 111021], [441, 'Cuivre', 39108], [519, 'Poudre de Perlinpainpain', 48002], [11143, 'Grain de Sel', 24833],
].map(([id, name, iconId]) => ({ item: { id: id as number, name: name as string }, icon: icon(iconId as number) }));
const FRAG_REF: IconRef = { item: FRAGMENT, icon: icon(176051) };

let worker: Worker;
let ocrMs = 0;
const cache = new Map<string, unknown>();
const hash = (img: Img) => createHash('sha1').update(img.data).digest('hex');

/** OCR comme sur le site (lignes et mots avec leur position) ; une même image n'est lue qu'une fois par fichier de test. */
const ocr: CombatOcr = {
  rows: async (img) => {
    const k = 'r' + hash(img);
    if (!cache.has(k)) {
      const t0 = performance.now();
      const { data } = await worker.recognize(encodePng(img), {}, { text: true, blocks: true });
      ocrMs += performance.now() - t0;
      cache.set(k, (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.map((l): OcrRow => ({
        text: l.text, bbox: l.bbox, words: l.words.map((w) => ({ text: w.text, bbox: w.bbox })),
      })))));
    }
    return cache.get(k) as OcrRow[];
  },
};

const win = readPng(DIR + 'combat-fin-reel.png');
/**
 * Deuxième vraie capture (792 × 562) : même Tyrana, même expérience (2 989 979), mais « 01:33 • 11 » ; deux objets :
 * le Fragment d'anomalie, puis une icône turquoise (loupe ou anneau) dans une case encadrée, plus claire (objet rare,
 * non identifié sur DofusDB), pas de nombre.
 */
const win2 = readPng(DIR + 'combat-fin-reel-2.png');

/**
 * La même capture avec un « 3 » (gras, 7 × 7 px comme le texte de la fenêtre, contour sombre) dans le coin bas-droit
 * de la case de l'icône (case : x 540-564, y 156-180), à cheval sur le dessin de l'objet.
 */
function withBadge(): Img {
  const G = ['.#####.', '##...##', '.....##', '..####.', '.....##', '##...##', '.#####.'];
  const data = new Uint8ClampedArray(win.data);
  const ox = 556, oy = 172;
  const on = (x: number, y: number) => G[y]?.[x] === '#';
  for (let y = -1; y <= 7; y++) for (let x = -1; x <= 7; x++) {
    const o = ((oy + y) * win.width + ox + x) * 4;
    let near = false;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (on(x + i, y + j)) near = true;
    if (on(x, y)) data[o] = data[o + 1] = data[o + 2] = 250;
    else if (near) { data[o] = 30; data[o + 1] = 25; data[o + 2] = 40; }
  }
  return { width: win.width, height: win.height, data };
}

beforeAll(async () => {
  worker = await createWorker('fra', 1, { langPath: LANG_PATH, gzip: true, cacheMethod: 'none' });
  await worker.setParameters({ tessedit_pageseg_mode: '6' as never });
}, 60_000);

afterAll(async () => { await worker?.terminate(); });

describe('fenêtre de fin de combat réelle', () => {
  it('reconnaît la fenêtre, la ligne de Tyrana et le Fragment d\'anomalie (quantité 1) quand il est suivi', async () => {
    const t0 = performance.now();
    const r = await readCombat(win, [FRAG_REF, ...NEGATIVES], ['Tyrana'], ocr);
    const ms = performance.now() - t0;
    expect(r).not.toBeNull();
    expect(r!.rows.map((x) => x.name)).toEqual(['Tyrana']);   // les perdants (monstres) ne sont pas dans la bande
    expect(r!.picked.map((x) => x.char)).toEqual(['Tyrana']);
    expect(r!.loot).toHaveLength(1);
    expect(r!.loot[0]).toMatchObject({ item: { id: 26870 }, qty: 1, row: 'Tyrana' });
    expect(r!.loot[0].score).toBeGreaterThan(0.9);
    expect(r!.unknown).toEqual([]);
    expect(r!.key).toMatch(/26870x1$/);
    console.log(`lecture complète : ${Math.round(ms)} ms (dont OCR ${Math.round(ocrMs)} ms), score ${r!.loot[0].score.toFixed(3)}`);
  });

  it('sans personnage réglé : la seule ligne des gagnants est prise', async () => {
    const r = await readCombat(win, [FRAG_REF], [], ocr);
    expect(r!.picked.map((x) => x.name)).toEqual(['Tyrana']);
    expect(r!.loot.map((l) => [l.item.id, l.qty])).toEqual([[26870, 1]]);
  });

  it('personnages réglés mais absents des gagnants (ou nom à peine ressemblant) : rien', async () => {
    const r = await readCombat(win, [FRAG_REF], ['Percimol', 'Tyrion-Lannister'], ocr);
    expect(r!.picked).toEqual([]);
    expect(r!.loot).toEqual([]);
  });

  it('Fragment non suivi : rien, même avec d\'autres ressources suivies (pierres, laine blanche…)', async () => {
    const all = await readCombat(win, NEGATIVES, ['Tyrana'], ocr);
    expect(all!.loot).toEqual([]);
    expect(all!.unknown).toHaveLength(1);
    // chaque ressource témoin seule (pas de concurrent : seul le seuil protège)
    const scores: string[] = [];
    for (const neg of NEGATIVES) {
      const r = await readCombat(win, [neg], ['Tyrana'], ocr);
      expect(r!.loot, neg.item.name).toEqual([]);
      scores.push(`${neg.item.name} ${r!.unknown[0].score.toFixed(3)}`);
      expect(r!.unknown[0].score, neg.item.name).toBeLessThan(MATCH_MIN);
    }
    console.log('témoins (seuls) : ' + scores.join(', '));
    expect(await readCombat(win, [], ['Tyrana'], ocr)).toMatchObject({ loot: [] });
  });

  it('une seule fois par combat sur des captures successives', async () => {
    const fights = new CombatFollower();
    const counted: number[] = [];
    const tick = async (shown: boolean) => {
      const r = shown ? await readCombat(win, [FRAG_REF], ['Tyrana'], ocr) : null;
      const f = fights.push(r);
      if (f) counted.push(...f.loot.map((l) => l.qty));
    };
    for (let i = 0; i < 5; i++) await tick(true);    // fenêtre ouverte 5 captures de suite
    await tick(false); await tick(false);           // fermée…
    await tick(true); await tick(true);             // …puis rouverte : même combat
    expect(counted).toEqual([1]);
  });

  it('variante synthétique : un « 3 » dessiné sur l\'icône donne une quantité de 3', async () => {
    const img = withBadge();
    expect(findIcons(img, { x0: 524, y0: 153, x1: 790, y1: 185 }, 29)).toHaveLength(1);   // l'icône et son nombre : une seule icône
    const r = await readCombat(img, [FRAG_REF, ...NEGATIVES], ['Tyrana'], ocr);
    expect(r!.loot.map((l) => [l.item.id, l.qty])).toEqual([[26870, 3]]);
    expect(r!.loot[0].score).toBeGreaterThan(0.9);
    console.log(`avec le « 3 » : score ${r!.loot[0].score.toFixed(3)}`);
    // sans les items suivis concurrents, la laine (blanche) reste sous le seuil malgré la case cachée par le nombre
    expect((await readCombat(img, NEGATIVES, ['Tyrana'], ocr))!.loot).toEqual([]);
  });

  it('capture 2 : +1 Fragment, l\'autre icône (case encadrée, non suivie) ignorée', async () => {
    const r = await readCombat(win2, [FRAG_REF, ...NEGATIVES], ['Tyrana'], ocr);
    expect(r!.picked.map((x) => x.char)).toEqual(['Tyrana']);
    expect(r!.loot.map((l) => [l.item.id, l.qty])).toEqual([[26870, 1]]);
    expect(r!.unknown).toHaveLength(1);
    expect(r!.unknown[0].score).toBeLessThan(MATCH_MIN);
    console.log(`capture 2 : fragment ${r!.loot[0].score.toFixed(3)}, autre icône ${r!.unknown[0].score.toFixed(3)}, empreinte « ${r!.key} »`);
  });

  it('captures 1 puis 2 (même expérience, fenêtre fermée entre les deux) : 2 Fragments ; la 2 sur plusieurs captures : 1 seul comptage', async () => {
    const fights = new CombatFollower();
    let total = 0;
    const tick = async (img: Img | null) => {
      const f = fights.push(img ? await readCombat(img, [FRAG_REF], ['Tyrana'], ocr) : null);
      if (f) total += f.loot.reduce((t, l) => t + l.qty, 0);
    };
    for (let i = 0; i < 3; i++) await tick(win);
    await tick(null); await tick(null);
    for (let i = 0; i < 6; i++) await tick(win2);
    expect(total).toBe(2);
    const r1 = await readCombat(win, [FRAG_REF], ['Tyrana'], ocr), r2 = await readCombat(win2, [FRAG_REF], ['Tyrana'], ocr);
    // même expérience (2 989 979) : seules la durée et les tours les distinguent
    expect(r1!.key.split(' | ')[0]).toBe('03:51 20');
    expect(r2!.key.split(' | ')[0]).toBe('01:33 11');
    expect(r1!.picked[0].digits).toMatch(/979$/);
    expect(r2!.picked[0].digits).toMatch(/979$/);
  });

  // Vraie capture OBS plein écran (1919 × 1076) : la carte du jeu, le chat, les sorts… et la fenêtre au milieu.
  // Le streamer peut cadrer serré, cadrer large (débord sur le décor) ou ne rien cadrer du tout.
  it('capture OBS plein écran : fenêtre retrouvée et Fragment compté, cadre serré, large ou absent', async () => {
    const full = readPng(DIR + 'obs-plein-ecran.png');
    const frames = { serré: { x0: 448, y0: 30, x1: 1573, y1: 842 }, large: { x0: 380, y0: 20, x1: 1650, y1: 900 }, rien: { x0: 0, y0: 0, x1: full.width, y1: full.height } };
    for (const [name, b] of Object.entries(frames)) {
      const zone = crop(full, b);
      expect(windowBox(zone), name).not.toBeNull();
      const r = await readCombat(zone, [FRAG_REF, ...NEGATIVES], ['Tyrana'], ocr);
      expect(r?.loot.map((l) => [l.item.id, l.qty]), name).toEqual([[FRAGMENT.id, 1]]);
      expect(r!.loot[0].score, name).toBeGreaterThanOrEqual(MATCH_MIN);
      expect(r!.key, name).toMatch(/^01:36 10 \|/);
    }
  }, 60_000);

  it('capture OBS sans fenêtre de fin de combat : rien (pas de fausse fenêtre dans le décor)', async () => {
    const full = readPng(DIR + 'obs-plein-ecran.png');
    // le décor seul : la moitié gauche (plage) et le bas (chat, sorts), sans la fenêtre
    expect(windowBox(crop(full, { x0: 0, y0: 0, x1: 440, y1: full.height }))).toBeNull();
    expect(windowBox(crop(full, { x0: 0, y0: 860, x1: full.width, y1: full.height }))).toBeNull();
  });
});
