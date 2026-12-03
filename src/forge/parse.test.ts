import { compareReadings, ForgeFilter, parseItem, parseReliquat, parseRow, wantedExos, type ForgeLine, type ForgeReading } from './parse';
import { matchStat } from './stats';
import { classifyColor } from './ocr';

const line = (stat: string, value: number, more: Partial<ForgeLine> = {}): ForgeLine =>
  ({ stat, value, pct: false, min: null, max: null, exo: false, ...more });
const reading = (lines: ForgeLine[], item = 'Amulette du Cycloïde'): ForgeReading => ({ item, lines, reliquat: null });

describe('matchStat', () => {
  it('retrouve le nom malgré les erreurs de lecture', () => {
    expect(matchStat('Vrtalite', false)?.name).toBe('Vitalité');
    expect(matchStat('Dommoges Feu', false)?.name).toBe('Dommages Feu');
    expect(matchStat('Agiité', false)?.name).toBe('Agilité');
    expect(matchStat('Sagesse &', false)?.name).toBe('Sagesse');
    expect(matchStat('Résistance Neutre', true)).toMatchObject({ name: 'Résistance Neutre', pct: true });
    expect(matchStat('Dommages distance', true)?.name).toBe('Dommages distance');
  });

  it('exige PA et PM lus exactement, et refuse le bruit', () => {
    expect(matchStat('PA', false)?.name).toBe('PA');
    expect(matchStat('PM', false)?.name).toBe('PM');
    expect(matchStat('Pa', false)?.name).toBe('PA');
    expect(matchStat('PO', false)).toBeNull();
    expect(matchStat('Lex Cu', false)).toBeNull();
    expect(matchStat('ex', false)).toBeNull();
  });
});

describe('parseRow (lignes réelles lues sur une fenêtre de forgemagie)', () => {
  const row = (text: string, color: 'green' | 'blue' = 'green') => parseRow({ text, color });

  it('valeur, nom, min et max', () => {
    expect(row('351 400 @ 400 Vrtalite')).toEqual(line('Vitalité', 400, { min: 351, max: 400 }));
    expect(row('1 1 @ 1 Invocation')).toEqual(line('Invocation', 1, { min: 1, max: 1 }));
  });

  it('min et max illisibles : seulement la valeur', () => {
    expect(row('41 #0 ; 60 Force')).toEqual(line('Force', 60));
    expect(row('ëe 12 : 11 Dommages Terre')).toEqual(line('Dommages Terre', 11));
  });

  it('icône collée au nombre, pourcentages', () => {
    expect(row('i 1 @1PA')).toMatchObject({ stat: 'PA', value: 1 });
    expect(row('6% ex 1F) 8% Résistance Neutre')).toMatchObject({ stat: 'Résistance Neutre', value: 8, pct: true });
    expect(row('2% Dommages distance', 'blue')).toMatchObject({ stat: 'Dommages distance', value: 2, pct: true, exo: true });
  });

  it('ligne bleue : exo', () => {
    expect(row('1 PM', 'blue')).toEqual(line('PM', 1, { exo: true }));
  });

  it('ignore les lignes sans caractéristique', () => {
    expect(row('Lex Cu')).toBeNull();
    expect(row('Min Max Effets / Carac. Modif.')).toBeNull();
  });
});

describe('objet et reliquat', () => {
  it("nom de l'objet en tête de l'historique", () => {
    expect(parseItem('AMULETTE DU\nCYCLOÏDE')).toBe('Amulette du cycloïde');
    expect(parseItem('> \'\nAMULETTE\nT crcuotoe')).toBe('Amulette');
    expect(parseItem('')).toBe('');
  });
  it('reliquat', () => {
    expect(parseReliquat('reliquat : 12')).toBe(12);
    expect(parseReliquat('Reliquat: 3 f')).toBe(3);
    expect(parseReliquat('rquee 1 f')).toBeNull();
  });
});

