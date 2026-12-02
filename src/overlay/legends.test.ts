import { cachedLegends, fetchLegends, norm, parseLegends } from './legends';
import { STORAGE_KEY } from './model';

const CACHE = STORAGE_KEY + '-legendes';

it('norm : sans accents ni ponctuation (comme avant : les lettres hors a-z, dont « œ », disparaissent)', () => {
  expect(norm("Légende de l'Œil-du-Dragon !")).toBe('legende de l il du dragon');
});

it('parseLegends ignore les objets sans nom ou sans image', () => {
  expect(parseLegends({ data: [{ name: { fr: 'Légende A' }, img: 'a.png' }, { name: { fr: 'B' } }, { img: 'c.png' }] }))
    .toEqual([{ name: 'Légende A', img: 'a.png', key: 'legende a' }]);
});

describe('fetchLegends', () => {
  it('met la liste en cache (même clé qu’avant)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ data: [{ name: { fr: 'X' }, img: 'x.png' }] })));
    expect(await fetchLegends()).toHaveLength(1);
    expect(cachedLegends()).toEqual([{ name: 'X', img: 'x.png', key: 'x' }]);
  });

  it('garde le cache si DofusDB ne répond pas', async () => {
    localStorage.setItem(CACHE, JSON.stringify([{ name: 'Y', img: 'y.png', key: 'y' }]));
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('hors ligne'));
    expect(await fetchLegends()).toEqual([]);
    expect(cachedLegends()).toHaveLength(1);
  });

  it('cache illisible : liste vide', () => {
    localStorage.setItem(CACHE, 'pas du json');
    expect(cachedLegends()).toEqual([]);
  });
});
