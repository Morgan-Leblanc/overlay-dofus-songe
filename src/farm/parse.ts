// Lecture des gains dans les lignes du chat : « Vous avez obtenu 12 'Blé'. », « Vous avez récolté 7 Frêne », « +5 Ortie »…
// Les formats supposés (à valider sur de vraies captures) sont décrits dans docs/overlay-farm.md.
import { fixNum } from '../overlay/banner';
import { findItem, levenshtein, norm, type Named } from './match';

const TIME = /^\s*[[(]\s*\d{1,2}\s*[:.h]\s*\d{2}(?:\s*[:.]\s*\d{2})?\s*[\])]/;
/** « [12:34] (Commerce) Pseudo : … », « [12:34] Pseudo : … » : une ligne écrite par un joueur. */
const PLAYER_AFTER_TIME = /^\s*[[(]\s*\d{1,2}\s*[:.h]\s*\d{2}(?:\s*[:.]\s*\d{2})?\s*[\])]\s*(\([^)]{2,20}\)|\[[^\]]{2,20}\]|[^:[\]]{2,24}\s?:\s)/;
/** Sans horodatage : « (Commerce) … », « Pseudo : … ». */
const PLAYER_NO_TIME = /^\s*(\([^)]{2,20}\)|\[[^\]]{2,20}\]\s*[^:]{0,24}:|[^:[\]]{2,24}\s?:\s)/;

const GAIN_WORDS = ['obtenu', 'obtenus', 'obtenue', 'obtenues', 'recolte', 'recoltes', 'recoltee', 'recoltees', 'gagne', 'gagnes', 'ramasse', 'ramasses', 'recu', 'recus', 'butin'];
const LOSS_WORDS = ['perdu', 'perdus', 'perdue', 'vendu', 'vendus', 'achete', 'achetes', 'depose', 'deposes', 'retire', 'retires', 'echange', 'echanges', 'donne', 'donnes', 'utilise', 'utilises', 'consomme', 'consommes', 'jete', 'jetes', 'detruit', 'detruits', 'vente'];

/** Un mot proche (une faute de lecture au plus pour les mots de 5 lettres et plus) d'un mot de la liste. */
const near = (w: string, list: string[]) => list.some((k) => (k.length >= 5 ? levenshtein(w, k, 1) <= 1 : w === k));

/**
 * Lignes d'information du jeu (les autres sont écrites par des joueurs), reprise du filtre des légendes de la
 * première version de l'overlay : une ligne horodatée suivie d'un canal « (…) » ou d'un « Pseudo : » est d'un joueur,
 * ses lignes de suite (sans horodatage) aussi. Une légende ou une ressource mise en vente dans le chat ne compte pas.
 */
export function infoMask(lines: string[]): boolean[] {
  let player = false;
  return lines.map((line) => {
    if (/^\s*\//.test(line)) return false;   // commande tapée
    if (TIME.test(line)) player = PLAYER_AFTER_TIME.test(line) && !gainBeforeColon(line);
    else if (PLAYER_NO_TIME.test(line) && !gainBeforeColon(line)) player = true;
    else if (/^\s*vous\b/i.test(line) || /^\s*\+\s?\d/.test(line)) player = false;
    return !player;
  });
}

/** « Vous avez obtenu : 3 Blé » n'est pas un « Pseudo : … ». */
function gainBeforeColon(line: string) {
  const head = norm(line.split(':').slice(0, -1).join(' ').replace(TIME, ''));
  return /^vous\b/.test(head.replace(/^\d+\s+\d+\s*/, '')) || head.split(' ').some((w) => near(w, GAIN_WORDS));
}

/** Un nombre lu par l'OCR (« l2 » → 12, « x5 » → 5, « 5x » → 5) ; NaN si ce n'en est pas un. */
export function readQty(word: string): number {
  const m = /^x?([0-9IlOoSsZB|]{1,5})x?$/i.exec(word);
  if (!m || !/\d/.test(m[1])) return NaN;
  return fixNum(m[1]);
}

const FILLER = new Set(['x', 'de', 'd', 'fois', 'du', 'des']);

/** Quantité autour du nom : juste devant (« 12 Blé », « 12 x Blé ») ou juste après (« Blé x12 », « Blé (x 12) »). */
function quantity(words: string[], start: number, end: number): number {
  for (let i = start - 1; i >= Math.max(0, start - 3); i--) {
    const q = readQty(words[i]);
    if (Number.isFinite(q)) return q;
    if (!FILLER.has(words[i])) break;
  }
  for (let i = end; i < Math.min(words.length, end + 3); i++) {
    const q = readQty(words[i]);
    // après le nom, seulement la forme « x12 » / « x 12 » (un nombre seul pourrait être autre chose)
    if (Number.isFinite(q) && (words[i].startsWith('x') || words[i - 1] === 'x')) return q;
    if (!FILLER.has(words[i])) break;
  }
  return 1;
}

export interface Gain<T extends Named = Named> { item: T; qty: number; line: string }

/**
 * Un gain lu dans une ligne : un verbe de gain (« obtenu », « récolté »… ou un « +N » en tête), un item suivi,
 * une quantité (1 si aucune). Une perte, une vente ou un échange ne compte jamais.
 */
export function parseGain<T extends Named>(line: string, items: T[]): Gain<T> | null {
  const text = line.replace(TIME, ' ');
  const words = norm(text).split(' ').filter(Boolean);
  if (!words.length || words.some((w) => near(w, LOSS_WORDS))) return null;
  const plus = /(^|\s)\+\s?[0-9Il]/.test(text);
  const verb = words.findIndex((w) => near(w, GAIN_WORDS));
  if (!plus && verb < 0) return null;
  const found = findItem(words, items);
  // le verbe vient avant le nom (« Vous avez obtenu 3 Blé » ; pas « Le Blé est prêt à être récolté »)
  if (!found || (!plus && verb > found.start)) return null;
  const qty = quantity(words, found.start, found.end);
  if (!(qty >= 1 && qty <= 9999)) return null;
  return { item: found.item, qty, line };
}

/** Les gains des lignes nouvelles, en ignorant celles écrites par des joueurs. */
export function gainsIn<T extends Named>(lines: string[], fresh: Set<number>, items: T[]): Gain<T>[] {
  const info = infoMask(lines);
  const out: Gain<T>[] = [];
  lines.forEach((l, i) => {
    if (!fresh.has(i) || !info[i]) return;
    const g = parseGain(l, items);
    if (g) out.push(g);
  });
  return out;
}
