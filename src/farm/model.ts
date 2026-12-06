// État de l'overlay Farm : les items suivis (compteur, objectif), les zones lues dans la capture, la connexion OBS.
// Gardé dans le navigateur d'OBS ; l'apparence vient de l'atelier (page Mon overlay), comme les autres overlays.
import type { ObsSettings } from '../overlay/captureLoop';
import type { Region } from '../forge/ocr';
import type { Category, ItemInfo } from './dofusdb';
import type { Gain } from './parse';
import { FARM_DISPLAY, type FarmDisplayKey } from '../lib/style';

export interface FarmItem extends ItemInfo {
  count: number;
  /** Objectif (0 : pas d'objectif, seul le compteur s'affiche). */
  goal: number;
  /** Dernier gain, pour l'animation « +N » (rejouée quand `at` change). */
  lastGain: { n: number; at: number } | null;
}

export interface FarmState extends ObsSettings {
  items: FarmItem[];
  /** Zones lues dans la capture (la première : le chat), en fractions de la capture. */
  regions: Region[];
  /** Fenêtre de fin de combat (« Combat terminé »), cadrée pour compter le butin ; null : pas lue. */
  combat: Region | null;
  /** Empreinte du dernier combat compté : un rechargement de la source ne le recompte pas. */
  lastFight: string;
  /** Comptage automatique par lecture du chat (et de la fenêtre de fin de combat). */
  autoCount: boolean;
  /** Dernière ligne comptée, montrée dans le panneau pour vérifier la lecture. */
  lastLine: string;
  /** Cases d'affichage cochées dans le panneau d'OBS sans clé personnelle (avec une clé : dans l'apparence de la clé). */
  display: Partial<Record<FarmDisplayKey, boolean>>;
}

export const MAX_ITEMS = 8;
export const MAX_REGIONS = 2;
export const MAX_COUNT = 9_999_999;
export const STORAGE_KEY = 'farm-overlay-v1';

export const DEFAULTS: FarmState = {
  items: [], regions: [], combat: null, lastFight: '', autoCount: true, lastLine: '', display: {},
  obsOn: true, obsPort: 4455, obsPass: '', obsSource: '',
};

const int = (v: unknown, d: number, min = 0, max = MAX_COUNT) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : d;
};
const frac = (v: unknown) => Math.min(1, Math.max(0, Number(v) || 0));
const CATS: Category[] = ['res', 'cons'];
/** Icône DofusDB (ou chemin du site pour la démo) ; rien d'autre. */
const cleanImg = (s: unknown) => (typeof s === 'string' && /^(https:\/\/api\.dofusdb\.fr\/img\/items\/\d+\.png|\/[\w/.-]+)$/.test(s) ? s : '');

function item(v: unknown): FarmItem | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Partial<FarmItem>;
  if (!Number.isInteger(o.id) || typeof o.name !== 'string' || !o.name.trim()) return null;
  const g = o.lastGain;
  return {
    id: o.id!, name: o.name.slice(0, 80), level: int(o.level, 0, 0, 300), img: cleanImg(o.img),
    cat: CATS.includes(o.cat as Category) ? o.cat! : 'res',
    count: int(o.count, 0), goal: int(o.goal, 0),
    lastGain: g && Number.isFinite(g.n) && Number.isFinite(g.at) ? { n: int(g.n, 1, -MAX_COUNT), at: Number(g.at) } : null,
  };
}

function region(v: unknown): Region | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Region;
  const out = { x: frac(r.x), y: frac(r.y), w: frac(r.w), h: frac(r.h) };
  return out.w > 0.02 && out.h > 0.02 ? out : null;
}

function display(v: unknown): FarmState['display'] {
  const out: FarmState['display'] = {};
  if (!v || typeof v !== 'object') return out;
  for (const [k] of FARM_DISPLAY) {
    const b = (v as Record<string, unknown>)[k];
    if (typeof b === 'boolean') out[k] = b;
  }
  return out;
}

/** Remet d'aplomb un état venu du navigateur (ancienne version, valeur abîmée…). */
export function normalize(s: Partial<FarmState>): FarmState {
  const d = DEFAULTS;
  const items: FarmItem[] = [];
  for (const raw of Array.isArray(s.items) ? s.items : []) {
    const it = item(raw);
    if (it && !items.some((x) => x.id === it.id) && items.length < MAX_ITEMS) items.push(it);
  }
  return {
    items,
    regions: (Array.isArray(s.regions) ? s.regions : []).map(region).filter((r): r is Region => !!r).slice(0, MAX_REGIONS),
    combat: region(s.combat),
    lastFight: typeof s.lastFight === 'string' ? s.lastFight.slice(0, 200) : d.lastFight,
    autoCount: s.autoCount ?? d.autoCount,
    lastLine: typeof s.lastLine === 'string' ? s.lastLine.slice(0, 160) : d.lastLine,
    display: display(s.display),
    obsOn: s.obsOn ?? d.obsOn,
    obsPort: int(s.obsPort, d.obsPort, 1, 65535),
    obsPass: typeof s.obsPass === 'string' ? s.obsPass : d.obsPass,
    obsSource: typeof s.obsSource === 'string' ? s.obsSource : d.obsSource,
  };
}

