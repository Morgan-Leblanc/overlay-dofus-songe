import { vitrineSlots } from './vitrine';

const it_ = (id: number, img = `/i/${id}.png`) => ({ id, img });
const ids = (n: number) => Array.from({ length: n }, (_, i) => it_(i + 1));

describe('vitrineSlots', () => {
  it('rien à montrer sans image', () => {
    expect(vitrineSlots([])).toEqual([]);
    expect(vitrineSlots([it_(1, ''), it_(2, '')])).toEqual([]);
  });

  it('un seul item : la vedette et ses reflets en éventail (5 emplacements)', () => {
    const s = vitrineSlots([it_(7)]);
    expect(s).toHaveLength(5);
    expect(s.every((x) => x.item.id === 7)).toBe(true);
    expect(s[0]).toMatchObject({ hero: true, x: 0, rot: 0, echo: false });
    expect(s.slice(1).every((x) => x.echo)).toBe(true);
  });

  it('plusieurs items : la vedette est le premier, chacun montré une fois avant les reflets', () => {
    const s = vitrineSlots(ids(3));
    expect(s[0].item.id).toBe(1);
    expect(s.filter((x) => !x.echo).map((x) => x.item.id).sort()).toEqual([1, 2, 3]);
    expect(s).toHaveLength(5);
  });

  it('toujours symétrique : nombre impair, tailles et hauteurs en miroir, inclinaison vers l’extérieur', () => {
    for (let n = 1; n <= 8; n++) {
      const s = vitrineSlots(ids(n));
      expect(s.length % 2).toBe(1);
      expect(s.length).toBeGreaterThanOrEqual(Math.min(9, n + (n % 2 ? 0 : 1)));
      for (let i = 1; i < s.length; i += 2) {
        const [l, r] = [s[i], s[i + 1]];
        expect(l.x).toBe(-r.x); expect(l.size).toBe(r.size); expect(l.y).toBe(r.y); expect(l.rot).toBe(-r.rot);
        expect(l.x).toBeLessThan(0); expect(l.rot).toBeLessThan(0);
        expect(l.size).toBeLessThan(s[0].size);
        expect(l.z).toBeLessThan(s[0].z);
      }
    }
  });

  it('8 items : 9 emplacements qui tiennent dans les 560 px de l’overlay, tous les items montrés', () => {
    const s = vitrineSlots(ids(8));
    expect(s).toHaveLength(9);
    expect(new Set(s.map((x) => x.item.id)).size).toBe(8);
    for (const x of s) expect(Math.abs(x.x) + x.size / 2).toBeLessThanOrEqual(280);
    expect(new Set(s.map((x) => x.key)).size).toBe(9);
  });

  it('ignore les doublons et les items sans image', () => {
    const s = vitrineSlots([it_(1), it_(1), it_(2, ''), it_(3)]);
    expect(new Set(s.map((x) => x.item.id))).toEqual(new Set([1, 3]));
  });

  it('clés stables par item (pour que l’image glisse quand l’item change de place)', () => {
    const a = vitrineSlots(ids(4));
    const b = vitrineSlots([ids(4)[2], ids(4)[1], ids(4)[0], ids(4)[3]]);
    expect(a.find((x) => x.key === '3')!.hero).toBe(false);
    expect(b.find((x) => x.key === '3')!.hero).toBe(true);
    expect(b.find((x) => x.key === '1')).toMatchObject({ x: a.find((x) => x.key === '3')!.x });
    expect(new Set(a.map((x) => x.key))).toEqual(new Set(b.map((x) => x.key)));
  });
});
