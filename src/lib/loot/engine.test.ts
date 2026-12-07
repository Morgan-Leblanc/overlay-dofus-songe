// Fonctions pures du butin de fin de combat, sur les vraies captures (tests/fixtures/farm/combat/combat-fin-reel*.png) et
// les icônes DofusDB (tests/fixtures/farm/combat/icons/). La lecture complète avec le vrai OCR est dans
// tests/ocr/combat-reel.test.ts.
import { readPng } from '../../masque-chat/png.test-util';
import {
  CombatFollower, dropBlobs, findIcons, framedSlot, findLayout, matchIcon, parseQty, pickRows, sameFight, findWindow, textFloor, winnerRows,
  parseStamp, MATCH_MIN, type CombatReading, type IconRef, type OcrRow,
  refSig, refColor, hueGap, HUE_SKIP, crop,
} from '.';

const DIR = 'tests/fixtures/farm/combat/';
const win = readPng(DIR + 'combat-fin-reel.png');
const ref = (id: number, name: string, iconId: number): IconRef => ({ item: { id, name }, icon: readPng(`${DIR}icons/${iconId}.png`) });
const FRAGMENT = ref(26870, "Fragment d'anomalie", 176051);
const LAINE = ref(384, 'Laine de Bouftou', 57056);
const PIERRE = ref(2304, 'Fragment de Pierre Polie', 51454);
const BLE = ref(289, 'Blé', 34009);
/** Case « Butin » de la ligne de Tyrana (pixels de la capture). */
const CELL = { x0: 524, y0: 153, x1: 790, y1: 185 };

describe('fenêtre de fin de combat : pixels', () => {
  it('recherche de la fenêtre sans OCR : la fenêtre passe, une image du chat non', () => {
    const found = findWindow(win)!;
    expect(found.share).toBeGreaterThan(0.9);
    expect(found.box).toMatchObject({ x0: 0, x1: 792, y1: 564 });
    expect(findWindow(readPng('tests/fixtures/farm/chat-1.png'))).toBeNull();
  });

  it('trois thèmes de fenêtre (violet-gris, bleu nuit, vert sombre) : couleur du fond et seuil de lecture adaptés', () => {
    const cases: [string, number, number][] = [['combat-fin-reel.png', 170, 170], ['songes-equipe-4.png', 110, 130], ['theme-vert-equipe-4.png', 95, 100]];
    for (const [file, lo, hi] of cases) {
      const img = readPng(DIR + file), found = findWindow(img)!;
      expect(found, file).not.toBeNull();
      expect(found.box.x1 - found.box.x0, file).toBeGreaterThan(img.width * 0.9);
      const floor = textFloor(crop(img, found.box), found.color);
      expect(floor, file).toBeGreaterThanOrEqual(lo);
      expect(floor, file).toBeLessThanOrEqual(hi);
    }
  });

  it('une seule icône dans la case Butin de Tyrana (pas le bord de la fenêtre ni la ligne)', () => {
    const boxes = findIcons(win, CELL, 29);
    expect(boxes).toHaveLength(1);
    const [b] = boxes;
    expect(b.x0).toBeGreaterThanOrEqual(540); expect(b.x1).toBeLessThanOrEqual(566);
    expect(b.y0).toBeGreaterThanOrEqual(156); expect(b.y1).toBeLessThanOrEqual(181);
  });

  it('icône reconnue : Fragment d’anomalie, nettement devant les autres items suivis', () => {
    const [box] = findIcons(win, CELL, 29);
    const m = matchIcon(win, box, [BLE, LAINE, PIERRE, FRAGMENT]);
    expect(m.item?.id).toBe(26870);
    expect(m.score).toBeGreaterThan(0.9);
    expect(m.score - m.second).toBeGreaterThan(0.15);
  });

  it('Fragment non suivi : aucun autre item ne prend sa place (pas de faux positif)', () => {
    const [box] = findIcons(win, CELL, 29);
    expect(matchIcon(win, box, [BLE, LAINE, PIERRE]).item).toBeNull();
    for (const r of [BLE, LAINE, PIERRE]) {
      const m = matchIcon(win, box, [r]);
      expect(m.item, r.item.name).toBeNull();
      expect(m.score, r.item.name).toBeLessThan(MATCH_MIN);
    }
  });

  it('deuxième capture : deux icônes dans la case Butin, la seconde dans une case encadrée (objet rare)', () => {
    const win2 = readPng(DIR + 'combat-fin-reel-2.png');
    const boxes = findIcons(win2, { x0: 522, y0: 150, x1: 790, y1: 182 }, 29);
    expect(boxes).toHaveLength(2);
    expect(framedSlot(win2, boxes[0])).toBeNull();
    expect(framedSlot(win2, boxes[1])).not.toBeNull();
    const refs = [BLE, LAINE, PIERRE, FRAGMENT];
    expect(matchIcon(win2, boxes[0], refs)).toMatchObject({ item: { id: 26870 } });
    const other = matchIcon(win2, boxes[1], refs);
    expect(other.item).toBeNull();
    expect(other.score).toBeLessThan(0.6);
  });

  it('dropBlobs efface les grandes taches et garde le texte', () => {
    const W = 20, H = 20, data = new Uint8ClampedArray(W * H * 4).fill(255);
    const dark = (x: number, y: number) => { const o = (y * W + x) * 4; data[o] = data[o + 1] = data[o + 2] = 0; };
    for (let y = 2; y < 18; y++) dark(2, y);   // haute barre (16 px) : un portrait, un cadre
    for (let y = 5; y < 10; y++) dark(10, y);  // petit trait (5 px) : une lettre
    const out = dropBlobs({ width: W, height: H, data }, 8);
    expect(out.data[(10 * W + 2) * 4]).toBe(255);
    expect(out.data[(6 * W + 10) * 4]).toBe(0);
  });

  it('quantité lue sur l’icône : un nombre de 2 à 9999, sinon rien', () => {
    expect(parseQty('3')).toBe(3);
    expect(parseQty('x12')).toBe(12);
    expect(parseQty('l5')).toBe(15);
    expect(parseQty('1')).toBeNaN();
    expect(parseQty('€')).toBeNaN();
    expect(parseQty('a3')).toBeNaN();
  });
});

