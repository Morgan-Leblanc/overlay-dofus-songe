// Liste des légendes et de leurs icônes, chargée depuis DofusDB et gardée en cache dans le navigateur.
import { STORAGE_KEY } from './model';

export interface Legend { name: string; img: string; key: string }

export const LEGENDS_URL = 'https://api.dofusdb.fr/items?typeId=219&$limit=50&$sort[id]=1';
const CACHE_KEY = STORAGE_KEY + '-legendes';

/** Nom sans accents ni ponctuation, pour comparer des noms lus à l'écran. */
export const norm = (t: string) =>
  (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

interface DofusDbItem { name?: { fr?: string }; img?: string }

export function parseLegends(d: { data?: DofusDbItem[] }): Legend[] {
  return (d.data || [])
    .filter((it) => it.name?.fr && it.img)
    .map((it) => ({ name: it.name!.fr!, img: it.img!, key: norm(it.name!.fr!) }));
}

export function cachedLegends(storage: Storage = localStorage): Legend[] {
  try {
    const v = JSON.parse(storage.getItem(CACHE_KEY) || '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Liste fraîche depuis DofusDB (vide si le site ne répond pas) ; elle remplace le cache si elle n'est pas vide. */
export async function fetchLegends(storage: Storage = localStorage): Promise<Legend[]> {
  try {
    const list = parseLegends(await (await fetch(LEGENDS_URL)).json());
    if (list.length) {
      try { storage.setItem(CACHE_KEY, JSON.stringify(list)); } catch { /* cache facultatif */ }
    }
    return list;
  } catch {
    return [];
  }
}
