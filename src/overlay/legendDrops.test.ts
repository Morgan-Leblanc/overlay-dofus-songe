import { dropsOf, isLegendName, legendItems, legendRefs, type LegendItem } from './legendDrops';
import type { CombatReading, Img } from '../farm/loot';
import type { Legend } from './legends';

const L = (name: string, icon: number): Legend => ({ name, img: `https://api.dofusdb.fr/img/items/${icon}.png`, key: name.toLowerCase() });
const BRUMAIRE = L('Légende de Brumaire', 164614), KWAK = L('Légende animale de Kwakarticho', 164630), BRIBE = L('Bribe de rêve', 164148);
const items = legendItems([BRUMAIRE, KWAK, BRIBE]);
const reading = (loot: { item: LegendItem; row: string; char: string | null }[]): CombatReading<LegendItem> =>
  ({ rows: [], picked: [], unknown: [], key: '03:51 20 | 76 | x', loot: loot.map((l) => ({ ...l, qty: 1, score: 0.95 })) });

describe('drops de légende', () => {
  it('seules les vraies légendes comptent (pas la Bribe de rêve, le Reflet onirique…)', () => {
    expect(isLegendName('Légende de Brumaire')).toBe(true);
    expect(isLegendName('Légende animale de Poukachi')).toBe(true);
    expect(isLegendName('Legende du Destin')).toBe(true);
    expect(isLegendName('Bribe de rêve')).toBe(false);
    expect(isLegendName('Fragment de prysmaradite')).toBe(false);
    expect(items.map((i) => [i.id, i.isLegend])).toEqual([[164614, true], [164630, true], [164148, false]]);
  });

  it('identifiant de secours quand l’image n’a pas de numéro', () => {
    expect(legendItems([{ name: 'Légende X', img: 'legende.webp?x', key: 'x' }])[0].id).toBe(-1);
  });

  it('ligne de mon perso : à moi ; autre gagnant : le groupe ; Bribe de rêve : ignorée', () => {
    const r = reading([
      { item: items[0], row: '- Tyrana', char: 'Tyrana' },
      { item: items[1], row: '| Ombre', char: null },
      { item: items[2], row: 'Tyrana', char: 'Tyrana' },
    ]);
    expect(dropsOf(r, ['Tyrana'])).toEqual([
      { legend: BRUMAIRE, mine: true, row: 'Tyrana' },
      { legend: KWAK, mine: false, row: 'Ombre' },
    ]);
  });

  it('aucun perso réglé : tous les gagnants sont à moi (comme le Farm et le « Moi » du panneau)', () => {
    expect(dropsOf(reading([{ item: items[1], row: 'Ombre', char: null }]), [])).toMatchObject([{ mine: true }]);
  });

  it('icônes chargées à la demande, une seule fois ; pas de comparaison tant qu’il en manque', async () => {
    const cache = new Map<string, Img | null | undefined>();
    const px: Img = { width: 1, height: 1, data: new Uint8ClampedArray(4) };
    const pending: ((v: Img | null) => void)[] = [];
    const load = vi.fn((url: string) => new Promise<Img | null>((ok) => pending.push(url.includes('164148') ? () => ok(null) : ok)));
    expect(legendRefs(items, load, cache)).toBeNull();
    expect(legendRefs(items, load, cache)).toBeNull();
    expect(load).toHaveBeenCalledTimes(3);
    pending.forEach((ok) => ok(px));
    await Promise.resolve(); await Promise.resolve();
    // l'icône introuvable (null) est écartée, les autres servent
    expect(legendRefs(items, load, cache)!.map((r) => r.item.id)).toEqual([164614, 164630]);
    expect(load).toHaveBeenCalledTimes(3);
  });
});
