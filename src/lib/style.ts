// Apparence des overlays réglée dans l'atelier (page Mon overlay) : police, couleurs, tailles, cases visibles.
// Elle est enregistrée sur la clé (api/style.js) et l'overlay la relit ; Interagir dans OBS ne règle plus l'apparence.
// Une couleur vide = celle du thème.
import { useEffect, useState, type CSSProperties } from 'react';

export type StyleKind = 'songes' | 'forge' | 'farm';

export const FONTS = [
  { value: 'rubik', label: 'Rubik', family: "'Rubik'", google: 'Rubik:wght@500;600;700;800' },
  { value: 'lexend', label: 'Lexend', family: "'Lexend'", google: 'Lexend:wght@500;600;700;800' },
  { value: 'archivo', label: 'Archivo', family: "'Archivo'", google: 'Archivo:wght@500;700;800;900' },
  { value: 'fredoka', label: 'Fredoka', family: "'Fredoka'", google: 'Fredoka:wght@500;600;700' },
  { value: 'baloo', label: 'Baloo', family: "'Baloo 2'", google: 'Baloo+2:wght@500;600;700;800' },
  { value: 'grenze', label: 'Grenze', family: "'Grenze'", google: 'Grenze:wght@500;600;700;800' },
  { value: 'space', label: 'Space Grotesk', family: "'Space Grotesk'", google: 'Space+Grotesk:wght@500;600;700' },
  { value: 'bungee', label: 'Bungee', family: "'Bungee'", google: 'Bungee' },
] as const;
export type FontId = (typeof FONTS)[number]['value'];

type Field =
  | { t: 'bool' }
  | { t: 'num'; min: number; max: number }
  | { t: 'color' }
  | { t: 'text'; max: number }
  | { t: 'enum'; values: readonly string[] };

const FONT_FIELD: Field = { t: 'enum', values: FONTS.map((f) => f.value) };
const COMMON = {
  font: FONT_FIELD, scale: { t: 'num', min: 50, max: 200 }, fx: { t: 'bool' },
  cardColor: { t: 'color' }, textColor: { t: 'color' }, frameColor: { t: 'color' }, accentColor: { t: 'color' },
} satisfies Record<string, Field>;

export const SONGES_SCHEMA = {
  ...COMMON,
  showLeg: { t: 'bool' }, showLast: { t: 'bool' }, showChests: { t: 'bool' }, clawLeg: { t: 'bool' },
  chestLabel: { t: 'text', max: 16 },
  reveColor: { t: 'color' }, paradoxeColor: { t: 'color' }, cauchemarColor: { t: 'color' },
  imgSize: { t: 'num', min: 20, max: 250 }, imgSpace: { t: 'num', min: 0, max: 600 }, imgY: { t: 'num', min: -300, max: 300 },
} satisfies Record<string, Field>;

export const FORGE_SCHEMA = {
  ...COMMON,
  title: { t: 'text', max: 30 }, theme: { t: 'enum', values: ['parchemin', 'nuit'] },
  maxLines: { t: 'num', min: 1, max: 12 }, burstSec: { t: 'num', min: 2, max: 30 },
  showLines: { t: 'bool' }, showJet: { t: 'bool' }, showReliquat: { t: 'bool' }, showRunes: { t: 'bool' }, showExos: { t: 'bool' }, showLastExo: { t: 'bool' },
  exoColor: { t: 'color' },
  decorSize: { t: 'num', min: 20, max: 250 }, decorSpace: { t: 'num', min: 0, max: 600 }, decorY: { t: 'num', min: -300, max: 300 },
} satisfies Record<string, Field>;

