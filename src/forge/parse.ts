// Ce qu'on lit dans la fenêtre de forgemagie : l'objet, ses lignes, le reliquat ; et ce qu'on en déduit (exo passé).
import { matchStat, STATS, type StatDef } from './stats';

export type LineColor = 'blue' | 'green' | 'red' | 'other';

export interface ForgeLine {
  stat: string;
  value: number;
  pct: boolean;
  /** Bornes du jet de base de l'objet ; absentes sur une ligne exo. */
  min: number | null;
  max: number | null;
  /** Ligne écrite en bleu : un exo. */
  exo: boolean;
}

export interface ForgeReading {
  item: string;
  lines: ForgeLine[];
  reliquat: number | null;
}

/** Une ligne du tableau lue par l'OCR, avec la couleur de son texte. */
export interface RawLine { text: string; color: LineColor }

const NUM = /^-?\d+%?$/;

/**
 * Une ligne du tableau « Min Max Effets Modif. » : « 351 400 ♥ 400 Vitalité », « 8% Résistance Feu »,
 * « @1PA » (icône et nombre collés). La valeur est le nombre juste devant le nom ; min et max, les deux nombres d'avant.
 */
export function parseRow(raw: RawLine): ForgeLine | null {
  const text = raw.text.replace(/[|[\]{}()«»“”"‘’]/g, ' ');
  // un nombre (éventuellement collé à une icône lue comme « @ ») suivi d'un nom
  const re = /(-?\d+)\s*(%?)\s*([A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’ .:-]*)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const pct = m[2] === '%';
    const stat: StatDef | null = matchStat(m[3], pct);
    if (!stat) continue;
    const before = text.slice(0, m.index).split(/\s+/).filter((t) => NUM.test(t));
    const nums = before.map((t) => parseInt(t, 10));
    // bornes douteuses (« 50 » lu « so », icône lue comme un chiffre…) : on les oublie plutôt que fausser le jet
    const ok = nums.length >= 2 && nums[0] <= nums[1];
    const [min, max] = ok ? [nums[0], nums[1]] : [null, null];
    // un exo s'écrit en bleu et n'a pas de bornes (« - - ») : une ligne de base bleutée (« 1 1 ★ 1 PA ») n'en est pas un
    return { stat: stat.name, value: parseInt(m[1], 10), pct: pct || !!stat.pct, min, max, exo: raw.color === 'blue' && nums.length < 2 };
  }
  return null;
}

/** Métier et niveau du personnage, écrits en majuscules près du nom de l'objet : jamais un nom d'objet. */
const NOT_ITEM = /^(niv|[a-zà-ÿ]*mage[rs]?|[a-zà-ÿ]*magie|fa[cç]onnage|reliquat)$/i;

/** Nom de l'objet, en tête de l'historique (« AMULETTE DU / CYCLOÏDE ») : majuscules remises en forme ; « » si rien de sûr. */
export function parseItem(text: string): string {
  const words = text.split(/\s+/).map((w) => w.replace(/[^A-Za-zÀ-ÿ'’-]/g, '').replace(/^[-'’]+|[-'’]+$/g, ''))
    .filter((w) => w.length >= 2 && w === w.toUpperCase() && /[A-ZÀ-Ý]/.test(w) && !NOT_ITEM.test(w));
  if (!words.some((w) => w.length >= 4)) return '';
  const name = words.join(' ').toLowerCase();
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** « reliquat : 12 » → 12 ; « reliquat : 0,8 » → 0.8. */
export function parseReliquat(text: string): number | null {
  const m = /r[eé]?l[il1]?q\w*\s*:?\s*(\d+(?:[.,]\d+)?)/i.exec(text);
  return m ? parseFloat(m[1].replace(',', '.')) : null;
}

export interface ExoHit { stat: string; value: number; pct: boolean; label: string }

/** Seuil d'annonce par caractéristique (0 : jamais annoncé), réglable dans le panneau. */
export type ExoRules = Record<string, number>;

const STAT_BY_NAME = new Map(STATS.filter((s) => s.exoFrom).map((s) => [s.name, s]));

/** Par défaut : PA, PM, PO dès 1, et 2 % ou plus de dommages distance ou aux sorts. */
export const DEFAULT_EXO_RULES: ExoRules = Object.fromEntries([...STAT_BY_NAME.values()].map((s) => [s.name, s.exoFrom!]));

/** Les exos qui nous intéressent, selon les seuils choisis. */
export function wantedExos(lines: ForgeLine[], rules: ExoRules = DEFAULT_EXO_RULES): ExoHit[] {
  const hits: ExoHit[] = [];
  for (const l of lines) {
    if (!l.exo) continue;
    const def = STAT_BY_NAME.get(l.stat);
    const from = rules[l.stat] ?? 0;
    if (!def || from <= 0 || l.value < from) continue;
    const label = def.pct ? `${l.value}${def.short}` : `${l.value} ${def.short}`;
    hits.push({ stat: l.stat, value: l.value, pct: !!def.pct, label });
  }
  return hits;
}

/** Empreinte d'une lecture : deux lectures identiques de suite valent confirmation. */
export function readingKey(r: ForgeReading) {
  return r.lines.map((l) => `${l.stat}:${l.value}${l.pct ? '%' : ''}${l.exo ? '*' : ''}`).join('|');
}

/** Accepte une lecture quand elle revient deux fois de suite (une capture floue ne compte pas). */
export class ForgeFilter {
  private pending = '';
  private confirmed = '';
  push(r: ForgeReading): ForgeReading | null {
    const key = readingKey(r);
    if (!r.lines.length) { this.pending = ''; return null; }
    if (key !== this.pending) { this.pending = key; return null; }
    if (key === this.confirmed) return null;
    this.confirmed = key;
    return r;
  }
}

export interface ForgeEvents {
  /** Une rune est passée : les valeurs ont bougé depuis la lecture précédente. */
  rune: boolean;
  /** Exos voulus apparus depuis la lecture précédente. */
  exos: ExoHit[];
}

/**
 * Compare deux lectures confirmées. La toute première sert de point de départ : un objet déjà exo à l'ouverture
 * de la forge n'est pas annoncé.
 */
export function compareReadings(prev: ForgeReading | null, next: ForgeReading, rules: ExoRules = DEFAULT_EXO_RULES): ForgeEvents {
  if (!prev) return { rune: false, exos: [] };
  const values = (r: ForgeReading) => new Map(r.lines.map((l) => [l.stat + (l.pct ? '%' : ''), l.value]));
  const a = values(prev), b = values(next);
  // une rune ne touche que quelques lignes : si presque tout change, c'est un autre objet
  let changed = 0, common = 0;
  for (const [k, v] of b) if (a.has(k)) { common++; if (a.get(k) !== v) changed++; }
  for (const k of a.keys()) if (!b.has(k)) changed++;
  for (const k of b.keys()) if (!a.has(k)) changed++;
  const sameItem = common >= Math.min(a.size, b.size) * 0.6;
  if (!sameItem) return { rune: false, exos: [] };
  const before = new Set(wantedExos(prev.lines, rules).map((h) => h.label));
  return { rune: changed > 0, exos: wantedExos(next.lines, rules).filter((h) => !before.has(h.label)) };
}