describe('wantedExos', () => {
  it('PA, PM, PO, et 2 % ou plus de dommages distance ou aux sorts', () => {
    const hits = wantedExos([
      line('PA', 1, { exo: true }), line('PM', 1, { exo: true }), line('Portée', 1, { exo: true }),
      line('Dommages distance', 2, { pct: true, exo: true }), line('Dommages aux sorts', 3, { pct: true, exo: true }),
    ]);
    expect(hits.map((h) => h.label)).toEqual(['1 PA', '1 PM', '1 PO', '2% Dommages distance', '3% Dommages aux sorts']);
  });
  it('ignore les petits exos, les autres stats et les lignes de base', () => {
    expect(wantedExos([
      line('Dommages distance', 1, { pct: true, exo: true }), line('Sagesse', 5, { exo: true }),
      line('Invocation', 1, { exo: true }), line('PA', 1, { min: 1, max: 1 }),
    ])).toEqual([]);
  });
});

describe('compareReadings', () => {
  const base = [line('Vitalité', 380, { min: 351, max: 400 }), line('Force', 55), line('Sagesse', 27), line('Dommages Terre', 11)];

  it('la première lecture sert de départ (objet déjà exo : pas d’annonce)', () => {
    expect(compareReadings(null, reading([...base, line('PA', 1, { exo: true })]))).toEqual({ rune: false, exos: [] });
  });

  it('une rune qui fait bouger une ligne', () => {
    const next = reading(base.map((l) => (l.stat === 'Force' ? { ...l, value: 58 } : l)));
    expect(compareReadings(reading(base), next)).toEqual({ rune: true, exos: [] });
  });

  it('un exo PA qui passe, puis qui reste : annoncé une seule fois', () => {
    const exo = reading([...base, line('PA', 1, { exo: true })]);
    expect(compareReadings(reading(base), exo).exos.map((e) => e.label)).toEqual(['1 PA']);
    const after = reading([...exo.lines.map((l) => (l.stat === 'Force' ? { ...l, value: 50 } : l))]);
    expect(compareReadings(exo, after)).toEqual({ rune: true, exos: [] });
  });

  it("autre objet sur la forge : ni rune ni exo", () => {
    const other = reading([line('Intelligence', 80), line('Chance', 40), line('Soins', 10), line('PM', 1, { exo: true })], 'Cape');
    expect(compareReadings(reading(base), other)).toEqual({ rune: false, exos: [] });
  });
});

describe('ForgeFilter', () => {
  it('confirme une lecture après deux captures identiques, une seule fois', () => {
    const f = new ForgeFilter();
    const r = reading([line('Force', 55)]);
    expect(f.push(r)).toBeNull();
    expect(f.push(r)).toBe(r);
    expect(f.push(r)).toBeNull();
    expect(f.push(reading([]))).toBeNull();
  });
  it('une capture floue isolée ne compte pas', () => {
    const f = new ForgeFilter();
    const a = reading([line('Force', 55)]), blur = reading([line('Force', 5)]);
    f.push(a); f.push(a);
    expect(f.push(blur)).toBeNull();
    expect(f.push(a)).toBeNull();
  });
});

describe('classifyColor', () => {
  const pixels = (rgb: number[], n = 20, bg = [30, 40, 55]) => [...Array(n)].flatMap(() => [...rgb, 255]).concat([...Array(40)].flatMap(() => [...bg, 255]));
  it('reconnaît le bleu des exos, le vert des lignes normales, le rouge des pertes', () => {
    expect(classifyColor(pixels([110, 195, 255]))).toBe('blue');
    expect(classifyColor(pixels([150, 210, 90]))).toBe('green');
    expect(classifyColor(pixels([235, 90, 90]))).toBe('red');
  });
  it('fond sombre ou texte blanc : pas de couleur', () => {
    expect(classifyColor(pixels([240, 240, 240]))).toBe('other');
    expect(classifyColor(pixels([30, 40, 55], 2))).toBe('other');
  });
});

describe('seuils réglables', () => {
  it('un exo désactivé ou sous le seuil choisi n’est pas annoncé', () => {
    const lines = [line('PA', 1, { exo: true }), line('Dommages distance', 3, { pct: true, exo: true })];
    expect(wantedExos(lines, { PA: 0, PM: 1, Portée: 1, 'Dommages distance': 4, 'Dommages aux sorts': 2 })).toEqual([]);
    expect(wantedExos(lines, { PA: 1, 'Dommages distance': 3 }).map((h) => h.label)).toEqual(['1 PA', '3% Dommages distance']);
  });
});
