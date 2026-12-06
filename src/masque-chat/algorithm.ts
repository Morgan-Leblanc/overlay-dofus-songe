// Le masque de chat, côté navigateur : exactement l'algorithme du shader OBS (shader.ts), pixel pour pixel,
// pour l'aperçu de la page et pour les tests. Toute modification ici doit être reportée dans le HLSL.
//
// Principe : on balaie toute la largeur de l'image sur 9 rangées autour du pixel (±hauteur de ligne / 2) et on compte,
// rangée par rangée, les pixels proches d'une couleur ciblée (plafonnés à seuil / 3 par rangée). Le pixel est caché
// si une fenêtre de 5 rangées consécutives (une demi-ligne) en contient assez : la bande couvre ainsi toute la ligne, jambages compris,
// sans mordre sur le cœur des lignes voisines. La décision ne dépend que de la rangée : une ligne cachée l'est
// sur toute sa largeur.

import { colorDistance, hexToRgb, luma, type Rgb } from './color';
import { DOFUS3_REFERENCE, MAX_COLORS, PRESETS } from './presets';

/** Image RGBA 8 bits, compatible avec ImageData. */
export interface Img { width: number; height: number; data: Uint8ClampedArray | Uint8Array }

export const MODES = [
  { value: 0, label: 'Couche par-dessus, fond auto', layer: true },
  { value: 1, label: 'Couche par-dessus, couleur fixe', layer: true },
  { value: 2, label: 'Couche par-dessus, flou', layer: true },
  { value: 3, label: 'Image entière, fond auto', layer: false },
  { value: 4, label: 'Image entière, ligne transparente', layer: false },
] as const;
export type Mode = (typeof MODES)[number]['value'];

export interface MaskColor { hex: string; on: boolean; label: string; presetId?: string }

export interface MaskSettings {
  colors: MaskColor[];
  /** Distance maximale (0..1) entre un pixel et une couleur ciblée. */
  tolerance: number;
  /** Écart entre deux lignes du chat, en pixels de la source filtrée. */
  lineHeight: number;
  /** Nombre de pixels ciblés à trouver pour cacher la ligne. */
  minHits: number;
  mode: Mode;
  /** Couleur de remplissage : mode « couleur fixe », et repli du « fond auto ». */
  fill: string;
  /** Fond auto : un pixel plus lumineux que ça est du texte, pas du fond. */
  bgMaxLuma: number;
}

/** Constantes partagées avec le shader (#define). */
export const ROWS = 9;            // rangées balayées : k = -4..4, décalage k × hauteur / 8 (±hauteur / 2)
export const WINDOW = 5;          // fenêtres de 5 rangées consécutives (une demi-ligne de haut), on garde la meilleure
export const SAMPLES = 48;        // échantillons par rangée, sur toute la largeur
export const BG_TAPS = 4;         // fond auto : dx = -4..4 × hauteur / 2, sur 4 rangées (±hauteur/2, ±hauteur)
export const BLUR_X = 3;          // flou : dx = -3..3 × hauteur / 3, dy = -2..2 × hauteur / 4

export const DEFAULT_SETTINGS: MaskSettings = {
  colors: PRESETS.filter((p) => p.defaultOn).map((p) => ({ hex: p.hex, on: true, label: p.label, presetId: p.id })),
  tolerance: 0.03,
  lineHeight: 30,
  minHits: 7,
  mode: 0,
  fill: DOFUS3_REFERENCE.chatBackground,
  bgMaxLuma: 0.45,
};

/** Les couleurs réellement suivies : au plus 6, cochées. */
export function activeTargets(s: MaskSettings): Rgb[] {
  return s.colors.slice(0, MAX_COLORS).filter((c) => c.on).map((c) => hexToRgb(c.hex));
}

function px(img: Img, x: number, y: number): [Rgb, number] {
  const i = (y * img.width + x) * 4, d = img.data;
  return [{ r: d[i] / 255, g: d[i + 1] / 255, b: d[i + 2] / 255 }, d[i + 3] / 255];
}

function inside(img: Img, x: number, y: number) {
  return x >= 0 && y >= 0 && x < img.width && y < img.height;
}

function matches(c: Rgb, targets: Rgb[], tol: number) {
  for (const t of targets) if (colorDistance(c, t) <= tol) return true;
  return false;
}

const HALF = (ROWS - 1) / 2;

/** Décalage vertical de la rangée k (k = -4..4), arrondi au pixel comme floor(x + 0.5) en HLSL. */
export function rowOffset(k: number, lineHeight: number) {
  return Math.floor(k * lineHeight / 8 + 0.5);
}

/** Abscisse de l'échantillon i de la rangée k : décalée d'un neuvième de pas par rangée pour couvrir plus de colonnes. */
export function sampleX(i: number, k: number, width: number) {
  return Math.floor(((i + (k + HALF) / ROWS) / SAMPLES) * width);
}

