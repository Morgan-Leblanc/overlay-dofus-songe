// Rapprochement flou entre un texte lu par l'OCR et les noms des items suivis.
// Même normalisation que les légendes (src/overlay/legends.ts) : sans accents, en minuscules, ponctuation en espaces.
import { norm } from '../overlay/legends';

export { norm };

/** Distance de Levenshtein (insertions, suppressions, substitutions), arrêtée tôt au-delà de `max`. */
export function levenshtein(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Fautes de lecture tolérées pour un nom de cette longueur : aucune sur un nom très court (« Blé »). */
export function tolerance(len: number) {
  if (len <= 4) return 0;
  if (len <= 8) return 1;
  return Math.min(3, 1 + Math.floor(len / 10));
}

/** Les chiffres d'une ligne (heure, quantité), avec les confusions de l'OCR corrigées dans les nombres (« l4:O2 » → 1402). */
export function digitsOf(t: string) {
  return norm(t).split(' ').filter((w) => /\d/.test(w) && /^[0-9ilosz|]+$/.test(w))
    .map((w) => w.replace(/[il|]/g, '1').replace(/o/g, '0').replace(/s/g, '5').replace(/z/g, '2')).join(' ');
}

/**
 * Deux lignes de chat « identiques » malgré le bruit de l'OCR : 85 % des caractères en commun, et les mêmes nombres
 * (« 4 Blé » à 14:00 et « 50 Blé » à 13:00 sont deux lignes différentes, même si elles se ressemblent).
 */
export function similar(a: string, b: string) {
  const x = norm(a), y = norm(b);
  if (x === y) return true;
  const dx = digitsOf(a), dy = digitsOf(b);
  if (dx !== dy && !(dx.length >= 8 && levenshtein(dx, dy, 1) <= 1)) return false;
  const len = Math.max(x.length, y.length);
  if (!len) return true;
  const max = Math.floor(len * 0.15);
  return levenshtein(x, y, max) <= max;
}

export interface Named { id: number; name: string }
export interface Found<T extends Named> { item: T; /** Position du nom dans la ligne, en mots. */ start: number; end: number; dist: number }

/**
 * Cherche dans une ligne (déjà normalisée, découpée en mots) le nom d'un des items suivis.
 * On compare chaque nom à des fenêtres de mots de même taille (± 1 mot : un espace lu en trop ou en moins).
 * Le nom le plus long l'emporte (« Bois de Frêne » plutôt que « Frêne »), puis le plus proche.
 */
export function findItem<T extends Named>(words: string[], items: T[]): Found<T> | null {
  let best: Found<T> | null = null;
  for (const item of items) {
    const key = norm(item.name);
    if (!key) continue;
    const n = key.split(' ').length;
    const tol = tolerance(key.length);
    for (let size = Math.max(1, n - 1); size <= n + 1; size++) {
      for (let s = 0; s + size <= words.length; s++) {
        const chunk = words.slice(s, s + size).join(' ');
        // un mot collé (« deFrene ») ou coupé : on compare aussi sans les espaces
        const d = Math.min(levenshtein(chunk, key, tol), levenshtein(chunk.replace(/ /g, ''), key.replace(/ /g, ''), tol));
        if (d > tol) continue;
        const better = !best || key.length > norm(best.item.name).length || (key.length === norm(best.item.name).length && d < best.dist);
        if (better) best = { item, start: s, end: s + size, dist: d };
      }
    }
  }
  return best;
}
