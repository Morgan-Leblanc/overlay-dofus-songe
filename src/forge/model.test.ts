import { applyReading, DEFAULTS, DEMO_STATE, demoStep, jetPercent, loadSaved, normalize, STORAGE_KEY } from './model';
import type { ForgeLine, ForgeReading } from './parse';

const line = (stat: string, value: number, more: Partial<ForgeLine> = {}): ForgeLine =>
  ({ stat, value, pct: false, min: null, max: null, exo: false, ...more });
const reading = (lines: ForgeLine[], item = 'Amulette'): ForgeReading => ({ item, lines, reliquat: 2 });

describe('normalize / loadSaved', () => {
  it('remet un état abîmé d’aplomb', () => {
    const s = normalize({ runes: -4, scale: 900, obsPort: 0, region: { x: 0.1, y: 0.1, w: 0, h: 0.5 }, lastExo: { nope: 1 } as never });
    expect(s).toMatchObject({ runes: 0, scale: 200, obsPort: 1, region: null, lastExo: null });
  });
  it('lit l’état gardé, et repart des valeurs par défaut si le stockage est illisible', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ runes: 12, region: { x: 0.2, y: 0.1, w: 0.4, h: 0.6 } }));
    expect(loadSaved()).toMatchObject({ runes: 12, region: { x: 0.2, y: 0.1, w: 0.4, h: 0.6 }, obsPort: 4455 });
    localStorage.setItem(STORAGE_KEY, '{oups');
    expect(loadSaved()).toEqual(DEFAULTS);
  });
});

describe('jetPercent', () => {
  it('moyenne des lignes dont on connaît le maximum, exos exclus', () => {
    expect(jetPercent([line('Force', 30, { max: 60 }), line('Vitalité', 400, { max: 400 }), line('PA', 1, { exo: true })])).toBe(75);
    expect(jetPercent([line('Force', 30)])).toBeNull();
  });
});

describe('applyReading', () => {
  const base = [line('Vitalité', 380, { min: 351, max: 400 }), line('Force', 55, { min: 41, max: 60 }), line('Sagesse', 27)];

  it('première lecture : objet et lignes, sans compter de rune', () => {
    const { patch, exos } = applyReading(DEFAULTS, null, reading(base), 1000);
    expect(patch).toMatchObject({ item: 'Amulette', reliquat: 2 });
    expect(patch.runes).toBeUndefined();
    expect(exos).toEqual([]);
  });

  it('une rune : compteur +1, et les bornes déjà connues sont gardées quand la lecture les rate', () => {
    const state = { ...DEFAULTS, lines: base, runes: 4 };
    const next = reading([line('Vitalité', 384), line('Force', 55), line('Sagesse', 27)]);
    const { patch } = applyReading(state, reading(base), next, 1000);
    expect(patch.runes).toBe(5);
    expect(patch.lines![0]).toMatchObject({ value: 384, min: 351, max: 400 });
  });

  it('un exo voulu : dernier exo retenu avec l’objet et l’heure', () => {
    const state = { ...DEFAULTS, lines: base, exoCount: 2 };
    const { patch, exos } = applyReading(state, reading(base), reading([...base, line('PA', 1, { exo: true })], ''), 5000);
    expect(exos).toHaveLength(1);
    expect(patch).toMatchObject({ exoCount: 3, lastExo: { item: 'Amulette', label: '1 PA', at: 5000 } });
  });
});

describe('demoStep', () => {
  it('une rune par pas, et l’exo PM pour un tirage bas', () => {
    expect(demoStep(DEMO_STATE, 0.5)).toMatchObject({ exo: false, state: { runes: DEMO_STATE.runes + 1 } });
    const { state, exo } = demoStep(DEMO_STATE, 0.01);
    expect(exo).toBe(true);
    expect(state.lines.at(-1)).toMatchObject({ stat: 'PM', exo: true });
    expect(state.lastExo?.label).toBe('1 PM');
  });
});