// Lignes telles que Tesseract les lit sur la vraie capture (agrandie 2 fois), réduites à l'essentiel.
const w = (text: string, x0: number, y0: number, x1: number, y1: number) => ({ text, bbox: { x0, y0, x1, y1 } });
const row = (...words: ReturnType<typeof w>[]): OcrRow => ({
  text: words.map((x) => x.text).join(' '), words,
  bbox: { x0: Math.min(...words.map((x) => x.bbox.x0)), y0: Math.min(...words.map((x) => x.bbox.y0)), x1: Math.max(...words.map((x) => x.bbox.x1)), y1: Math.max(...words.map((x) => x.bbox.y1)) },
});
const WINDOW: OcrRow[] = [
  row(w('Personnage', 38, 122, 150, 151), w('Résumé', 194, 122, 274, 150), w('Statistiques', 314, 122, 426, 150), w('0351', 1196, 120, 1242, 134), w('20®', 1270, 120, 1292, 134)),
  row(w('F', 41, 196, 60, 213), w('GAGNANTS', 73, 198, 175, 210)),
  row(w('Nom', 54, 261, 98, 274), w('de', 104, 261, 127, 274), w('personnage', 135, 264, 247, 279), w('Niveau', 407, 256, 473, 284),
    w('Expérience', 641, 260, 745, 278), w('gognée', 752, 260, 824, 279), w('Kamas', 964, 261, 1029, 274), w('Butn', 1082, 260, 1129, 274)),
  row(w('V', 43, 438, 60, 456), w('PERDANTS', 74, 440, 170, 455)),
  row(w('Percimol', 122, 499, 207, 517), w('Niv.200', 225, 499, 297, 517), w('Gromo', 1147, 492, 1213, 525)),
];
const BAND: OcrRow[] = [row(w('Tyrana', 113, 39, 188, 62), w('55)', 405, 40, 450, 66), w('2969', 705, 42, 756, 56), w('979', 762, 42, 794, 56), w('XP', 804, 40, 826, 57), w('ox', 988, 40, 1030, 58))];

describe('fenêtre de fin de combat : repères et lignes', () => {
  it('repères : colonne Butin, colonne des noms, bande des gagnants entre l’en-tête et PERDANTS', () => {
    const l = findLayout(WINDOW, 2, 564)!;
    expect(l).toMatchObject({ butinX: 541, nameX: 203.5, top: 142, bottom: 220, stamp: '03:51 20', gagY: 99 });
    expect(l.textH).toBe(9);   // médiane des mots de l’en-tête (Butin seul : 7)
  });

  it('durée et tours de la ligne des onglets, malgré l’OCR', () => {
    expect(parseStamp('01:33 + 11 Ô + Z 0%')).toBe('01:33 11');
    expect(parseStamp('Personnage Résumé Statistiques 0351 + 20® + ZO%')).toBe('03:51 20');   // deux points perdus
    expect(parseStamp('O3:5l • 2O')).toBe('03:51 20');
    expect(parseStamp('Personnage Résumé Statistiques')).toBe('');
  });

  it('autre fenêtre (pas d’en-tête « Butin ») : pas la fin de combat', () => {
    expect(findLayout([row(w('Inventaire', 40, 20, 200, 40)), row(w('Équipement', 40, 80, 220, 100))], 2, 564)).toBeNull();
    expect(findLayout([row(w('Butin', 1082, 260, 1129, 274))], 2, 564)).toBeNull();   // « Butin » seul, sans en-tête ni GAGNANTS
  });

  it('lignes des gagnants : le nom, rapproché des personnages de Mon overlay malgré l’OCR', () => {
    const l = findLayout(WINDOW, 2, 564)!;
    const rows = winnerRows(BAND, 2, 143, l, ['Tyrama', 'Autre']);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: 'Tyrana', char: 'Tyrama', digits: '55 2969 979' });
    expect(rows[0].y).toBeCloseTo(169.25, 1);
    expect(pickRows(rows, ['Tyrama'])).toHaveLength(1);
    expect(pickRows(winnerRows(BAND, 2, 143, l, ['Percimol']), ['Percimol'])).toEqual([]);   // pas un de mes personnages
    expect(pickRows(winnerRows(BAND, 2, 143, l, []), [])).toHaveLength(1);                   // aucun personnage réglé : les gagnants
  });
});

