import { addItem, applyGains, bump, DEFAULTS, demoStep, DEMO_STATE, MAX_ITEMS, normalize, parseSaved, patchItem, progress, removeItem, resetCounts, type FarmState } from './model';
import { BLE, FRENE } from './fixtures';

const info = (id: number) => ({ id, name: 'Item ' + id, level: 1, img: '', cat: 'res' as const });
const base = (): FarmState => ({ ...DEFAULTS, ...addItem(DEFAULTS, BLE) });

describe('modèle Farm', () => {
  it('ajoute jusqu’à 8 items, sans doublon', () => {
    let s = DEFAULTS;
    for (let i = 1; i <= 10; i++) s = { ...s, ...addItem(s, info(i)) };
    expect(s.items).toHaveLength(MAX_ITEMS);
    expect(addItem(s, info(1))).toEqual({});
    expect(s.items[0]).toMatchObject({ count: 0, goal: 0, lastGain: null });
    expect(removeItem(s, 1).items).toHaveLength(MAX_ITEMS - 1);
  });

  it('+/− ne descend jamais sous 0 ; un gain rejoue l’animation, une baisse non', () => {
    let s = { ...base(), ...bump(base(), BLE.id, 5, 1000) };
    expect(s.items[0]).toMatchObject({ count: 5, lastGain: { n: 5, at: 1000 } });
    s = { ...s, ...bump(s, BLE.id, -9, 2000) };
    expect(s.items[0]).toMatchObject({ count: 0, lastGain: { n: 5, at: 1000 } });
  });

  it('additionne les gains d’une capture par item et garde la dernière ligne', () => {
    let s = { ...base(), ...addItem(base(), FRENE) };
    s = { ...s, ...applyGains(s, [{ item: BLE, qty: 3, line: 'a' }, { item: FRENE, qty: 2, line: 'b' }, { item: BLE, qty: 4, line: ' c ' }], 5) };
    expect(s.items.map((i) => [i.count, i.lastGain?.n])).toEqual([[7, 7], [2, 2]]);
    expect(s.lastLine).toBe('c');
    expect(applyGains(s, [], 6)).toEqual({});
  });

  it('objectif et progression', () => {
    const s = { ...base(), ...patchItem(base(), BLE.id, { count: 124, goal: 500 }) };
    expect(progress(s.items[0])).toBeCloseTo(0.248);
    expect(progress({ count: 9, goal: 0 })).toBeNull();
    expect(progress({ count: 900, goal: 500 })).toBe(1);
    expect(resetCounts(s).items![0]).toMatchObject({ count: 0, goal: 500 });
  });

  it('remet d’aplomb un état abîmé', () => {
    const s = normalize({
      items: [{ id: 1, name: 'A', count: -5, goal: 'x', img: 'javascript:alert(1)' }, { id: 1, name: 'doublon' }, { name: 'sans id' }, null] as never,
      regions: [{ x: 0.1, y: 0.5, w: 0.3, h: 0.4 }, { x: 0, y: 0, w: 0, h: 0 }, { x: 0, y: 0, w: 0.5, h: 0.5 }, { x: 0, y: 0, w: 0.5, h: 0.5 }],
      obsPort: 99999,
    });
    expect(s.items).toEqual([{ id: 1, name: 'A', level: 0, img: '', cat: 'res', count: 0, goal: 0, lastGain: null }]);
    expect(s.regions).toHaveLength(2);
    expect(s.obsPort).toBe(65535);
    expect(parseSaved('{abîmé')).toEqual(DEFAULTS);
  });

  it('fenêtre de fin de combat : cadre et dernier combat gardés, valeurs abîmées écartées', () => {
    expect(normalize({}).combat).toBeNull();
    expect(normalize({ combat: { x: 0.2, y: 0.1, w: 0.5, h: 0.6 }, lastFight: 'k' })).toMatchObject({ combat: { x: 0.2, y: 0.1, w: 0.5, h: 0.6 }, lastFight: 'k' });
    expect(normalize({ combat: { x: 0, y: 0, w: 0, h: 0 }, lastFight: 3 as unknown as string })).toMatchObject({ combat: null, lastFight: '' });
  });

  it('démo : un item gagne, la barre repart à zéro une fois l’objectif atteint', () => {
    const s = demoStep(DEMO_STATE, 0.01, 1);
    expect(s.items[0].count).toBeGreaterThan(DEMO_STATE.items[0].count);
    const full = { ...DEMO_STATE, items: DEMO_STATE.items.map((i) => ({ ...i, count: i.goal ? i.goal - 1 : i.count })) };
    expect(demoStep(full, 0.01, 1).items[0].count).toBe(0);
  });

  it('démo : parfois une fin de combat, deux items au même instant (mise en valeur multiple)', () => {
    const s = demoStep(DEMO_STATE, 0.9, 42);
    const dropped = s.items.filter((i) => i.lastGain?.at === 42);
    expect(dropped).toHaveLength(2);
    expect(demoStep(DEMO_STATE, 0.5, 42).items.filter((i) => i.lastGain)).toHaveLength(1);
  });

  it('cases d’affichage gardées dans OBS (sans clé) : seulement les cases connues, en booléens', () => {
    expect(normalize({}).display).toEqual({});
    expect(normalize({ display: { vitrine: true, highlight: false, title: 'x', fx: 'oui' } as never }).display).toEqual({ vitrine: true, highlight: false });
  });
});
