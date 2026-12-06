import { colorDistance, hexToRgb, isHex } from './color';
import { DEFAULT_SETTINGS } from './algorithm';
import { MAX_COLORS, PRESETS, presetById } from './presets';

// Commerce (blanc rosé) et Recrutement (gris) sont proches du texte blanc : décochés d'office, signalés dans la page.
const NEAR_GREY = ['commerce', 'recrutement'];

describe('préréglages des canaux', () => {
  it('tient dans les 6 emplacements du shader, codes valides et identifiants uniques', () => {
    expect(PRESETS.length).toBeLessThanOrEqual(MAX_COLORS);
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length);
    for (const p of PRESETS) expect(isHex(p.hex), p.id).toBe(true);
  });

  it('privé, guilde et alliance cochés d’office ; les autres disponibles', () => {
    expect(PRESETS.filter((p) => p.defaultOn).map((p) => p.id)).toEqual(['prive', 'guilde', 'alliance']);
    for (const id of ['groupe', 'commerce', 'recrutement']) expect(presetById(id)?.defaultOn).toBe(false);
    expect(DEFAULT_SETTINGS.colors.filter((c) => c.on).map((c) => c.presetId)).toEqual(['prive', 'guilde', 'alliance']);
  });

  it('Commerce et Recrutement sont signalés comme proches du blanc', () => {
    for (const id of NEAR_GREY) expect(colorDistance(hexToRgb(presetById(id)!.hex), hexToRgb('#e8e8e8'))).toBeLessThan(0.05);
  });

  it('les canaux se distinguent entre eux et du texte blanc avec la tolérance par défaut', () => {
    const white = hexToRgb('#e8e8e8');
    for (const a of PRESETS) {
      if (!NEAR_GREY.includes(a.id)) expect(colorDistance(hexToRgb(a.hex), white), a.id).toBeGreaterThan(DEFAULT_SETTINGS.tolerance);
      for (const b of PRESETS) if (a !== b && !(NEAR_GREY.includes(a.id) && NEAR_GREY.includes(b.id))) expect(colorDistance(hexToRgb(a.hex), hexToRgb(b.hex)), a.id + '/' + b.id).toBeGreaterThan(DEFAULT_SETTINGS.tolerance);
    }
  });
});
