import { applyReading, fixNum, parseBanner, ReadingFilter } from './banner';
import { DEFAULTS } from './model';

describe('parseBanner', () => {
  // résultats relevés sur l'ancien overlay.html avant la réécriture : le comportement doit rester identique
  it.each([
    ['Palier V · Profondeur 26\nParadoxe 4', { depth: 26, diff: 'Paradoxe', level: 4 }],
    ['Palier II - Profondeur 5\nParadoxe 2', { depth: 5, diff: 'Paradoxe', level: 2 }],
    ['Palier I Profondeur 2 Rêve 3', { depth: 2, diff: 'Rêve', level: 3 }],
    ['Palier IV Profondeur 9 Cauchemar 1', { depth: 0, diff: 'Cauchemar', level: 1 }],   // 9 n'est pas dans le palier IV
    ['Pa1ier lI Profondeur S Paradoxe l', { depth: 5, diff: 'Paradoxe', level: 1 }],
    ['Profondeur 1O Reve 2', { depth: 10, diff: 'Rêve', level: 2 }],
    ['Profondeur: 12 Cauchemar|', { depth: 12, diff: 'Cauchemar', level: 1 }],
    ['Proföndeur 7', { depth: 0, diff: '', level: 0 }],
    ['Profondeur 27 Paradoxe 2', { depth: 0, diff: 'Paradoxe', level: 2 }],
    ['Profondeur 0', { depth: 0, diff: '', level: 0 }],
    ['Palier III Profondeur 22 Paradoxe 3', { depth: 0, diff: 'Paradoxe', level: 3 }],
    ['Profondeur 3a', { depth: 0, diff: '', level: 0 }],
    ['rien du tout', { depth: 0, diff: '', level: 0 }],
    ['Prafondeur 14 Parad0xe 2', { depth: 0, diff: 'Paradoxe', level: 2 }],
    ['Palier V Profondeur 2B', { depth: 0, diff: '', level: 0 }],
    ['Palier IIl Profondeur 1Z Rêve 1', { depth: 12, diff: 'Rêve', level: 1 }],
    ['Profondeur . 21\nCauchemars 3', { depth: 21, diff: 'Cauchemar', level: 3 }],
    ['Palier X Profondeur 4', { depth: 4, diff: '', level: 0 }],
  ])('%j', (text, expected) => {
    expect(parseBanner(text)).toEqual(expected);
  });

  it('corrige les confusions de chiffres', () => {
    expect(fixNum('l2')).toBe(12);
    expect(fixNum('O5')).toBe(5);
    expect(fixNum('2B')).toBe(28);
  });
});

describe('ReadingFilter', () => {
  const r = (depth: number) => ({ depth, diff: 'Rêve' as const, level: 1 });

  it("n'accepte une lecture qu'à la deuxième fois de suite, une seule fois", () => {
    const f = new ReadingFilter();
    expect(f.push(r(3))).toBeNull();
    expect(f.push(r(3))).toEqual(r(3));
    expect(f.push(r(3))).toBeNull();
  });

  it('une lecture différente remet le compte à zéro', () => {
    const f = new ReadingFilter();
    f.push(r(3));
    expect(f.push(r(4))).toBeNull();
    expect(f.push(r(4))).toEqual(r(4));
  });

  it('ignore les lectures sans profondeur', () => {
    const f = new ReadingFilter();
    expect(f.push(r(0))).toBeNull();
    expect(f.push(r(0))).toBeNull();
  });
});

describe('applyReading', () => {
  const s = { ...DEFAULTS, room: 10, runs: 2, diff: 'Paradoxe' as const, level: 2 };

  it('avance la salle et change la difficulté', () => {
    expect(applyReading(s, { depth: 11, diff: 'Cauchemar', level: 3 })).toEqual({ patch: { room: 11, diff: 'Cauchemar', level: 3 }, newRun: false });
  });

  it('compte une nouvelle run quand la profondeur redescend', () => {
    expect(applyReading(s, { depth: 1, diff: '', level: 0 })).toEqual({ patch: { room: 1, runs: 3 }, newRun: true });
  });

  it('ne change rien si tout est déjà à jour', () => {
    expect(applyReading(s, { depth: 10, diff: 'Paradoxe', level: 2 })).toEqual({ patch: {}, newRun: false });
  });
});