/** Pixels ciblés trouvés sur la rangée yy, avec le décalage horizontal de la rangée k (rowHits() du shader). */
function rowHits(img: Img, yy: number, k: number, targets: Rgb[], tol: number): number {
  if (yy < 0 || yy >= img.height) return 0;
  let hits = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const [c, a] = px(img, sampleX(i, k, img.width), yy);
    if (a > 0.5 && matches(c, targets, tol)) hits++;
  }
  return hits;
}

/** Plafond par rangée : une seule rangée très colorée (le haut des lettres de la ligne voisine) ne suffit pas, il en faut 3. */
export function rowCap(minHits: number) {
  return Math.ceil(minHits / 3);
}

/** Score de la rangée y : la meilleure somme, plafonnée par rangée, sur une fenêtre de 5 rangées consécutives parmi les 9. */
export function rowScore(perRow: number[], cap = Infinity): number {
  let best = 0;
  for (let j = 0; j + WINDOW <= ROWS; j++) {
    let sum = 0;
    for (let k = j; k < j + WINDOW; k++) sum += Math.min(perRow[k], cap);
    best = Math.max(best, sum);
  }
  return best;
}

/** Score de chaque rangée de l'image (ce que compare le shader au seuil). */
export function rowScores(img: Img, s: MaskSettings): number[] {
  const targets = activeTargets(s);
  const out: number[] = new Array(img.height).fill(0);
  if (!targets.length) return out;
  // compte de chaque rangée de l'image pour chaque décalage horizontal k, calculé une fois
  const table = Array.from({ length: ROWS }, (_, j) => Array.from({ length: img.height }, (_, yy) => rowHits(img, yy, j - HALF, targets, s.tolerance)));
  for (let y = 0; y < img.height; y++) {
    const per = table.map((t, j) => { const yy = y + rowOffset(j - HALF, s.lineHeight); return yy >= 0 && yy < img.height ? t[yy] : 0; });
    out[y] = rowScore(per, rowCap(s.minHits));
  }
  return out;
}

/** Pour chaque rangée de l'image : cachée ou non. */
export function hiddenRows(img: Img, s: MaskSettings): boolean[] {
  return rowScores(img, s).map((v) => v >= s.minHits);
}

/** Fond auto : moyenne des pixels de fond pris dans les interlignes autour de (x, y), texte écarté. Null si tout est rejeté. */
export function autoBackground(img: Img, x: number, y: number, targets: Rgb[], s: MaskSettings): Rgb | null {
  const lh = s.lineHeight;
  const dys = [-lh, -lh * 0.5, lh * 0.5, lh].map((d) => Math.floor(d + 0.5));
  let r = 0, g = 0, b = 0, n = 0;
  for (const dy of dys) {
    for (let j = -BG_TAPS; j <= BG_TAPS; j++) {
      const xx = x + Math.floor(j * lh * 0.5 + 0.5), yy = y + dy;
      if (!inside(img, xx, yy)) continue;
      const [c, a] = px(img, xx, yy);
      if (a <= 0.5 || luma(c) > s.bgMaxLuma || matches(c, targets, s.tolerance)) continue;
      r += c.r; g += c.g; b += c.b; n++;
    }
  }
  return n ? { r: r / n, g: g / n, b: b / n } : null;
}

/** Flou : moyenne d'une grande boîte (≈ 2 hauteurs de ligne de large), assez pour rendre le texte illisible. */
export function boxBlur(img: Img, x: number, y: number, lh: number): [Rgb, number] {
  let r = 0, g = 0, b = 0, a = 0, n = 0;
  for (let k = -2; k <= 2; k++) {
    for (let j = -BLUR_X; j <= BLUR_X; j++) {
      const xx = x + Math.floor(j * lh / 3 + 0.5), yy = y + Math.floor(k * lh / 4 + 0.5);
      n++;
      if (!inside(img, xx, yy)) continue;   // bord du sampler : transparent
      const [c, al] = px(img, xx, yy);
      r += c.r * al; g += c.g * al; b += c.b * al; a += al;
    }
  }
  return a > 0 ? [{ r: r / a, g: g / a, b: b / a }, a / n] : [{ r: 0, g: 0, b: 0 }, 0];
}

export interface MaskResult {
  /** Ce que sort le filtre (couche transparente ou image entière selon le mode). */
  output: Img;
  /** Ce que voit le public : la sortie posée sur l'image d'origine (couche) ou la sortie seule. */
  composite: Img;
  rows: boolean[];
}

