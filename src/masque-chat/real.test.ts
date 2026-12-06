// Sur une vraie capture du chat de Dofus 3 (thème par défaut, 1300 × 320) : lignes Commerce, Alliance, infos système.
// Lignes de texte (rangées) : Commerce 36-56, Alliance 64-89, Commerce 98-123, infos 132-157, 166-191, 200-225, 234-259.
import { applyMask, DEFAULT_SETTINGS, estimateBackground, estimateLineHeight, hiddenRows, type MaskSettings } from './algorithm';
import { colorDistance, hexToRgb } from './color';
import { DOFUS3_REFERENCE, PRESETS } from './presets';
import { readPng } from './png.test-util';

const img = readPng('src/masque-chat/fixtures/dofus3-chat-reel.png');
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

describe('capture réelle de Dofus 3', () => {
  const lh = estimateLineHeight(img);
  const s: MaskSettings = { ...DEFAULT_SETTINGS, lineHeight: lh ?? DEFAULT_SETTINGS.lineHeight };

  it('retrouve la hauteur de ligne (34 px) et le fond violet-gris', () => {
    expect(lh).toBeGreaterThanOrEqual(33);
    expect(lh).toBeLessThanOrEqual(35);
    expect(colorDistance(estimateBackground(img), hexToRgb(DOFUS3_REFERENCE.chatBackground))).toBeLessThan(0.01);
    expect(colorDistance(estimateBackground(img), hexToRgb('#4c4655'))).toBeLessThan(0.02);
  });

  it('réglages par défaut : la ligne Alliance est cachée, Commerce et infos restent visibles', () => {
    const rows = hiddenRows(img, s);
    for (const y of range(66, 89)) expect(rows[y], 'alliance ' + y).toBe(true);   // toute la ligne, jambages compris
    for (const y of [...range(30, 56), ...range(98, 300)]) expect(rows[y], 'rangée ' + y).toBe(false);
  });

  it('plus aucun pixel or pâle sur la ligne Alliance une fois masquée (cœur des lettres)', () => {
    const { composite } = applyMask(img, s);
    const gold = hexToRgb(PRESETS.find((p) => p.id === 'alliance')!.hex);
    let left = 0;
    for (const y of range(66, 89)) for (let x = 140; x < 700; x++) {
      const i = (y * img.width + x) * 4;
      const c = { r: composite.data[i] / 255, g: composite.data[i + 1] / 255, b: composite.data[i + 2] / 255 };
      if (colorDistance(c, gold) < 0.05) left++;
    }
    expect(left).toBe(0);
  });

  it('les infos système (jaune) et les pseudos jaune pâle ne passent pas pour de l’alliance', () => {
    const gold = hexToRgb(PRESETS.find((p) => p.id === 'alliance')!.hex);
    for (const hex of [DOFUS3_REFERENCE.infoSystem, DOFUS3_REFERENCE.infoName, DOFUS3_REFERENCE.timestamp]) {
      expect(colorDistance(hexToRgb(hex), gold), hex).toBeGreaterThan(DEFAULT_SETTINGS.tolerance);
    }
  });
});
