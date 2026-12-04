// État de l'overlay de forgemagie : l'objet en cours, le compte des runes, le dernier exo passé, et les réglages.
import type { ObsSettings } from '../overlay/captureLoop';
import { compareReadings, DEFAULT_EXO_RULES, type ExoHit, type ExoRules, type ForgeLine, type ForgeReading } from './parse';
import type { Region } from './ocr';

export interface ExoEvent {
  /** Objet sur lequel l'exo est passé. */
  item: string;
  /** « 1 PA », « 2% Dommages distance »… */
  label: string;
  at: number;
}

export interface ForgeState extends ObsSettings {
  item: string;
  lines: ForgeLine[];
  reliquat: number | null;
  /** Runes passées depuis la dernière remise à zéro (une lecture qui change = une rune). */
  runes: number;
  /** Exos voulus passés depuis la dernière remise à zéro. */
  exoCount: number;
  lastExo: ExoEvent | null;
  /** Fenêtre de forgemagie dans la capture du jeu (cadrée une fois dans les réglages). */
  region: Region | null;
  scale: number;
  showLines: boolean;
  fx: boolean;
  /** Titre en haut de la carte. */
  title: string;
  theme: Theme;
  /** Lignes de l'objet affichées au plus. */
  maxLines: number;
  showJet: boolean;
  showReliquat: boolean;
  showRunes: boolean;
  showExos: boolean;
  showLastExo: boolean;
  /** Seuils d'annonce des exos. */
  exoRules: ExoRules;
  /** Durée de l'annonce d'un exo, en secondes. */
  burstSec: number;
  /** Image derrière la carte, en haut (adresse ou image choisie dans le panneau), comme le dragon des Songes. */
  decorImg: string;
  /** Image devant la carte : même taille et même cadrage, seules les parties qui passent par-dessus. */
  decorFrontImg: string;
  /** Largeur des images, en % de la carte. */
  decorSize: number;
  /** Place laissée au-dessus de la carte pour les images, en pixels. */
  decorSpace: number;
  /** Décalage vertical des images, en pixels. */
  decorY: number;
}

export type Theme = 'parchemin' | 'nuit';
export const THEMES: { value: Theme; label: string }[] = [{ value: 'parchemin', label: 'Parchemin' }, { value: 'nuit', label: 'Nuit' }];

export const DEFAULTS: ForgeState = {
  item: '', lines: [], reliquat: null, runes: 0, exoCount: 0, lastExo: null,
  region: null, scale: 100, showLines: true, fx: true,
  title: 'Forgemagie', theme: 'parchemin', maxLines: 8,
  showJet: true, showReliquat: true, showRunes: true, showExos: true, showLastExo: true,
  exoRules: DEFAULT_EXO_RULES, burstSec: 6,
  decorImg: '', decorFrontImg: '', decorSize: 100, decorSpace: 190, decorY: 0,
  obsOn: true, obsPort: 4455, obsPass: '', obsSource: '',
};

export const STORAGE_KEY = 'forge-overlay-v1';

const num = (v: unknown, d: number, min = 0, max = Infinity) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : d;
};
const frac = (v: unknown) => Math.min(1, Math.max(0, Number(v) || 0));

function region(v: unknown): Region | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Region;
  const out = { x: frac(r.x), y: frac(r.y), w: frac(r.w), h: frac(r.h) };
  return out.w > 0.02 && out.h > 0.02 ? out : null;
}

/** Remet d'aplomb un état venu du navigateur (ancienne version, valeur abîmée…). */
export function normalize(s: Partial<ForgeState>): ForgeState {
  const d = DEFAULTS;
  return {
    item: typeof s.item === 'string' ? s.item.slice(0, 60) : d.item,
    lines: Array.isArray(s.lines) ? s.lines.filter((l) => l && typeof l.stat === 'string').slice(0, 20) : d.lines,
    // le reliquat peut être décimal (« 0,8 ») : arrondi au dixième, jamais à l'unité
    reliquat: s.reliquat == null || !Number.isFinite(Number(s.reliquat)) ? null : Math.max(0, Math.round(Number(s.reliquat) * 10) / 10),
    runes: num(s.runes, 0),
    exoCount: num(s.exoCount, 0),
    lastExo: s.lastExo && typeof s.lastExo.label === 'string' ? s.lastExo : null,
    region: region(s.region),
    scale: num(s.scale, d.scale, 50, 200),
    showLines: s.showLines ?? d.showLines,
    fx: s.fx ?? d.fx,
    title: typeof s.title === 'string' ? s.title.slice(0, 30) : d.title,
    theme: THEMES.some((t) => t.value === s.theme) ? s.theme! : d.theme,
    maxLines: num(s.maxLines, d.maxLines, 1, 12),
    showJet: s.showJet ?? d.showJet,
    showReliquat: s.showReliquat ?? d.showReliquat,
    showRunes: s.showRunes ?? d.showRunes,
    showExos: s.showExos ?? d.showExos,
    showLastExo: s.showLastExo ?? d.showLastExo,
    exoRules: Object.fromEntries(Object.entries(d.exoRules).map(([k, v]) => [k, num(s.exoRules?.[k], v, 0, 20)])),
    burstSec: num(s.burstSec, d.burstSec, 2, 30),
    // ancienne option « image devant la carte » : l'image unique passe dans l'emplacement de devant
    decorImg: typeof s.decorImg === 'string' && !(s as { decorFront?: boolean }).decorFront ? s.decorImg : d.decorImg,
    decorFrontImg: typeof s.decorFrontImg === 'string' ? s.decorFrontImg
      : (s as { decorFront?: boolean }).decorFront && typeof s.decorImg === 'string' ? s.decorImg : d.decorFrontImg,
    decorSize: num(s.decorSize, d.decorSize, 20, 250),
    decorSpace: num(s.decorSpace, d.decorSpace, 0, 600),
    decorY: num(s.decorY, d.decorY, -600, 600),
    obsOn: s.obsOn ?? d.obsOn,
    obsPort: num(s.obsPort, d.obsPort, 1, 65535),
    obsPass: typeof s.obsPass === 'string' ? s.obsPass : d.obsPass,
    obsSource: typeof s.obsSource === 'string' ? s.obsSource : d.obsSource,
  };
}

