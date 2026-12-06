import { applyMask, DEFAULT_SETTINGS, estimateBackground, estimateLineHeight, hiddenRows, rowOffset, rowScore, sampleX, SAMPLES, type MaskSettings } from './algorithm';
import { hexToRgb, rgbToHex } from './color';
import { blankImg, drawLine, getPx } from './synth';

const BG = '#16181f';
const PINK = '#f07df0', GUILD = '#a57bff', WHITE = '#e8e8e8';
const LH = 18;
const settings = (over: Partial<MaskSettings> = {}): MaskSettings => ({ ...DEFAULT_SETTINGS, lineHeight: LH, ...over });

/** Cinq lignes : blanc, privé (rose), blanc, guilde, blanc. Centres à 10, 28, 46, 64, 82. */
function chat() {
  const img = blankImg(400, 100, BG);
  drawLine(img, 10, LH, WHITE, 6, 330);
  drawLine(img, 28, LH, PINK, 6, 200);
  drawLine(img, 46, LH, WHITE, 6, 300);
  drawLine(img, 64, LH, GUILD, 6, 260);
  drawLine(img, 82, LH, WHITE, 6, 360);
  return img;
}
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

describe('détection des lignes', () => {
  it('cache la ligne rose et la ligne de guilde, garde les lignes blanches', () => {
    const rows = hiddenRows(chat(), settings());
    for (const y of range(22, 34)) expect(rows[y], 'rangée ' + y).toBe(true);     // privé
    for (const y of range(58, 70)) expect(rows[y], 'rangée ' + y).toBe(true);     // guilde
    for (const y of [...range(4, 16), ...range(40, 52), ...range(76, 88)]) expect(rows[y], 'rangée ' + y).toBe(false);   // blanches
  });

  it('la bande cachée ne mord pas sur les lettres des lignes voisines', () => {
    const { composite } = applyMask(chat(), settings());
    const src = chat();
    for (const y of [...range(5, 15), ...range(41, 51)]) {
      for (const x of [6, 7, 10, 11, 100, 101]) expect(getPx(composite, x, y)).toEqual(getPx(src, x, y));
    }
  });

  it('ignore un texte rose réduit à ses bords anti-aliasés (tolérance)', () => {
    const img = blankImg(400, 60, BG);
    drawLine(img, 30, LH, PINK, 6, 300, true);
    expect(hiddenRows(img, settings()).some(Boolean)).toBe(false);
    // avec une tolérance énorme, les bords finissent par passer
    expect(hiddenRows(img, settings({ tolerance: 0.2 })).some(Boolean)).toBe(true);
  });

  it('une couleur décochée n’est plus cachée ; aucune couleur : rien n’est caché', () => {
    const colors = DEFAULT_SETTINGS.colors.map((c) => ({ ...c, on: c.presetId === 'guilde' }));
    const rows = hiddenRows(chat(), settings({ colors }));
    expect(rows[28]).toBe(false);
    expect(rows[64]).toBe(true);
    expect(hiddenRows(chat(), settings({ colors: colors.map((c) => ({ ...c, on: false })) })).some(Boolean)).toBe(false);
  });

  it('seuil : un message très court est gardé si le seuil est trop haut', () => {
    const img = blankImg(400, 60, BG);
    drawLine(img, 30, LH, PINK, 6, 30);
    expect(hiddenRows(img, settings({ minHits: 4 }))[30]).toBe(true);
    expect(hiddenRows(img, settings({ minHits: 60 }))[30]).toBe(false);
  });

  it('positions d’échantillonnage et fenêtres identiques au shader', () => {
    expect([-4, -3, -2, -1, 0, 1, 2, 3, 4].map((k) => rowOffset(k, 18))).toEqual([-9, -7, -4, -2, 0, 2, 5, 7, 9]);
    expect([-4, -2, 0, 2, 4].map((k) => rowOffset(k, 17))).toEqual([-8, -4, 0, 4, 9]);
    expect(sampleX(0, -4, 640)).toBe(0);
    expect(sampleX(0, 4, 640)).toBe(Math.floor((8 / 9 / SAMPLES) * 640));
    expect(sampleX(SAMPLES - 1, 4, 640)).toBeLessThan(640);
    // meilleure fenêtre de 5 rangées consécutives parmi 9
    expect(rowScore([9, 0, 0, 0, 0, 1, 1, 1, 1])).toBe(9);
    expect(rowScore([0, 0, 0, 0, 2, 2, 2, 2, 2])).toBe(10);
  });
});

