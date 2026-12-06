// Données du compteur des Songes Infinis : salles, paliers, difficultés, état sauvegardé.

export type Difficulty = 'Rêve' | 'Paradoxe' | 'Cauchemar';
export const DIFFICULTIES: Difficulty[] = ['Rêve', 'Paradoxe', 'Cauchemar'];

export interface OverlayState {
  room: number;
  diff: Difficulty;
  level: number;
  runs: number;
  leg: number;
  legTotal: number;
  last: string;
  lastImg: string;
  /** Numéro de la run où la dernière légende est tombée (0 : inconnu, pas de pastille). */
  lastRun: number;
  chests: number;
  chestLabel: string;
  bgImg: string;
  dracImg: string;
  scale: number;
  obsOn: boolean;
  obsPort: number;
  obsPass: string;
  obsSource: string;
  showLeg: boolean;
  showLast: boolean;
  showChests: boolean;
  fx: boolean;
  clawLeg: boolean;
  /** Le compteur s'efface quand le bandeau des Songes n'est plus à l'écran (il faut le suivi auto). */
  onlySongs: boolean;
  /** Drops de légende lus dans la fenêtre de fin de combat (il faut le suivi auto). */
  autoDrop: boolean;
  /** Empreinte du dernier combat où une légende a été comptée : pas de recomptage après un rechargement. */
  lastFight: string;
}

export const DEFAULTS: OverlayState = {
  room: 1, diff: 'Paradoxe', level: 1, runs: 1, leg: 0, legTotal: 0, last: '', lastImg: '', lastRun: 0, chests: 0, chestLabel: 'Coffres',
  bgImg: '', dracImg: 'draconiros.png', scale: 100, obsOn: true, obsPort: 4455, obsPass: '', obsSource: '',
  showLeg: true, showLast: true, showChests: true, fx: true, clawLeg: false, onlySongs: false,
  autoDrop: true, lastFight: '',
};

export const ROOMS = 26;
export interface Tier { name: string; from: number; to: number }
export const TIERS: Tier[] = [
  { name: 'Pensées oniriques', from: 1, to: 3 },
  { name: 'Balades fantastiques', from: 4, to: 9 },
  { name: 'Espaces imaginaires', from: 10, to: 15 },
  { name: 'Concepts brumeux', from: 16, to: 21 },
  { name: 'Abstractions chimériques', from: 22, to: 26 },
];
export const ROMAN = ['I', 'II', 'III', 'IV', 'V'];
/** Salles à fontaine : losanges sur la frise. */
export const FOUNTAINS = [4, 10, 16, 25];
export const COLORS: Record<Difficulty, string> = { 'Rêve': '#5fb4ff', 'Paradoxe': '#9b7bff', 'Cauchemar': '#ff4f6d' };
export const MAX_LEVEL: Record<Difficulty, number> = { 'Rêve': 3, 'Paradoxe': 4, 'Cauchemar': 3 };

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const isDifficulty = (d: unknown): d is Difficulty => DIFFICULTIES.includes(d as Difficulty);

/** Ramène salle et niveau dans leurs bornes (le niveau maximum dépend de la difficulté). */
export function normalize(s: OverlayState): OverlayState {
  const diff = isDifficulty(s.diff) ? s.diff : DEFAULTS.diff;
  return {
    ...s,
    diff,
    room: clamp(Math.trunc(Number(s.room)) || 1, 1, ROOMS),
    level: clamp(Math.trunc(Number(s.level)) || 1, 1, MAX_LEVEL[diff]),
    lastRun: Math.max(0, Math.trunc(Number(s.lastRun)) || 0),
  };
}

export const tierIndex = (room: number) => TIERS.findIndex((t) => room >= t.from && room <= t.to);
export const tierLabel = (room: number) => (room === ROOMS ? 'Fin du rêve' : 'Palier ' + ROMAN[tierIndex(room)]);
export const difficultyLabel = (s: Pick<OverlayState, 'diff' | 'level'>) => s.diff + ' ' + ROMAN[s.level - 1];

/** Retire les caractères qui pourraient sortir d'un url("…") CSS. */
export const cleanSrc = (src: string) => (src || '').replace(/["'()\\]/g, '');

/** Images envoyées depuis la page Mon overlay (clé ?k= dans l'adresse). */
export interface MyImages { back: string | null; front: string | null; chars: string[]; style?: string | null }

/** Image derrière le compteur et sa partie « par-dessus » (les griffes). */
export function dragonSources(s: Pick<OverlayState, 'dracImg'>, mine: MyImages | null): { back: string; front: string } {
  if (mine && (mine.back || mine.front)) return { back: mine.back || '', front: mine.front || '' };
  const back = cleanSrc(s.dracImg);
  return { back, front: back.replace(/(\.\w+)$/, '-griffes$1') };
}

/** Retire « Légende de » du nom DofusDB pour l'afficher dans la case « Dernier drop ». */
export const shortLegendName = (name: string) =>
  (name || '').replace(/^\s*L[ée]gendes?(\s*:\s*|\s+(des |du |de |d['’]\s*)?)/i, '').trim();

// ---------- sauvegarde (même clé qu'avant la réécriture : les réglages des streamers sont conservés) ----------
export const STORAGE_KEY = 'songes-overlay-v1';

export function loadSaved(storage: Storage = localStorage): Partial<OverlayState> {
  try {
    const v = JSON.parse(storage.getItem(STORAGE_KEY) || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

/** Seuls les champs modifiés sont gardés : une valeur par défaut changée plus tard s'applique aux autres. */
export function saveFields(state: OverlayState, keys: Iterable<keyof OverlayState>, storage: Storage = localStorage) {
  const out: Partial<OverlayState> = {};
  for (const k of keys) (out as Record<string, unknown>)[k] = state[k];
  try {
    if (Object.keys(out).length) storage.setItem(STORAGE_KEY, JSON.stringify(out));
    else storage.removeItem(STORAGE_KEY);
  } catch { /* stockage bloqué : le compteur marche quand même */ }
}

export function initialState(saved: Partial<OverlayState>): OverlayState {
  return normalize({ ...DEFAULTS, ...saved });
}

/** État de la démo de la page d'accueil (/overlay?demo=1). */
export const DEMO_STATE: OverlayState = {
  ...DEFAULTS, room: 1, runs: 3, leg: 4, chests: 11, last: '—', obsOn: false, dracImg: '', diff: 'Paradoxe', level: 2,
};
const DEMO_CYCLE: [Difficulty, number][] = [['Rêve', 3], ['Paradoxe', 2], ['Cauchemar', 1]];

/** Un pas de la démo : une salle de plus, un coffre ou une légende de temps en temps, puis une nouvelle run. */
export function demoStep(s: OverlayState): OverlayState {
  if (s.room < ROOMS) {
    const room = s.room + 1;
    return { ...s, room, chests: s.chests + (room === 12 || room === 21 ? 1 : 0), leg: s.leg + (room === 18 ? 1 : 0), ...(room === 18 ? { lastRun: s.runs } : {}) };
  }
  const i = DEMO_CYCLE.findIndex(([d]) => d === s.diff);
  const [diff, level] = DEMO_CYCLE[(i + 1) % DEMO_CYCLE.length];
  return { ...s, room: 1, runs: s.runs + 1, diff, level };
}