export function loadSaved(): ForgeState {
  try {
    return normalize(JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'));
  } catch {
    return { ...DEFAULTS };
  }
}

export function save(s: ForgeState) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch { /* navigateur sans stockage : tant pis */ }
}

/**
 * Jet de l'objet, en % du jet parfait : moyenne des lignes dont on connaît le maximum (exos exclus).
 * null s'il n'y a rien à mesurer.
 */
export function jetPercent(lines: ForgeLine[]): number | null {
  const base = lines.filter((l) => !l.exo && l.max && l.max > 0);
  if (!base.length) return null;
  return Math.round((base.reduce((t, l) => t + l.value / l.max!, 0) / base.length) * 100);
}

/**
 * Les bornes min/max d'une ligne ne changent pas pendant qu'on forgemage le même objet ; quand la lecture les
 * rate, on reprend celles déjà connues.
 */
function keepBounds(prev: ForgeLine[], next: ForgeLine[]): ForgeLine[] {
  const known = new Map(prev.filter((l) => l.max != null).map((l) => [l.stat + (l.pct ? '%' : ''), l]));
  return next.map((l) => {
    const k = known.get(l.stat + (l.pct ? '%' : ''));
    return l.max == null && k && !l.exo ? { ...l, min: k.min, max: k.max } : l;
  });
}

export interface Applied {
  patch: Partial<ForgeState>;
  exos: ExoHit[];
}

/** Ce que change une lecture confirmée : lignes, runes comptées, exo passé. */
export function applyReading(state: ForgeState, prev: ForgeReading | null, r: ForgeReading, now: number): Applied {
  const ev = compareReadings(prev, r, state.exoRules);
  const item = r.item || prev?.item || state.item;
  const patch: Partial<ForgeState> = {
    item,
    lines: keepBounds(prev ? state.lines : [], r.lines),
    reliquat: r.reliquat ?? state.reliquat,
  };
  if (ev.rune) patch.runes = state.runes + 1;
  if (ev.exos.length) {
    patch.exoCount = state.exoCount + ev.exos.length;
    patch.lastExo = { item, label: ev.exos.map((e) => e.label).join(' + '), at: now };
  }
  return { patch, exos: ev.exos };
}

/** Démo : un objet qu'on forgemage, et un exo PA de temps en temps. */
export const DEMO_STATE: ForgeState = {
  ...DEFAULTS,
  obsOn: false,
  item: 'Amulette du Cycloïde',
  reliquat: 3,
  runes: 37,
  exoCount: 1,
  lastExo: { item: 'Cape Bouffante', label: '1 PM', at: Date.now() - 3 * 3600e3 },
  lines: [
    { stat: 'Vitalité', value: 384, pct: false, min: 351, max: 400, exo: false },
    { stat: 'Force', value: 55, pct: false, min: 41, max: 60, exo: false },
    { stat: 'Intelligence', value: 60, pct: false, min: 41, max: 60, exo: false },
    { stat: 'Sagesse', value: 27, pct: false, min: 21, max: 30, exo: false },
    { stat: 'PA', value: 1, pct: false, min: 1, max: 1, exo: false },
    { stat: 'Dommages Terre', value: 11, pct: false, min: 8, max: 12, exo: false },
  ],
};

/** Probabilité d'un exo à chaque rune de la démo. */
export const DEMO_EXO = 1 / 12;

/** Un pas de la démo : une rune passe ; de temps en temps, l'exo PM. */
export function demoStep(s: ForgeState, roll: number): { state: ForgeState; exo: boolean } {
  const lines = s.lines.filter((l) => !l.exo).map((l) => {
    if (!l.max || l.max <= 1) return l;
    const delta = Math.round((roll * 7919) % 3) - 1;
    return { ...l, value: Math.max(l.min ?? 0, Math.min(l.max, l.value + delta)) };
  });
  const exo = roll < DEMO_EXO;
  if (exo) lines.push({ stat: 'PM', value: 1, pct: false, min: null, max: null, exo: true });
  const next = { ...s, lines, runes: s.runes + 1 };
  if (exo) Object.assign(next, { exoCount: s.exoCount + 1, lastExo: { item: s.item, label: '1 PM', at: Date.now() } });
  return { state: next, exo };
}