describe('remplissage', () => {
  it('couche par-dessus (défaut) : transparente hors des lignes cachées, fond du chat sur la ligne rose', () => {
    const { output, composite } = applyMask(chat(), settings());
    expect(getPx(output, 50, 10)[3]).toBe(0);
    expect(getPx(output, 50, 46)[3]).toBe(0);
    const bg = getPx(blankImg(1, 1, BG), 0, 0);
    for (const [x, y] of [[6, 28], [50, 28], [150, 30], [7, 64]]) {
      const p = getPx(output, x, y);
      expect(p[3]).toBe(255);
      for (let c = 0; c < 3; c++) expect(Math.abs(p[c] - bg[c])).toBeLessThanOrEqual(2);
      expect(getPx(composite, x, y).slice(0, 3)).toEqual(p.slice(0, 3));
    }
  });

  it('fond auto : suit un fond qui change sous le chat (dégradé), texte écarté', () => {
    const grad = (x: number) => ({ r: 0.05 + x / 400 * 0.25, g: 0.06, b: 0.1 });
    const img = blankImg(400, 100, (x) => grad(x));
    drawLine(img, 28, LH, PINK, 6, 390);
    drawLine(img, 10, LH, WHITE, 6, 390);
    drawLine(img, 46, LH, WHITE, 6, 390);
    const { output } = applyMask(img, settings({ bgMaxLuma: 0.3 }));
    for (const x of [30, 200, 370]) {
      const p = getPx(output, x, 28);
      const want = grad(x);
      expect(Math.abs(p[0] / 255 - want.r)).toBeLessThan(0.04);
      expect(Math.abs(p[2] / 255 - want.b)).toBeLessThan(0.02);
    }
  });

  it('fond auto : si tout l’échantillon est rejeté, repasse sur la couleur fixe', () => {
    const { output } = applyMask(chat(), settings({ bgMaxLuma: 0, fill: '#ff0000' }));
    expect(getPx(output, 50, 28)).toEqual([255, 0, 0, 255]);
  });

  it('couleur fixe, flou, image entière, trou transparent', () => {
    const src = chat();
    const fixed = applyMask(src, settings({ mode: 1, fill: '#102030' })).output;
    expect(getPx(fixed, 50, 28)).toEqual([16, 32, 48, 255]);
    expect(getPx(fixed, 50, 10)[3]).toBe(0);

    const blur = applyMask(src, settings({ mode: 2 })).output;
    expect(getPx(blur, 50, 10)[3]).toBe(0);
    const row = range(20, 180).map((x) => getPx(blur, x, 28)[0]);
    const srcRow = range(20, 180).map((x) => getPx(src, x, 28)[0]);
    const spread = (v: number[]) => Math.max(...v) - Math.min(...v);
    expect(spread(row)).toBeLessThan(spread(srcRow) / 4);   // les lettres sont noyées

    const full = applyMask(src, settings({ mode: 3 })).output;
    expect(getPx(full, 10, 10)).toEqual(getPx(src, 10, 10));
    expect(getPx(full, 50, 28)[3]).toBe(255);

    const hole = applyMask(src, settings({ mode: 4 })).output;
    expect(getPx(hole, 50, 28)[3]).toBe(0);
    expect(getPx(hole, 10, 10)).toEqual(getPx(src, 10, 10));
  });
});

describe('couleur de fond de la capture', () => {
  it('retrouve le fond du chat malgré le texte', () => {
    expect(rgbToHex(estimateBackground(chat()))).toBe(BG);
  });

  it('image vide ou transparente : couleur par défaut', () => {
    expect(estimateBackground({ width: 0, height: 0, data: new Uint8ClampedArray() })).toEqual(hexToRgb(DEFAULT_SETTINGS.fill));
    expect(estimateBackground({ width: 1, height: 1, data: new Uint8ClampedArray(4) })).toEqual(hexToRgb(DEFAULT_SETTINGS.fill));
  });
});

describe('hauteur de ligne', () => {
  it('retrouve l’écart entre les lignes d’une capture synthétique', () => {
    expect(estimateLineHeight(chat())).toBe(LH);
  });
  it('image sans lignes régulières : null', () => {
    expect(estimateLineHeight(blankImg(200, 100, BG))).toBeNull();
  });
});
