import { forgetSearches, parseResults, searchItems, searchUrl, slugQuery, TYPE_IDS } from './dofusdb';

const db = (data: object[]) => ({ ok: true, status: 200, json: async () => ({ total: data.length, data }) }) as Response;
const BLE = { id: 289, name: { fr: 'Blé' }, level: 1, iconId: 34009, typeId: 34, img: 'https://api.dofusdb.fr/img/items/34009.png' };
const BLESS = { id: 1, name: { fr: 'Blessdags' }, level: 60, iconId: 5, typeId: 5 };   // une amulette : écartée
const EAU = { id: 2, name: { fr: 'Eau Potable' }, level: 1, iconId: 7, typeId: 228 };
const PAIN = { id: 3, name: { fr: 'Pain de Blé Complet' }, level: 5, iconId: 8, typeId: 33 };

afterEach(() => forgetSearches());

describe('DofusDB', () => {
  it('cherche dans slug.fr (sans accents), filtre par types et ne demande que les champs utiles', () => {
    const u = new URL(searchUrl('  Blé ', 'res'));
    expect(u.origin + u.pathname).toBe('https://api.dofusdb.fr/items');
    expect(u.searchParams.get('slug.fr[$search]')).toBe('ble');
    expect(u.searchParams.getAll('typeId[$in][]').map(Number)).toEqual(TYPE_IDS.res);
    expect(u.searchParams.get('$limit')).toBe('50');
    expect(u.searchParams.getAll('$select[]')).toEqual(['id', 'name', 'level', 'iconId', 'typeId']);
    expect(new URL(searchUrl('x', 'all')).searchParams.getAll('typeId[$in][]').length).toBe(TYPE_IDS.res.length + TYPE_IDS.cons.length);
    expect(slugQuery("Bois d’Érable")).toBe("bois d'erable");
  });

  it('classe les résultats : nom exact, début du nom, début d’un mot, puis le reste', () => {
    const r = parseResults({ data: [EAU, PAIN, BLESS, { ...BLE, img: undefined }] }, 'blé');
    expect(r.map((i) => i.name)).toEqual(['Blé', 'Pain de Blé Complet', 'Eau Potable']);
    expect(r[0]).toEqual({ id: 289, name: 'Blé', level: 1, cat: 'res', img: 'https://api.dofusdb.fr/img/items/34009.png' });
    expect(r[1].cat).toBe('cons');
  });

  it('une seule requête par recherche, puis le cache (mémoire et navigateur)', async () => {
    const fetch = vi.fn(async () => db([BLE]));
    expect(await searchItems('b', 'res', { fetch })).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
    const a = await searchItems('Blé', 'res', { fetch });
    const b = await searchItems('ble', 'res', { fetch });
    expect(a).toEqual(b);
    expect(fetch).toHaveBeenCalledTimes(1);
    forgetSearches();
    await searchItems('ble', 'res', { fetch });
    expect(fetch).toHaveBeenCalledTimes(1);   // relu depuis le navigateur
    forgetSearches();
    await searchItems('ble', 'res', { fetch, now: Date.now() + 8 * 864e5 });
    expect(fetch).toHaveBeenCalledTimes(2);   // cache trop vieux
  });

  it('DofusDB en panne : une erreur claire', async () => {
    const fetch = vi.fn(async () => ({ ok: false, status: 503 }) as Response);
    await expect(searchItems('ble', 'res', { fetch })).rejects.toThrow('DofusDB ne répond pas (503)');
  });
});