export function parseSaved(raw: string | null): FarmState {
  try { return normalize(JSON.parse(raw || '{}')); } catch { return { ...DEFAULTS }; }
}
export function loadSaved(): FarmState {
  try { return parseSaved(localStorage.getItem(STORAGE_KEY)); } catch { return { ...DEFAULTS }; }
}
export function save(s: FarmState) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch { /* navigateur sans stockage : tant pis */ }
}

// ---------- modifications ----------
export function addItem(s: FarmState, info: ItemInfo): Partial<FarmState> {
  if (s.items.length >= MAX_ITEMS || s.items.some((i) => i.id === info.id)) return {};
  return { items: [...s.items, { ...info, count: 0, goal: 0, lastGain: null }] };
}
export const removeItem = (s: FarmState, id: number): Partial<FarmState> => ({ items: s.items.filter((i) => i.id !== id) });
export const patchItem = (s: FarmState, id: number, p: Partial<FarmItem>): Partial<FarmState> =>
  ({ items: s.items.map((i) => (i.id === id ? { ...i, ...p } : i)) });

/** +N (ou −N) sur un item ; un gain positif rejoue l'animation « +N ». */
export function bump(s: FarmState, id: number, n: number, now: number): Partial<FarmState> {
  return {
    items: s.items.map((i) => {
      if (i.id !== id) return i;
      const count = Math.max(0, Math.min(MAX_COUNT, i.count + n));
      return { ...i, count, lastGain: n > 0 ? { n, at: now } : i.lastGain };
    }),
  };
}

/** Gains lus dans le chat ou dans la fenêtre de fin de combat : additionnés par item (deux lignes « Blé » dans la même capture font un seul +N). */
export function applyGains(s: FarmState, gains: Gain[], now: number): Partial<FarmState> {
  if (!gains.length) return {};
  const sum = new Map<number, number>();
  for (const g of gains) sum.set(g.item.id, (sum.get(g.item.id) ?? 0) + g.qty);
  let next: FarmState = s;
  for (const [id, n] of sum) next = { ...next, ...bump(next, id, n, now) };
  return { items: next.items, lastLine: gains[gains.length - 1].line.trim().slice(0, 160) };
}

export const resetCounts = (s: FarmState): Partial<FarmState> => ({ items: s.items.map((i) => ({ ...i, count: 0, lastGain: null })) });

/** Progression vers l'objectif, entre 0 et 1 (null sans objectif). */
export const progress = (i: Pick<FarmItem, 'count' | 'goal'>) => (i.goal > 0 ? Math.min(1, i.count / i.goal) : null);

// ---------- démo (page d'accueil, aperçu de l'atelier) ----------
const icon = (n: number) => `https://api.dofusdb.fr/img/items/${n}.png`;
export const DEMO_STATE: FarmState = {
  ...DEFAULTS,
  obsOn: false,
  items: [
    { id: 289, name: 'Blé', level: 1, img: icon(34009), cat: 'res', count: 124, goal: 500, lastGain: null },
    { id: 303, name: 'Bois de Frêne', level: 1, img: icon(38017), cat: 'res', count: 87, goal: 200, lastGain: null },
    { id: 421, name: 'Ortie', level: 1, img: icon(36642), cat: 'res', count: 41, goal: 0, lastGain: null },
    { id: 548, name: 'Potion de Rappel', level: 10, img: icon(12017), cat: 'cons', count: 6, goal: 10, lastGain: null },
  ],
};

/**
 * Un pas de la démo : un item au hasard gagne quelques unités ; de temps en temps (roll ≥ 0,8), une fin de combat
 * où deux items tombent en même temps (même instant, comme le butin lu dans la fenêtre « Combat terminé »).
 */
export function demoStep(s: FarmState, roll: number, now: number): FarmState {
  if (!s.items.length) return s;
  const first = Math.floor(roll * s.items.length) % s.items.length;
  const picks = roll >= 0.8 && s.items.length > 1 ? [first, (first + 1) % s.items.length] : [first];
  let next = s;
  picks.forEach((idx, k) => {
    const n = 1 + Math.floor((roll * 977 + k * 3) % 5);
    next = { ...next, ...bump(next, s.items[idx].id, n, now) };
  });
  // la démo repart de zéro quand un objectif est atteint, pour que la barre reste vivante
  return { ...next, items: next.items.map((i) => (i.goal && i.count >= i.goal ? { ...i, count: 0 } : i)) };
}