/** Overlay Farm : thème, disposition, ce que montre chaque item. */
export const FARM_SCHEMA = {
  ...COMMON,
  title: { t: 'text', max: 30 }, theme: { t: 'enum', values: ['parchemin', 'nuit'] }, layout: { t: 'enum', values: ['liste', 'grille'] },
  showGoal: { t: 'bool' }, showBar: { t: 'bool' }, showIcons: { t: 'bool' }, showLevel: { t: 'bool' },
  /** Vitrine : les images des items suivis en éventail au-dessus de la carte. */
  vitrine: { t: 'bool' },
  /** Mise en valeur de l'item qui vient de tomber : sa ligne s'éclaire, il passe au centre de la vitrine. */
  highlight: { t: 'bool' },
} satisfies Record<string, Field>;

type ValueOf<F> = F extends { t: 'bool' } ? boolean : F extends { t: 'num' } ? number : string;
type StyleOf<S> = { [K in keyof S]: ValueOf<S[K]> };
export type SongesStyle = StyleOf<typeof SONGES_SCHEMA> & { font: FontId };
export type ForgeStyle = StyleOf<typeof FORGE_SCHEMA> & { font: FontId; theme: 'parchemin' | 'nuit' };

export type FarmStyle = StyleOf<typeof FARM_SCHEMA> & { font: FontId; theme: 'parchemin' | 'nuit'; layout: 'liste' | 'grille' };

const COLORS_OFF = { cardColor: '', textColor: '', frameColor: '', accentColor: '' };
export const SONGES_STYLE: SongesStyle = {
  font: 'rubik', scale: 100, fx: true, ...COLORS_OFF,
  showLeg: true, showLast: true, showChests: true, clawLeg: false, chestLabel: 'Coffres',
  reveColor: '', paradoxeColor: '', cauchemarColor: '',
  imgSize: 100, imgSpace: 190, imgY: 0,
};
export const FORGE_STYLE: ForgeStyle = {
  font: 'rubik', scale: 100, fx: true, ...COLORS_OFF,
  title: 'Forgemagie', theme: 'parchemin', maxLines: 8, burstSec: 6,
  showLines: true, showJet: true, showReliquat: true, showRunes: true, showExos: true, showLastExo: true,
  exoColor: '', decorSize: 100, decorSpace: 190, decorY: 0,
};

export const FARM_STYLE: FarmStyle = {
  font: 'rubik', scale: 100, fx: true, ...COLORS_OFF,
  title: 'Farm', theme: 'nuit', layout: 'liste', showGoal: true, showBar: true, showIcons: true, showLevel: false, vitrine: false, highlight: true,
};

export type FarmDisplayKey = 'vitrine' | 'highlight' | 'showGoal' | 'showBar' | 'showIcons' | 'showLevel' | 'fx';
/**
 * Cases d'affichage du Farm : les mêmes dans l'atelier du site (onglet Farm) et dans le panneau d'OBS (Interagir),
 * pour que les deux restent d'accord.
 */
export const FARM_DISPLAY: [FarmDisplayKey, string][] = [
  ['vitrine', 'Vitrine des items'], ['highlight', "Mettre en valeur l'item qui drop"],
  ['showGoal', 'Objectif'], ['showBar', 'Barre de progression'], ['showIcons', 'Icônes'], ['showLevel', 'Niveau'], ['fx', 'Animations'],
];

const HEX = /^#[0-9a-f]{6}$/i;

/** Garde, champ par champ, ce qui est valide ; le reste prend la valeur par défaut. */
function normalize<T extends Record<string, unknown>>(schema: Record<string, Field>, defaults: T, raw: unknown): T {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const out: Record<string, unknown> = { ...defaults };
  for (const [k, f] of Object.entries(schema)) {
    const v = src[k];
    if (f.t === 'bool' && typeof v === 'boolean') out[k] = v;
    else if (f.t === 'num' && typeof v === 'number' && Number.isFinite(v)) out[k] = Math.max(f.min, Math.min(f.max, Math.round(v)));
    else if (f.t === 'color' && typeof v === 'string' && (v === '' || HEX.test(v))) out[k] = v.toLowerCase();
    else if (f.t === 'text' && typeof v === 'string') out[k] = v.replace(/[<>]/g, '').slice(0, f.max);
    else if (f.t === 'enum' && typeof v === 'string' && f.values.includes(v)) out[k] = v;
  }
  return out as T;
}
export const songesStyle = (raw: unknown) => normalize(SONGES_SCHEMA, SONGES_STYLE, raw);