/** Applique le masque à toute l'image, comme le ferait le filtre dans OBS. */
export function applyMask(img: Img, s: MaskSettings): MaskResult {
  const { width: w, height: h, data } = img;
  const out = new Uint8ClampedArray(w * h * 4);
  const comp = new Uint8ClampedArray(data);
  const rows = hiddenRows(img, s);
  const targets = activeTargets(s);
  const fill = hexToRgb(s.fill);
  const layer = MODES[s.mode].layer;
  const put = (i: number, c: Rgb, a: number) => {
    out[i] = Math.round(c.r * 255); out[i + 1] = Math.round(c.g * 255); out[i + 2] = Math.round(c.b * 255); out[i + 3] = Math.round(a * 255);
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!rows[y]) {
        if (!layer) { out[i] = data[i]; out[i + 1] = data[i + 1]; out[i + 2] = data[i + 2]; out[i + 3] = data[i + 3]; }
        continue;   // couche : transparent hors des lignes cachées
      }
      if (s.mode === 0 || s.mode === 3) put(i, autoBackground(img, x, y, targets, s) ?? fill, 1);
      else if (s.mode === 1) put(i, fill, 1);
      else if (s.mode === 2) { const [c, a] = boxBlur(img, x, y, s.lineHeight); put(i, c, a); }
      // mode 4 : trou transparent (out reste à 0)
    }
  }
  // Ce que voit le public : la couche par-dessus la capture d'origine, ou l'image entière seule (sur fond noir pour le trou).
  for (let i = 0; i < out.length; i += 4) {
    const a = out[i + 3] / 255;
    const base = layer ? [data[i], data[i + 1], data[i + 2]] : [0, 0, 0];
    for (let c = 0; c < 3; c++) comp[i + c] = Math.round(out[i + c] * a + base[c] * (1 - a));
    comp[i + 3] = 255;
  }
  return { output: { width: w, height: h, data: out }, composite: { width: w, height: h, data: comp }, rows };
}

/**
 * Couleur de fond d'une capture de chat : médiane, canal par canal, de la moitié la plus sombre des pixels
 * (le texte est clair et occupe peu de place, le fond est sombre et partout).
 */
export function estimateBackground(img: Img): Rgb {
  const n = img.width * img.height;
  if (!n) return hexToRgb(DEFAULT_SETTINGS.fill);
  const step = Math.max(1, Math.floor(n / 40000));   // pas besoin de tous les pixels d'une grande capture
  const pts: [number, number, number, number][] = [];
  for (let p = 0; p < n; p += step) {
    const i = p * 4, d = img.data;
    if (d[i + 3] < 128) continue;
    const c = { r: d[i] / 255, g: d[i + 1] / 255, b: d[i + 2] / 255 };
    pts.push([luma(c), c.r, c.g, c.b]);
  }
  if (!pts.length) return hexToRgb(DEFAULT_SETTINGS.fill);
  pts.sort((a, b) => a[0] - b[0]);
  const dark = pts.slice(0, Math.max(1, Math.ceil(pts.length / 2)));
  const med = (k: 1 | 2 | 3) => { const v = dark.map((p) => p[k]).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };
  return { r: med(1), g: med(2), b: med(3) };
}

/**
 * Écart entre deux lignes du chat, en pixels : période du profil vertical des pixels de texte
 * (pixels nettement plus clairs que le fond), par autocorrélation. Null si l'image ne montre pas de lignes régulières.
 */
export function estimateLineHeight(img: Img, bg: Rgb = estimateBackground(img)): number | null {
  const { width: w, height: h, data } = img;
  if (h < 24) return null;
  const limit = luma(bg) + 0.3;
  const prof = new Float64Array(h);
  for (let y = 0; y < h; y++) {
    let n = 0;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (0.2126 * data[i] / 255 + 0.7152 * data[i + 1] / 255 + 0.0722 * data[i + 2] / 255 > limit) n++;
    }
    prof[y] = n;
  }
  // rangée de texte ou non : les lignes de couleurs différentes (moins de pixels clairs) pèsent autant que les blanches
  const peak = Math.max(...prof);
  if (!peak) return null;
  for (let y = 0; y < h; y++) prof[y] = prof[y] > peak * 0.15 ? 1 : 0;
  const mean = prof.reduce((a, b) => a + b, 0) / h;
  for (let y = 0; y < h; y++) prof[y] -= mean;
  const ac = (lag: number) => { let s = 0; for (let y = 0; y + lag < h; y++) s += prof[y] * prof[y + lag]; return s / h; };   // estimateur biaisé : les grands décalages ne sont pas gonflés
  const zero = ac(0);
  if (zero <= 0) return null;
  // on saute le lobe central (une ligne ressemble à elle-même décalée d'un pixel), puis on prend le premier grand pic
  let start = 4;
  while (start < h / 2 && ac(start + 1) < ac(start)) start++;   // jusqu'au premier creux
  const top = Math.min(90, Math.floor(h / 2));
  const vals: number[] = [];
  for (let lag = 0; lag <= top + 1; lag++) vals.push(lag >= start ? ac(lag) : -Infinity);
  const peaks: number[] = [];
  for (let lag = start; lag <= top; lag++) if (vals[lag] >= vals[lag - 1] && vals[lag] >= vals[lag + 1]) peaks.push(lag);
  if (!peaks.length) return null;
  const highest = Math.max(...peaks.map((l) => vals[l]));
  // le premier pic presque aussi haut que le plus haut : un multiple de la période ne l'emporte pas
  const bestLag = peaks.find((l) => vals[l] >= highest * 0.85)!;
  const best = vals[bestLag];
  return best > zero * 0.2 ? bestLag : null;
}

/** Fond auto : luminosité au-delà de laquelle un pixel est du texte, d'après la couleur du fond. */
export function bgLumaLimit(bg: Rgb): number {
  return Math.round(Math.min(0.9, luma(bg) + 0.2) * 100) / 100;
}
