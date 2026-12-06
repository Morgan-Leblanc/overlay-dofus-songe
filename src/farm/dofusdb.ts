// Recherche des ressources et consommables dans DofusDB (API publique, https://api.dofusdb.fr).
// Une recherche = une requête, au plus 50 résultats, lancée après une pause dans la frappe ; les réponses sont gardées
// en mémoire et dans le navigateur (7 jours) pour ne pas redemander la même chose.

export type Category = 'res' | 'cons';
export type CategoryFilter = Category | 'all';

export interface ItemInfo { id: number; name: string; level: number; img: string; cat: Category }

/**
 * Types d'objets DofusDB (item-types) : ressources (catégorie 2, super-type 9) et consommables (catégorie 1 :
 * super-types 6, 16 nourriture et 70 consommables de combat). Relevés sur l'API le 06/12/2026 ; un type ajouté
 * par Ankama après cette date n'apparaît pas tant qu'on ne l'ajoute pas ici.
 */
export const TYPE_IDS: Record<Category, number[]> = {
  res: [15, 26, 34, 35, 36, 38, 39, 40, 41, 46, 47, 48, 50, 51, 53, 54, 55, 56, 57, 58, 59, 60, 61, 63, 65, 66, 68, 70, 71, 78, 84,
    95, 96, 98, 103, 104, 105, 106, 107, 108, 109, 110, 111, 119, 125, 152, 153, 154, 164, 174, 175, 179, 183, 185, 189, 195, 197,
    209, 211, 219, 228, 229, 230, 231, 232, 233, 241, 258, 262, 266, 278, 309, 312, 315, 323, 326, 335, 336],
  cons: [12, 13, 14, 25, 33, 37, 42, 43, 49, 69, 74, 75, 76, 79, 80, 85, 89, 94, 100, 112, 157, 165, 166, 167, 172, 173, 176, 184,
    187, 188, 200, 206, 214, 216, 218, 222, 226, 236, 245, 259, 284, 297, 301, 302, 303, 304, 306, 310, 322, 327, 328, 329, 330, 339,
    28, 83, 99],
};
const CAT_OF = new Map<number, Category>([...TYPE_IDS.res.map((t) => [t, 'res'] as const), ...TYPE_IDS.cons.map((t) => [t, 'cons'] as const)]);

export const API = 'https://api.dofusdb.fr/items';
export const MIN_QUERY = 2;
const CACHE_KEY = 'farm-overlay-v1-dofusdb';
const CACHE_DAYS = 7;
const CACHE_MAX = 60;

/** La recherche telle que DofusDB la compare (champ slug.fr : minuscules, sans accents, apostrophes gardées). */
export const slugQuery = (q: string) =>
  (q || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’`]/g, "'").replace(/[^a-z0-9' -]+/g, ' ').replace(/\s+/g, ' ').trim();

export function searchUrl(q: string, cat: CategoryFilter): string {
  const p = new URLSearchParams();
  const types = cat === 'all' ? [...TYPE_IDS.res, ...TYPE_IDS.cons] : TYPE_IDS[cat];
  for (const t of types) p.append('typeId[$in][]', String(t));
  p.set('slug.fr[$search]', slugQuery(q));
  p.set('$limit', '50');
  for (const f of ['id', 'name', 'level', 'iconId', 'typeId']) p.append('$select[]', f);
  return API + '?' + p.toString();
}

interface DbItem { id?: number; name?: { fr?: string }; level?: number; iconId?: number; img?: string; typeId?: number }

/** Résultats DofusDB → items, les plus proches de la recherche d'abord (nom exact, puis début du nom, puis d'un mot). */
export function parseResults(d: { data?: DbItem[] }, q: string): ItemInfo[] {
  const s = slugQuery(q);
  const items = (d.data || [])
    .filter((it) => typeof it.id === 'number' && it.name?.fr && CAT_OF.has(it.typeId!))
    .map((it) => ({
      id: it.id!, name: it.name!.fr!, level: Number(it.level) || 0, cat: CAT_OF.get(it.typeId!)!,
      img: it.img && !/undefined/.test(it.img) ? it.img : `https://api.dofusdb.fr/img/items/${it.iconId}.png`,
    }));
  const rank = (name: string) => {
    const n = slugQuery(name);
    if (n === s) return 0;
    if (n.startsWith(s)) return 1;
    if (n.split(/[ '-]/).some((w) => w.startsWith(s))) return 2;
    return 3;
  };
  return items.sort((a, b) => rank(a.name) - rank(b.name) || a.level - b.level || a.name.localeCompare(b.name, 'fr'));
}

type CacheEntry = { at: number; items: ItemInfo[] };
const memory = new Map<string, ItemInfo[]>();

function readCache(storage: Storage | undefined): Record<string, CacheEntry> {
  try { const v = JSON.parse(storage?.getItem(CACHE_KEY) || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
}

/** Pour les tests : oublie le cache en mémoire. */
export const forgetSearches = () => memory.clear();

export interface SearchDeps { fetch?: typeof fetch; storage?: Storage; now?: number; signal?: AbortSignal }

/** Recherche DofusDB ; [] pour une recherche trop courte. Une erreur réseau remonte (le panneau l'affiche). */
export async function searchItems(q: string, cat: CategoryFilter, deps: SearchDeps = {}): Promise<ItemInfo[]> {
  const s = slugQuery(q);
  if (s.length < MIN_QUERY) return [];
  const key = cat + '|' + s;
  const hit = memory.get(key);
  if (hit) return hit;
  const storage = deps.storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
  const now = deps.now ?? Date.now();
  const cache = readCache(storage);
  const old = cache[key];
  if (old && now - old.at < CACHE_DAYS * 864e5 && Array.isArray(old.items)) { memory.set(key, old.items); return old.items; }
  const r = await (deps.fetch ?? fetch)(searchUrl(q, cat), { signal: deps.signal });
  if (!r.ok) throw new Error('DofusDB ne répond pas (' + r.status + ')');
  const items = parseResults(await r.json(), q);
  memory.set(key, items);
  cache[key] = { at: now, items };
  const keys = Object.keys(cache).sort((a, b) => cache[b].at - cache[a].at).slice(0, CACHE_MAX);
  try { storage?.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(keys.map((k) => [k, cache[k]])))); } catch { /* cache facultatif */ }
  return items;
}