/** Les overlays réunis dans l'overlay multi, dans l'ordre de priorité par défaut (les écrans de donjon et de forge avant le farm). */
export const MULTI_MODES = ['songes', 'forge', 'farm'] as const;
export type MultiMode = (typeof MULTI_MODES)[number];
export const DEFAULT_ORDER = MULTI_MODES.join(',');

/** Overlay multi : ce qu'il montre par défaut, qui passe en premier, comment il bascule. */
export const MULTI_SCHEMA = {
  defaultMode: { t: 'enum', values: [...MULTI_MODES, 'rien'] },
  transition: { t: 'enum', values: ['fondu', 'glisse', 'aucune'] },
  backSec: { t: 'num', min: 2, max: 30 },
} satisfies Record<string, Field>;
export interface MultiStyle {
  defaultMode: MultiMode | 'rien';
  /**
   * Ordre de priorité quand plusieurs écrans sont lus en même temps, du premier au dernier (« songes,forge,farm »).
   * Gardé en texte : le serveur n'enregistre que des valeurs simples (api/_lib.js, cleanStyle).
   */
  order: string;
  transition: 'fondu' | 'glisse' | 'aucune';
  /** Secondes sans voir un écran avant de revenir à l'overlay par défaut. */
  backSec: number;
}
export const MULTI_STYLE: MultiStyle = { defaultMode: 'songes', order: DEFAULT_ORDER, transition: 'fondu', backSec: 6 };

/** L'ordre de priorité, à partir du texte enregistré ; un ordre invalide redonne celui par défaut. */
export function parseOrder(raw: unknown): MultiMode[] {
  const parts = typeof raw === 'string' ? raw.split(',').map((p) => p.trim()) : [];
  const ok = parts.length === MULTI_MODES.length && MULTI_MODES.every((m) => parts.includes(m));
  return ok ? (parts as MultiMode[]) : [...MULTI_MODES];
}

/**
 * Réglages du multi, validés. Les anciens réglages (deux overlays) avaient une seule `priority` : « forge » devient
 * l'ordre forge > songes > farm, le reste l'ordre par défaut.
 */
export function multiStyle(raw: unknown): MultiStyle {
  const base = normalize(MULTI_SCHEMA, MULTI_STYLE as unknown as Record<string, unknown>, raw) as unknown as MultiStyle;
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const order = 'order' in src ? parseOrder(src.order) : src.priority === 'forge' ? ['forge', 'songes', 'farm'] : [...MULTI_MODES];
  return { ...base, order: order.join(',') };
}
export const forgeStyle = (raw: unknown) => normalize(FORGE_SCHEMA, FORGE_STYLE, raw);
export const farmStyle = (raw: unknown) => normalize(FARM_SCHEMA, FARM_STYLE, raw);

/** Les champs d'apparence encore gardés dans OBS par les anciennes versions (avant l'atelier). */
export function legacyLook<T extends Record<string, unknown>>(schema: Record<string, Field>, state: Record<string, unknown>): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(schema)) if (k in state) out[k] = state[k];
  return out as Partial<T>;
}

// ---------- couleurs ----------
function mix(hex: string, to: number, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(c + (to - c) * amount));
  return '#' + ch.map((c) => c.toString(16).padStart(2, '0')).join('');
}
export const darken = (hex: string, a: number) => mix(hex, 0, a);
export const lighten = (hex: string, a: number) => mix(hex, 255, a);