describe('une seule fois par combat', () => {
  const reading = (key: string): CombatReading => ({ rows: [], picked: [], loot: [{ item: { id: 1, name: 'X' }, qty: 1, score: 0.95, row: 'Tyrana' }], unknown: [], key });
  const A = '0351 20 | 76 2989979 0 | 26870x1';

  it('compté à la deuxième lecture identique, puis plus tant que la fenêtre reste ouverte', () => {
    const f = new CombatFollower();
    expect(f.push(reading(A))).toBeNull();
    expect(f.push(reading(A))).not.toBeNull();
    for (let i = 0; i < 5; i++) expect(f.push(reading(A))).toBeNull();
    expect(f.push(null)).toBeNull();                  // une lecture ratée ne ferme pas la fenêtre
    expect(f.push(reading('0351 20 | 76 2989979 0 | 26870x1,289x2'))).toBeNull();
    expect(f.push(reading('0351 20 | 76 2989979 0 | 26870x1,289x2'))).toBeNull();
  });

  it('fermée puis rouverte (même combat) : pas recomptée ; combat suivant : compté', () => {
    const f = new CombatFollower();
    f.push(reading(A)); f.push(reading(A));
    f.push(null); f.push(null);
    expect(f.push(reading(A))).toBeNull();
    expect(f.push(reading('0351 20 | 76 2989979 0 | 26870x1'))).toBeNull();   // même empreinte
    f.push(null); f.push(null);
    const B = '0412 18 | 76 3012440 0 | 26870x1';
    f.push(reading(B));
    expect(f.push(reading(B))?.key).toBe(B);
    expect(f.lastKey).toBe(B);
  });

  it('source rechargée pendant que la fenêtre est ouverte : le combat gardé dans l’état n’est pas recompté', () => {
    const f = new CombatFollower(A);
    f.push(reading(A));
    expect(f.push(reading(A))).toBeNull();
  });

  it('empreintes : bruit de l’OCR toléré, autre butin ou autre combat distingués', () => {
    expect(sameFight(A, '0351 20 | 76 2969979 0 | 26870x1')).toBe(true);
    expect(sameFight(A, '0351 20 | 76 2989979 0 | 26870x2')).toBe(false);
    expect(sameFight(A, '0412 18 | 76 3012440 0 | 26870x1')).toBe(false);
    // même expérience, mais durée et tours différents (les deux vraies captures) : deux combats
    expect(sameFight(A, '0133 11 | 76 2989979 0 | 26870x1')).toBe(false);
    expect(sameFight(A, '0851 20 | 76 2989979 0 | 26870x1')).toBe(true);   // une faute sur la durée
    expect(sameFight(' | 76 2989979 0 | 26870x1', ' | 76 2989979 0 | 26870x1,1x1')).toBe(false);
  });

  it('durée et tours illisibles : pas d’empreinte fiable, rien n’est compté', () => {
    const f = new CombatFollower();
    for (let i = 0; i < 3; i++) expect(f.push(reading(' | 76 2989979 0 | 26870x1'))).toBeNull();
  });
});

describe('icônes de référence nombreuses (drops de légende des Songes)', () => {
  it('signature DofusDB gardée par icône : même silhouette et même couleur quel que soit le fond, luminosité suivant le fond', () => {
    const icon = FRAGMENT.icon;
    const black = refSig(icon, [0, 0, 0])!, white = refSig(icon, [255, 255, 255])!, mid = refSig(icon, [100, 90, 120])!;
    expect(mid.mask).toBe(black.mask);
    expect(mid.color).toEqual(black.color);
    const t = (0.299 * 100 + 0.587 * 90 + 0.114 * 120) / 255;
    for (let i = 0; i < mid.lum.length; i++) expect(mid.lum[i]).toBeCloseTo(black.lum[i] + t * (white.lum[i] - black.lum[i]), 3);
    expect(refColor(icon)).toEqual(black.color);
  });

  it('tri par teinte : même décision qu\'en comparant tout, et les items d\'une autre teinte sont écartés', () => {
    const [box] = findIcons(win, CELL, 29);
    const all = [BLE, LAINE, PIERRE, FRAGMENT];
    expect(matchIcon(win, box, all, undefined, { prefilter: true })).toEqual(matchIcon(win, box, all));
    expect(matchIcon(win, box, [BLE, LAINE, PIERRE], undefined, { prefilter: true }).item).toBeNull();
    // le blé (jaune) est trop loin du fragment (bleu-gris) pour pouvoir gagner : jamais comparé
    expect(hueGap(refColor(FRAGMENT.icon)!, refColor(BLE.icon)!)).toBeGreaterThan(HUE_SKIP);
  });
});