/** Variables CSS posées sur la zone de l'overlay ; une couleur vide laisse celle du thème. */
export function styleVars(s: SongesStyle | ForgeStyle | FarmStyle): CSSProperties {
  const v: Record<string, string> = {};
  const font = FONTS.find((f) => f.value === s.font) ?? FONTS[0];
  v.fontFamily = `${font.family}, 'Rubik', 'Segoe UI', Arial, sans-serif`;
  if (s.cardColor) { v['--u-card'] = s.cardColor; v['--u-card2'] = darken(s.cardColor, .35); }
  if (s.textColor) v['--u-text'] = s.textColor;
  if (s.frameColor) { v['--u-frame'] = s.frameColor; v['--iv'] = s.frameColor; }
  if (s.accentColor) { v['--u-accent'] = s.accentColor; v['--u-accent2'] = darken(s.accentColor, .3); v['--d'] = s.accentColor; }
  if ('exoColor' in s && s.exoColor) { v['--u-exo'] = s.exoColor; v['--u-exo-l'] = lighten(s.exoColor, .45); }
  return v as CSSProperties;
}

/** Charge la police choisie depuis Google Fonts : une balise par police, pour que les deux overlays du mode double gardent chacun la leur. */
export function useFont(font: FontId) {
  useEffect(() => {
    const f = FONTS.find((x) => x.value === font);
    if (!f || font === 'rubik' || document.getElementById('u-font-' + font)) return;
    const link = document.createElement('link');
    link.id = 'u-font-' + font;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${f.google}&display=swap`;
    document.head.appendChild(link);
  }, [font]);
}

// ---------- aperçu de l'atelier ----------
/** Message envoyé par l'atelier à l'aperçu (iframe de l'overlay avec ?atelier=1). `kind` : l'overlay visé (aperçu multi). */
export interface AtelierMessage { type: 'atelier'; kind?: StyleKind; style: Record<string, unknown>; back: string | null; front: string | null }
/** Aperçu multi : ses réglages, et l'overlay à montrer (la page simule la bascule). */
export interface MultiMessage { type: 'atelier-multi'; style: Record<string, unknown>; show: MultiMode }

export const isAtelier = () => new URLSearchParams(location.search).get('atelier') === '1';

/** Dans l'aperçu de l'atelier, l'apparence et les images viennent de la page parente, en direct. */
export function useAtelierMessage(kind?: StyleKind): AtelierMessage | null {
  const [msg, setMsg] = useState<AtelierMessage | null>(null);
  useEffect(() => {
    if (!isAtelier()) return;
    const on = (e: MessageEvent) => {
      if (e.origin !== location.origin) return;
      const d = e.data as AtelierMessage;
      if (d && d.type === 'atelier' && d.style && typeof d.style === 'object' && (!d.kind || !kind || d.kind === kind)) setMsg(d);
    };
    addEventListener('message', on);
    // prévient la page que l'aperçu est prêt à recevoir
    parent.postMessage({ type: 'atelier-ready' }, location.origin);
    return () => removeEventListener('message', on);
  }, [kind]);
  return msg;
}

/** Aperçu multi : réglages et overlay montré, envoyés par la page Mon overlay (onglet Multi). */
export function useMultiMessage(): MultiMessage | null {
  const [msg, setMsg] = useState<MultiMessage | null>(null);
  useEffect(() => {
    if (!isAtelier()) return;
    const on = (e: MessageEvent) => {
      if (e.origin !== location.origin) return;
      const d = e.data as MultiMessage;
      if (d && d.type === 'atelier-multi' && d.style && typeof d.style === 'object') setMsg(d);
    };
    addEventListener('message', on);
    return () => removeEventListener('message', on);
  }, []);
  return msg;
}

/** Relit le fichier d'apparence quand son adresse (versionnée) change. */
export function useStyleFile(url: string | null | undefined): unknown {
  const [raw, setRaw] = useState<unknown>(null);
  useEffect(() => {
    if (!url) { setRaw(null); return; }
    let alive = true;
    fetch(url).then((r) => (r.ok ? r.json() : null)).then((d) => { if (alive) setRaw(d); }, () => { /* on garde l'apparence d'avant */ });
    return () => { alive = false; };
  }, [url]);
  return raw;
}
