// Butin de la fenêtre de fin de combat (« Combat terminé ») : le butin n'est jamais écrit dans le chat, seulement
// montré en icônes dans la colonne « Butin » des gagnants. Le streamer cadre une fois la fenêtre ; à chaque capture :
//  1. test rapide sur les couleurs (fond violet-gris des fenêtres de Dofus 3), sans OCR ;
//  2. OCR de la zone pour trouver les repères « GAGNANTS », l'en-tête « … Kamas Butin » et « PERDANTS » ;
//  3. OCR de la bande des gagnants : nom de chaque ligne, rapproché des personnages de Mon overlay ;
//  4. dans la colonne Butin de ces lignes, chaque icône est comparée aux icônes DofusDB des items suivis
//     (silhouette et luminosité réduites à 16 × 16, corrélation normalisée) ; un doute ne compte rien ;
//  5. la quantité, si un nombre est dessiné sur l'icône, sinon 1.
// Tout ce qui touche aux pixels est ici, en fonctions pures sur des tableaux RGBA (testées sur une vraie capture) ;
// le canvas et Tesseract sont branchés dans ocr.ts.
import { findItem, levenshtein, norm, type Named } from './match';
import { fixNum } from '../overlay/banner';

export interface Img { width: number; height: number; data: Uint8ClampedArray | Uint8Array }
export interface Box { x0: number; y0: number; x1: number; y1: number }
export interface OcrWord { text: string; bbox: Box }
export interface OcrRow { text: string; bbox: Box; words: OcrWord[] }
/** OCR d'une image (déjà préparée : texte sombre sur fond clair), lignes et mots avec leur position. */
export type ReadRows = (img: Img) => Promise<OcrRow[]>;

// ---------- pixels ----------

const lum = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

export function crop(img: Img, b: Box): Img {
  const x0 = Math.max(0, Math.floor(b.x0)), y0 = Math.max(0, Math.floor(b.y0));
  const x1 = Math.min(img.width, Math.ceil(b.x1)), y1 = Math.min(img.height, Math.ceil(b.y1));
  const w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0);
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h && y0 + y < img.height; y++) {
    const s = ((y0 + y) * img.width + x0) * 4;
    data.set(img.data.subarray(s, s + Math.min(w, img.width - x0) * 4), y * w * 4);
  }
  return { width: w, height: h, data };
}

/** Valeur interpolée (bilinéaire) d'un tableau w × h. */
function bilinear(v: Float32Array | Uint8Array, w: number, h: number, x: number, y: number) {
  const cx = Math.min(w - 1, Math.max(0, x)), cy = Math.min(h - 1, Math.max(0, y));
  const x0 = Math.floor(cx), y0 = Math.floor(cy), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1);
  const fx = cx - x0, fy = cy - y0;
  return (v[y0 * w + x0] * (1 - fx) + v[y0 * w + x1] * fx) * (1 - fy) + (v[y1 * w + x0] * (1 - fx) + v[y1 * w + x1] * fx) * fy;
}

/**
 * Image prête pour l'OCR : agrandie `k` fois, texte clair du jeu → texte noir sur blanc. Le seuil suit le fond de
 * l'image (médiane de la luminosité + `offset`) : il marche sur le fond sombre de la fenêtre comme sur la ligne
 * surlignée, plus claire, du personnage.
 */
export function textImage(img: Img, k: number, offset = 40, floor = 170): Img {
  const n = img.width * img.height;
  const m = new Uint8Array(n);
  const hist = new Uint32Array(256);
  for (let i = 0; i < n; i++) {
    const v = Math.max(img.data[i * 4], img.data[i * 4 + 1], img.data[i * 4 + 2]);
    m[i] = v;
    hist[v]++;
  }
  let med = 0;
  for (let acc = 0; med < 255 && (acc += hist[med]) < n / 2; med++);
  // au moins 170 : le texte du jeu est presque blanc, la ligne surlignée du personnage (≈ 150) reste du fond.
  const t = Math.min(230, Math.max(med + offset, floor)), gain = (1.5 * 255) / Math.max(1, 255 - t);
  const W = Math.max(1, Math.round(img.width * k)), H = Math.max(1, Math.round(img.height * k));
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    const sy = (y + 0.5) / k - 0.5;
    for (let x = 0; x < W; x++) {
      const v = bilinear(m, img.width, img.height, (x + 0.5) / k - 0.5, sy);
      const o = (y * W + x) * 4;
      data[o] = data[o + 1] = data[o + 2] = 255 - Math.max(0, Math.min(255, (v - t) * gain));
      data[o + 3] = 255;
    }
  }
  return { width: W, height: H, data };
}

/** Taches noires (composantes connexes) d'une image préparée par textImage. */
function blobs(img: Img): { pts: number[]; box: Box }[] {
  const W = img.width, H = img.height, n = W * H;
  const seen = new Uint8Array(n), stack = new Int32Array(n);
  const dark = (p: number) => img.data[p * 4] < 128;
  const out: { pts: number[]; box: Box }[] = [];
  for (let p0 = 0; p0 < n; p0++) {
    if (seen[p0] || !dark(p0)) continue;
    let top = 0, y0 = H, y1 = -1, x0 = W, x1 = -1;
    const pts: number[] = [];
    stack[top++] = p0; seen[p0] = 1;
    while (top) {
      const p = stack[--top];
      pts.push(p);
      const x = p % W, y = (p - x) / W;
      if (y < y0) y0 = y; if (y > y1) y1 = y; if (x < x0) x0 = x; if (x > x1) x1 = x;
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) {
        if (q >= 0 && !seen[q] && dark(q)) { seen[q] = 1; stack[top++] = q; }
      }
    }
    out.push({ pts, box: { x0, y0, x1: x1 + 1, y1: y1 + 1 } });
  }
  return out;
}

/**
 * Efface (en blanc) les taches noires plus hautes que `maxH` (ou plus larges que `maxW`) dans une image préparée
 * par textImage : portraits, icônes, cadres. Seul le texte reste, que l'OCR ne colle plus au portrait voisin
 * (« Tyrana » lu « és »).
 */
export function dropBlobs(img: Img, maxH: number, maxW = Infinity): Img {
  const data = new Uint8ClampedArray(img.data);
  for (const b of blobs(img)) {
    if (b.box.y1 - b.box.y0 <= maxH && b.box.x1 - b.box.x0 <= maxW) continue;
    for (const p of b.pts) data[p * 4] = data[p * 4 + 1] = data[p * 4 + 2] = 255;
  }
  return { width: img.width, height: img.height, data };
}

/** Rectangle qui englobe les taches noires d'au moins `minH` de haut (les chiffres, pas les poussières). */
export function inkBox(img: Img, minH: number): Box | null {
  let box: Box | null = null;
  for (const b of blobs(img)) {
    if (b.box.y1 - b.box.y0 < minH) continue;
    box = box ? { x0: Math.min(box.x0, b.box.x0), y0: Math.min(box.y0, b.box.y0), x1: Math.max(box.x1, b.box.x1), y1: Math.max(box.y1, b.box.y1) } : b.box;
  }
  return box;
}

/**
 * Test rapide, sans OCR : la zone est-elle surtout du violet-gris des fenêtres de Dofus 3 ? Part des pixels
 * (échantillonnés) de teinte violette, peu saturés, ni noirs ni blancs. Une carte du jeu n'y ressemble presque jamais.
 */
/** Un pixel du violet-gris des fenêtres de Dofus 3 : teinte violette, peu saturée, ni noire ni blanche. */
function isWindowPixel(img: Img, i: number): boolean {
  const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  if (mx < 40 || mx > 190 || mx === mn) return false;
  const s = (mx - mn) / mx;
  // teinte entre le bleu nuit et le magenta : le bleu domine, le rouge suit le vert de près ou le dépasse.
  // Deux thèmes de fenêtre vus en vrai : violet-gris (#4f4757) et bleu nuit (#2b2c4a, plus saturé).
  return s >= 0.06 && s <= 0.5 && b === mx && r >= g - 8;
}

export function windowShare(img: Img): number {
  const step = Math.max(1, Math.floor(Math.sqrt((img.width * img.height) / 3000)));
  let n = 0, hit = 0;
  for (let y = 0; y < img.height; y += step) for (let x = 0; x < img.width; x += step) {
    n++;
    if (isWindowPixel(img, (y * img.width + x) * 4)) hit++;
  }
  return n ? hit / n : 0;
}

/** Plus longue suite d'indices dont la part dépasse `min` (quelques trous tolérés : texte, icônes). */
function longestRun(share: number[], min: number, gap: number): [number, number] | null {
  let best: [number, number] | null = null, start = -1, last = -1;
  for (let i = 0; i < share.length; i++) {
    if (share[i] < min) {
      if (start >= 0 && i - last > gap) {
        if (!best || last + 1 - start > best[1] - best[0]) best = [start, last + 1];
        start = -1;
      }
      continue;
    }
    if (start < 0) start = i;
    last = i;
  }
  if (start >= 0 && (!best || last + 1 - start > best[1] - best[0])) best = [start, last + 1];
  return best;
}

/**
 * Le rectangle de la fenêtre (violet-gris) dans une zone plus grande : un cadre trop large, ou toute la capture
 * quand rien n'est cadré. On affine lignes, colonnes, puis lignes. Null si aucune fenêtre assez grande.
 */
export function windowBox(img: Img): Box | null {
  const step = Math.max(2, Math.round(Math.max(img.width, img.height) / 480));
  const cols = Math.floor(img.width / step), rows = Math.floor(img.height / step);
  const at = (cx: number, cy: number) => isWindowPixel(img, (cy * step * img.width + cx * step) * 4);
  const rowShare = (c0: number, c1: number) => Array.from({ length: rows }, (_, cy) => {
    let h = 0; for (let cx = c0; cx < c1; cx++) if (at(cx, cy)) h++; return h / Math.max(1, c1 - c0);
  });
  const colShare = (r0: number, r1: number) => Array.from({ length: cols }, (_, cx) => {
    let h = 0; for (let cy = r0; cy < r1; cy++) if (at(cx, cy)) h++; return h / Math.max(1, r1 - r0);
  });
  const r1 = longestRun(rowShare(0, cols), 0.3, 3);
  if (!r1) return null;
  const c = longestRun(colShare(r1[0], r1[1]), 0.6, 3);
  if (!c) return null;
  const r = longestRun(rowShare(c[0], c[1]), 0.6, 3);
  if (!r) return null;
  const box = { x0: c[0] * step, y0: r[0] * step, x1: Math.min(img.width, c[1] * step), y1: Math.min(img.height, r[1] * step) };
  // une vraie fenêtre de fin de combat fait au moins ~300 × 200 px à l'écran
  return box.x1 - box.x0 >= 300 && box.y1 - box.y0 >= 200 ? box : null;
}
export const WINDOW_SHARE = 0.45;

/**
 * Thème de fenêtre « bleu nuit » (fond ≈ #2b2c4a, saturé) plutôt que violet-gris (≈ #4f4757) : son texte gris
 * (en-têtes, durée) culmine vers 190, il faut un seuil de lecture plus bas (120 au lieu de 170).
 */
export function isDarkTheme(img: Img): boolean {
  const step = Math.max(1, Math.floor(Math.sqrt((img.width * img.height) / 3000)));
  let n = 0, dark = 0;
  for (let y = 0; y < img.height; y += step) for (let x = 0; x < img.width; x += step) {
    const i = (y * img.width + x) * 4;
    if (!isWindowPixel(img, i)) continue;
    n++;
    const r = img.data[i], g = img.data[i + 1], b = img.data[i + 2];
    if ((b - Math.min(r, g)) / b > 0.3) dark++;
  }
  return n > 0 && dark / n > 0.5;
}

/** Vignette 16 × 12 en gris, pour voir d'une capture à l'autre si la fenêtre n'a pas bougé. */
export function thumb(img: Img): Float32Array {
  const W = 16, H = 12, out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = 0, c = 0;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const px = Math.min(img.width - 1, Math.floor(((x + (i + 0.5) / 3) * img.width) / W));
      const py = Math.min(img.height - 1, Math.floor(((y + (j + 0.5) / 3) * img.height) / H));
      const o = (py * img.width + px) * 4;
      s += lum(img.data[o], img.data[o + 1], img.data[o + 2]); c++;
    }
    out[y * W + x] = s / c;
  }
  return out;
}
export const thumbDiff = (a: Float32Array, b: Float32Array) => a.reduce((t, v, i) => t + Math.abs(v - b[i]), 0) / a.length;

// ---------- repères de la fenêtre ----------

export interface Layout {
  /** Bord gauche du mot « Butin » (pixels de la zone). */
  butinX: number;
  /** Fin de la colonne des noms (début de « Niveau »). */
  nameX: number;
  /** Bas de la ligne d'en-tête, haut de la bande des gagnants. */
  top: number;
  /** Haut de « PERDANTS » (ou bas de la zone), bas de la bande des gagnants. */
  bottom: number;
  /** Hauteur du texte de l'en-tête, qui donne l'échelle de la fenêtre. */
  textH: number;
  /** Chiffres de la ligne des onglets (durée « 03:51 », tours…) lus avec le reste de la fenêtre (secours). */
  stamp: string;
  /** Haut de « GAGNANTS » : la ligne des onglets (durée, tours) est juste au-dessus. */
  gagY: number;
}

const words = (rows: OcrRow[]) => rows.flatMap((r) => r.words.map((w) => ({ ...w, key: norm(w.text), row: r })));
const like = (w: string, key: string, tol: number) => w.length >= key.length - tol && levenshtein(w, key, tol) <= tol;

/**
 * Repères de la fenêtre dans l'OCR de la zone (agrandie `k` fois) : l'en-tête des gagnants (« Butin » avec
 * « Kamas », « Niveau » ou « Expérience » sur la même ligne, ou sous « GAGNANTS »), puis « PERDANTS ». Null : ce
 * n'est pas la fenêtre de fin de combat (ou elle est sur un autre onglet).
 */
export function findLayout(rows: OcrRow[], k: number, height: number): Layout | null {
  const all = words(rows);
  const gag = all.find((w) => like(w.key, 'gagnants', 2));
  // « Butin » parfois coupé en « But » (thème bleu nuit) : toléré, l'en-tête (Niveau, Kamas…) est vérifié ensuite
  const butins = all.filter((w) => (like(w.key, 'butin', 1) || /^but/.test(w.key)) && (!gag || w.bbox.y0 > gag.bbox.y0));
  for (const butin of butins) {
    const line = all.filter((w) => w.row === butin.row);
    const niveau = line.find((w) => like(w.key, 'niveau', 1));
    const header = niveau || line.some((w) => like(w.key, 'kamas', 1) || like(w.key, 'experience', 2));
    if (!header && !gag) continue;
    const perd = all.find((w) => like(w.key, 'perdants', 2) && w.bbox.y0 > butin.bbox.y1);
    // ligne des onglets (« Personnage Résumé Statistiques  03:51 · 20 ») : durée du combat et nombre de tours
    const tabs = rows.find((r) => r.bbox.y1 <= butin.bbox.y0 && /statisti|resum|\d\s*[:.]?\s*\d\d/.test(norm(r.text)));
    return {
      butinX: butin.bbox.x0 / k,
      nameX: niveau ? niveau.bbox.x0 / k : butin.bbox.x0 / k / 2.5,
      top: butin.row.bbox.y1 / k,
      bottom: perd ? perd.bbox.y0 / k : height,
      textH: Math.max(4, (butin.bbox.y1 - butin.bbox.y0) / k),
      stamp: tabs ? parseStamp(tabs.text) : '',
      gagY: gag ? gag.bbox.y0 / k : butin.row.bbox.y0 / k - 4 * Math.max(4, (butin.bbox.y1 - butin.bbox.y0) / k),
    };
  }
  return null;
}

/**
 * Durée et tours lus dans la ligne des onglets : « 01:33 • 11 » → « 01:33 11 » (deux points parfois perdus par
 * l'OCR : « 0351 + 20 » → « 03:51 20 »). Vide si rien ne ressemble à une durée.
 */
export function parseStamp(text: string): string {
  const t = text.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1');
  const m = /(\d{1,2})\s*[:.;,]\s*(\d{2})\D{1,8}?(\d{1,3})/.exec(t) ?? /(?<!\d)(\d{2})(\d{2})\D{1,8}?(\d{1,3})/.exec(t);
  return m ? `${m[1].padStart(2, '0')}:${m[2]} ${m[3]}` : '';
}

/** Où lire la durée et les tours : à droite, juste au-dessus de « GAGNANTS ». */
export function stampBox(win: Img, l: Layout, up = 6): Box {
  return { x0: win.width * 0.45, y0: Math.max(0, l.gagY - up * l.textH), x1: win.width, y1: Math.max(1, l.gagY - 0.4 * l.textH) };
}

// ---------- lignes des gagnants ----------

export interface WinnerRow {
  /** Nom lu (brut) dans la colonne des noms. */
  name: string;
  /** Personnage de Mon overlay reconnu dans ce nom (null : aucun, ou pas de personnage réglé). */
  char: string | null;
  /** Centre vertical de la ligne (pixels de la zone). */
  y: number;
  /** Chiffres de la ligne (niveau, expérience, kamas), pour reconnaître un combat. */
  digits: string;
}

/** Les lignes des gagnants lues dans la bande (OCR agrandi `k` fois, bande commençant à `top` dans la zone). */
export function winnerRows(rows: OcrRow[], k: number, top: number, layout: Layout, chars: string[]): WinnerRow[] {
  const named: Named[] = chars.map((c, i) => ({ id: i, name: c }));
  const out: WinnerRow[] = [];
  for (const r of rows) {
    const nameWords = r.words.filter((w) => (w.bbox.x0 + w.bbox.x1) / 2 / k < layout.nameX).map((w) => w.text);
    const name = nameWords.join(' ').trim();
    if (norm(name).replace(/[^a-z]/g, '').length < 3) continue;   // pas un nom : bruit, bord de la ligne
    const found = named.length ? findItem(norm(name).split(' ').filter(Boolean), named) : null;
    out.push({
      name, char: found ? found.item.name : null,
      y: top + (r.bbox.y0 + r.bbox.y1) / 2 / k,
      digits: (r.text.match(/\d+/g) ?? []).join(' '),
    });
  }
  return out;
}

/**
 * Les lignes dont on compte le butin : celles des personnages de Mon overlay ; sans personnage réglé, toutes les
 * lignes des gagnants (le streamer joue seul ou avec ses propres comptes). Jamais les perdants (hors de la bande).
 */
export function pickRows(rows: WinnerRow[], chars: string[]): WinnerRow[] {
  return chars.length ? rows.filter((r) => r.char) : rows;
}

// ---------- icônes ----------

type Rgb = [number, number, number];

function median(vals: number[]) {
  const s = [...vals].sort((a, b) => a - b);
  return s[s.length >> 1] ?? 0;
}

/** Couleur du fond (médiane par canal) d'une zone : ce qui n'est pas une icône. */
export function background(img: Img, b: Box, ringOnly = false): Rgb {
  const r: number[] = [], g: number[] = [], bl: number[] = [];
  const x0 = Math.max(0, Math.floor(b.x0)), x1 = Math.min(img.width, Math.ceil(b.x1));
  const y0 = Math.max(0, Math.floor(b.y0)), y1 = Math.min(img.height, Math.ceil(b.y1));
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    if (ringOnly && y > y0 + 1 && y < y1 - 2 && x > x0 + 1 && x < x1 - 2) continue;
    const i = (y * img.width + x) * 4;
    r.push(img.data[i]); g.push(img.data[i + 1]); bl.push(img.data[i + 2]);
  }
  return [median(r), median(g), median(bl)];
}

const dist = (img: Img, i: number, bg: Rgb) =>
  Math.max(Math.abs(img.data[i] - bg[0]), Math.abs(img.data[i + 1] - bg[1]), Math.abs(img.data[i + 2] - bg[2]));

/** Écart au fond au-delà duquel un pixel fait partie d'une icône (le cadre de la case, plus sombre, n'y arrive pas). */
const FG = 28;

/**
 * Les icônes d'une case « Butin » : colonnes de pixels qui tranchent sur le fond, regroupées (un trou de quelques
 * pixels, une étincelle détachée, reste dans la même icône), puis bornées en hauteur.
 */
export function findIcons(img: Img, cell: Box, iconSize: number): Box[] {
  const x0 = Math.max(0, Math.floor(cell.x0)), x1 = Math.min(img.width, Math.ceil(cell.x1));
  const y0 = Math.max(0, Math.floor(cell.y0)), y1 = Math.min(img.height, Math.ceil(cell.y1));
  if (x1 - x0 < 4 || y1 - y0 < 4) return [];
  const bg = background(img, { x0, y0, x1, y1 });
  // rangées de pixels hors de la ligne surlignée (bordure, fond de la fenêtre au-dessus ou en dessous) : ignorées
  const inRow: boolean[] = [];
  for (let y = y0; y < y1; y++) {
    let n = 0;
    for (let x = x0; x < x1; x++) if (dist(img, (y * img.width + x) * 4, bg) > FG) n++;
    inRow.push(n < (x1 - x0) * 0.5);
  }
  const col = new Array<number>(x1 - x0).fill(0);
  for (let y = y0; y < y1; y++) if (inRow[y - y0]) for (let x = x0; x < x1; x++) if (dist(img, (y * img.width + x) * 4, bg) > FG) col[x - x0]++;
  const gap = Math.max(2, Math.round(iconSize * 0.15));
  const runs: [number, number][] = [];
  col.forEach((c, i) => {
    if (c < 2) return;
    const last = runs[runs.length - 1];
    if (last && i - last[1] <= gap + 1) last[1] = i; else runs.push([i, i]);
  });
  const out: Box[] = [];
  for (const [a, b] of runs) {
    const w = b - a + 1;
    if (w < iconSize * 0.2 || w > iconSize * 1.6) continue;   // poussière, ou autre chose qu'une icône (texte, cadre)
    let top = -1, bot = -1, px = 0;
    for (let y = y0; y < y1; y++) {
      if (!inRow[y - y0]) continue;
      let n = 0;
      for (let x = x0 + a; x <= x0 + b; x++) if (dist(img, (y * img.width + x) * 4, bg) > FG) n++;
      px += n;
      if (n >= 1) { if (top < 0) top = y; bot = y; }
    }
    if (top < 0 || bot - top + 1 < iconSize * 0.2 || px < iconSize * iconSize * 0.06) continue;
    // collée au bord de la case (bord de la fenêtre, ligne voisine) : pas une icône entière
    if (a === 0 || b === x1 - x0 - 1 || bot - top + 1 > iconSize * 1.6) continue;
    out.push({ x0: x0 + a, y0: top, x1: x0 + b + 1, y1: bot + 1 });
  }
  return out;
}

/** Signature d'une icône : présence (silhouette) et luminosité sur une grille N × N, plus sa couleur moyenne. */
export interface Sig {
  mask: Float32Array; lum: Float32Array; color: Rgb;
  /** Cases à ne pas comparer (sous le nombre dessiné sur l'icône). */
  skip?: Uint8Array;
}
export const N = 16;

/**
 * Signature calculée sur le carré qui entoure la silhouette (ce qui la rend indépendante de la taille et de la
 * position de l'icône). `weight` : présence de chaque pixel (alpha d'une icône DofusDB, écart au fond en jeu).
 */
function signature(img: Img, weight: (i: number) => number, bgLum: number, ignore?: Box): Sig | null {
  const out = (x: number, y: number) => !!ignore && x >= ignore.x0 && x < ignore.x1 && y >= ignore.y0 && y < ignore.y1;
  const W = img.width, H = img.height;
  const w = new Float32Array(W * H), l = new Float32Array(W * H);
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  const col: Rgb = [0, 0, 0];
  let tw = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x, i = p * 4;
    const a = out(x, y) ? 0 : weight(i);
    w[p] = a;
    // icône posée sur le fond de la fenêtre : un pixel transparent prend la luminosité du fond
    l[p] = a * lum(img.data[i], img.data[i + 1], img.data[i + 2]) + (1 - a) * bgLum;
    if (a > 0.5) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    for (let c = 0; c < 3; c++) col[c] += a * img.data[i + c];
    tw += a;
  }
  if (x1 < 0 || tw < 4) return null;
  const side = Math.max(x1 - x0 + 1, y1 - y0 + 1) * 1.1;
  const cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2;
  const mask = new Float32Array(N * N), lumG = new Float32Array(N * N), skip = new Uint8Array(N * N);
  const S = 3;   // sous-échantillons par case et par axe
  for (let gy = 0; gy < N; gy++) for (let gx = 0; gx < N; gx++) {
    let sm = 0, sl = 0, hidden = 0;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const x = cx - side / 2 + ((gx + (i + 0.5) / S) * side) / N - 0.5;
      const y = cy - side / 2 + ((gy + (j + 0.5) / S) * side) / N - 0.5;
      const inside = x >= -0.5 && y >= -0.5 && x <= W - 0.5 && y <= H - 0.5;
      sm += inside ? bilinear(w, W, H, x, y) : 0;
      sl += inside ? bilinear(l, W, H, x, y) : bgLum;
      if (out(Math.round(x), Math.round(y))) hidden++;
    }
    mask[gy * N + gx] = sm / (S * S);
    lumG[gy * N + gx] = sl / (S * S);
    skip[gy * N + gx] = hidden ? 1 : 0;
  }
  return { mask, lum: lumG, color: [col[0] / tw, col[1] / tw, col[2] / tw], skip: ignore ? skip : undefined };
}

/** Zone où lire une icône : autour de sa silhouette, le fond de la ligne fait le tour. */
function around(box: Box): Box {
  const pad = Math.max(3, Math.round((box.x1 - box.x0) * 0.2));
  return { x0: box.x0 - pad, y0: box.y0 - pad, x1: box.x1 + pad, y1: box.y1 + pad };
}

/**
 * Icône posée dans une case encadrée (objet rare : case plus claire avec un cadre) : la silhouette trouvée est la
 * case entière. On regarde alors l'intérieur du cadre, dont le bord (uni) est le fond de la case. Null : pas de case.
 */
export function framedSlot(img: Img, box: Box): Box | null {
  const w = box.x1 - box.x0, h = box.y1 - box.y0;
  if (w < 12 || h < 12 || w / h < 0.8 || w / h > 1.25) return null;
  const inset = Math.max(2, Math.round(w * 0.12));
  const inner = { x0: box.x0 + inset, y0: box.y0 + inset, x1: box.x1 - inset, y1: box.y1 - inset };
  const slot = background(img, inner, true), row = background(img, around(box), true);
  if (Math.max(...slot.map((v, i) => Math.abs(v - row[i]))) <= FG / 2) return null;
  // bord intérieur presque uni : c'est bien le fond d'une case, pas le dessin d'un objet
  let n = 0, off = 0;
  for (let y = Math.floor(inner.y0); y < Math.ceil(inner.y1); y++) for (let x = Math.floor(inner.x0); x < Math.ceil(inner.x1); x++) {
    if (y > inner.y0 + 1 && y < inner.y1 - 2 && x > inner.x0 + 1 && x < inner.x1 - 2) continue;
    n++;
    if (dist(img, (y * img.width + x) * 4, slot) > FG) off++;
  }
  return n && off / n < 0.25 ? inner : null;
}

/**
 * Signature d'une icône vue en jeu (`box` : la silhouette trouvée par findIcons), lue dans `area` dont le bord donne
 * la couleur du fond. `ignore` (pixels de la zone) : le nombre dessiné dessus, laissé hors de la comparaison.
 */
export function gameSig(img: Img, box: Box, ignore?: Box, area: Box = around(box)): Sig | null {
  const x0 = Math.max(0, Math.floor(area.x0)), y0 = Math.max(0, Math.floor(area.y0));
  const part = crop(img, { x0, y0, x1: area.x1, y1: area.y1 });
  const bg = background(part, { x0: 0, y0: 0, x1: part.width, y1: part.height }, true);
  const hide = ignore && { x0: ignore.x0 - x0, y0: ignore.y0 - y0, x1: ignore.x1 - x0, y1: ignore.y1 - y0 };
  return signature(part, (i) => Math.max(0, Math.min(1, (dist(part, i, bg) - 20) / 40)), lum(...bg), hide);
}

/**
 * Signature d'une icône DofusDB (RGBA, fond transparent), posée sur la couleur de fond `bg`. La silhouette et la
 * couleur ne dépendent pas du fond, et la luminosité en dépend linéairement : deux signatures calculées une fois par
 * icône (fond noir, fond blanc) suffisent ensuite pour n'importe quel fond, sans repasser sur les 128 × 128 pixels.
 */
export function refSig(icon: Img, bg: Rgb): Sig | null {
  let parts = REF_PARTS.get(icon);
  if (parts === undefined) {
    const weight = (i: number) => (icon.data[i + 3] / 255 > 0.15 ? icon.data[i + 3] / 255 : 0);
    const black = signature(icon, weight, 0), white = signature(icon, weight, 255);
    parts = black && white ? { black, white } : null;
    REF_PARTS.set(icon, parts);
  }
  if (!parts) return null;
  const t = lum(...bg) / 255, a = parts.black.lum, b = parts.white.lum;
  const l = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) l[i] = a[i] + t * (b[i] - a[i]);
  return { mask: parts.black.mask, lum: l, color: parts.black.color };
}
const REF_PARTS = new WeakMap<Img, { black: Sig; white: Sig } | null>();

/** Couleur moyenne d'une icône DofusDB (indépendante du fond) ; null si l'icône est vide. */
export function refColor(icon: Img): Rgb | null {
  return refSig(icon, [0, 0, 0])?.color ?? null;
}

/** Corrélation normalisée (−1 à 1) ; 0 pour une image uniforme. Les cases `skip` ne comptent pas. */
export function ncc(a: Float32Array, b: Float32Array, skip?: Uint8Array): number {
  let ma = 0, mb = 0, n = 0;
  for (let i = 0; i < a.length; i++) if (!skip?.[i]) { ma += a[i]; mb += b[i]; n++; }
  if (!n) return 0;
  ma /= n; mb /= n;
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) {
    if (skip?.[i]) continue;
    const x = a[i] - ma, y = b[i] - mb;
    ab += x * y; aa += x * x; bb += y * y;
  }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}

/** Écart de teinte entre deux couleurs moyennes (chromaticité, 0 : même teinte), insensible à la luminosité. */
export function hueGap(a: Rgb, b: Rgb): number {
  const sa = a[0] + a[1] + a[2] || 1, sb = b[0] + b[1] + b[2] || 1;
  return Math.hypot(a[0] / sa - b[0] / sb, a[1] / sa - b[1] / sb, a[2] / sa - b[2] / sb);
}

/** Ressemblance (≈ −1 à 1) : silhouette et luminosité, moins une pénalité si les teintes n'ont rien à voir. */
export function similarity(game: Sig, ref: Sig): number {
  const shape = ncc(game.mask, ref.mask, game.skip), light = ncc(game.lum, ref.lum, game.skip);
  return 0.5 * shape + 0.5 * light - 2 * Math.max(0, hueGap(game.color, ref.color) - 0.08);
}

/** Seuil de ressemblance, et avance minimale sur le deuxième candidat : en cas de doute, rien n'est compté. */
export const MATCH_MIN = 0.85;
export const MATCH_MARGIN = 0.08;

export interface IconRef<T extends Named = Named> { item: T; icon: Img }
export interface IconMatch<T extends Named = Named> { item: T | null; score: number; second: number }

/**
 * Tri rapide par la teinte, avant la corrélation (beaucoup d'icônes de référence) : la pénalité de teinte de
 * `similarity` borne le score à 1 − 2 × (écart − 0,08). Une référence dont cette borne reste sous MATCH_MIN −
 * MATCH_MARGIN ne peut ni gagner ni gêner le gagnant : on ne la compare pas (même décision qu'en la comparant).
 */
export const HUE_SKIP = 0.08 + (1 - (MATCH_MIN - MATCH_MARGIN)) / 2;

export interface MatchOptions {
  /** Ne compare pas les références d'une tout autre teinte (voir HUE_SKIP). */
  prefilter?: boolean;
}

/** L'item suivi dont l'icône ressemble le plus à celle vue en jeu ; `item` null si personne ne gagne nettement. */
export function matchIcon<T extends Named>(img: Img, box: Box, refs: IconRef<T>[], ignore?: Box, opts: MatchOptions = {}): IconMatch<T> {
  // case encadrée : on compare ce qu'il y a dans le cadre, sur le fond de la case
  const area = framedSlot(img, box) ?? around(box);
  const g = gameSig(img, box, ignore, area);
  if (!g) return { item: null, score: 0, second: 0 };
  const bg = background(img, area, true);
  if (opts.prefilter) refs = refs.filter((r) => { const c = refColor(r.icon); return !!c && hueGap(g.color, c) <= HUE_SKIP; });
  const scored = refs.map((r) => {
    const s = refSig(r.icon, bg);
    return { item: r.item, score: s ? similarity(g, s) : -1 };
  }).sort((a, b) => b.score - a.score);
  const best = scored[0], second = scored[1]?.score ?? -1;
  const ok = !!best && best.score >= MATCH_MIN && best.score - second >= MATCH_MARGIN;
  return { item: ok ? best.item : null, score: best?.score ?? 0, second };
}

/**
 * Image à lire pour la quantité dessinée sur une icône : l'icône et ses abords, agrandie `k` fois, texte clair →
 * noir ; l'icône elle-même (une grande tache) est effacée, ne restent que les petits chiffres. `x0`, `y0` : coin de
 * l'image dans la zone.
 */
export function qtyImage(img: Img, box: Box): { img: Img; x0: number; y0: number; k: number; side: number } {
  const w = box.x1 - box.x0, h = box.y1 - box.y0, pad = Math.round(Math.max(w, h) * 0.35);
  const x0 = Math.max(0, Math.floor(box.x0 - pad)), y0 = Math.max(0, Math.floor(box.y0 - pad));
  const part = crop(img, { x0, y0, x1: box.x1 + pad, y1: box.y1 + pad });
  const k = Math.max(3, Math.min(6, 120 / part.width));
  const side = Math.max(w, h);
  return { img: dropBlobs(textImage(part, k, 35, 0), side * 0.6 * k, side * 0.45 * k), x0, y0, k, side };
}

/** Un nombre de quantité (« 3 », « x12 ») ; NaN sinon. 1 n'est jamais dessiné : seuls 2 à 9999 comptent. */
export function parseQty(word: string): number {
  const t = word.replace(/[^0-9a-zA-Z|]/g, '');
  if (!/^x?[0-9Il|][0-9IlOo|]{0,3}$/.test(t.replace(/^X/, 'x')) || !/\d/.test(t)) return NaN;
  const n = fixNum(t.replace(/^x/i, ''));
  return n >= 2 && n <= 9999 ? n : NaN;
}

/**
 * Le nombre dessiné sur une icône : un seul mot lu, qui est un nombre. `area` : où il est (dans la zone), pour
 * l'effacer avant de comparer l'icône. Sans nombre lisible : quantité 1.
 */
export async function readBadge(img: Img, box: Box, read: ReadRows): Promise<{ qty: number; area: Box | null }> {
  const q = qtyImage(img, box);
  const found = (await read(q.img)).flatMap((r) => r.words).filter((w) => w.text.trim());
  const qty = found.length === 1 ? parseQty(found[0].text) : NaN;
  if (!Number.isFinite(qty)) return { qty: 1, area: null };
  // où sont les chiffres : les taches restantes de taille d'un chiffre (le cadre donné par l'OCR déborde souvent)
  const b = inkBox(q.img, q.side * 0.2 * q.k) ?? found[0].bbox;
  return { qty, area: { x0: q.x0 + b.x0 / q.k - 2, y0: q.y0 + b.y0 / q.k - 2, x1: q.x0 + b.x1 / q.k + 2, y1: q.y0 + b.y1 / q.k + 2 } };
}

// ---------- lecture complète ----------

export interface LootFound<T extends Named = Named> {
  item: T; qty: number; score: number; row: string;
  /** Personnage de Mon overlay de la ligne (null : un autre gagnant, ou aucun personnage réglé). */
  char?: string | null;
}
export interface CombatReading<T extends Named = Named> {
  rows: WinnerRow[];
  /** Lignes retenues (personnages du streamer). */
  picked: WinnerRow[];
  loot: LootFound<T>[];
  /** Icônes vues mais non reconnues (item non suivi, ou doute). */
  unknown: { score: number; second: number }[];
  /** Empreinte du combat : durée et tours, chiffres des lignes retenues, butin reconnu. */
  key: string;
}

export interface CombatOcr { rows: ReadRows }

/** Réglages de lecture (le Farm garde ceux par défaut). */
export interface ReadOptions extends MatchOptions {
  /** Lit le butin de toutes les lignes des gagnants, pas seulement celles des personnages (Songes : drops du groupe). */
  allRows?: boolean;
  /** Lit le nombre dessiné sur l'icône (vrai par défaut) ; sinon quantité 1, sans OCR par icône. */
  qty?: boolean;
}
/** Agrandissement pour l'OCR de la fenêtre (texte de 10 px environ à l'écran). */
export const K = 2;

/**
 * Lit la fenêtre de fin de combat dans la zone cadrée `win`. Null si ce n'est pas elle. Les icônes ne sont
 * comparées qu'aux items suivis (`refs`).
 */
export async function readCombat<T extends Named>(zone: Img, refs: IconRef<T>[], chars: string[], ocr: CombatOcr, opts: ReadOptions = {}): Promise<CombatReading<T> | null> {
  // cadre large ou capture entière : on se recale d'abord sur la fenêtre elle-même
  const box = windowBox(zone);
  if (!box) return null;
  const win = crop(zone, box);
  if (windowShare(win) < WINDOW_SHARE) return null;
  const floor = isDarkTheme(win) ? 120 : 170;
  const layout = findLayout(await ocr.rows(textImage(win, K, 40, floor)), K, win.height);
  if (!layout || layout.bottom - layout.top < layout.textH * 2) return null;
  // durée et tours, lus à part (les icônes voisines brouillent la lecture de toute la fenêtre) : l'empreinte du combat
  const KS = 3;
  const readStamp = async (up: number) => {
    const tabs = await ocr.rows(dropBlobs(textImage(crop(win, stampBox(win, layout, up)), KS, 40, floor), layout.textH * KS * 1.8, layout.textH * KS * 8));
    return parseStamp(tabs.map((r) => r.text).join(' '));
  };
  // zone plus haute en second essai : quand « Butin » est lu tronqué, la hauteur de texte estimée est trop petite
  const stamp = (await readStamp(6)) || (await readStamp(8)) || layout.stamp;
  const band = crop(win, { x0: 0, y0: layout.top + 1, x1: win.width, y1: layout.bottom - 1 });
  const rows = winnerRows(await ocr.rows(dropBlobs(textImage(band, K, 40, floor), layout.textH * K * 2.2)), K, layout.top + 1, layout, chars);
  const picked = opts.allRows ? rows : pickRows(rows, chars);
  const iconSize = layout.textH * 3.4;
  const loot: LootFound<T>[] = [];
  const unknown: { score: number; second: number }[] = [];
  for (const row of picked) {
    const h = layout.textH * 2.6;
    const cell = { x0: layout.butinX - layout.textH * 2, y0: Math.max(layout.top, row.y - h), x1: win.width - 2, y1: Math.min(layout.bottom, row.y + h) };
    for (const box of findIcons(win, cell, iconSize)) {
      if (!refs.length) { unknown.push({ score: 0, second: 0 }); continue; }
      // le nombre dessiné sur l'icône d'abord : laissé hors de la comparaison, il ne la gêne plus
      const { qty, area } = opts.qty === false ? { qty: 1, area: null } : await readBadge(win, box, ocr.rows);
      const m = matchIcon(win, box, refs, area ?? undefined, opts);
      if (!m.item) { unknown.push({ score: m.score, second: m.second }); continue; }
      const same = loot.find((l) => l.item.id === m.item!.id && l.row === row.name);
      if (same) same.qty += qty; else loot.push({ item: m.item, qty, score: m.score, row: row.name, char: row.char });
    }
  }
  const lootKey = loot.map((l) => `${l.item.id}x${l.qty}`).sort().join(',');
  const key = [stamp, picked.map((r) => r.digits).join(' / '), lootKey].join(' | ');
  return { rows, picked, loot, unknown, key };
}

// ---------- une seule fois par combat ----------

/** Chiffres de la durée et des tours (« 01:33 • 11 » → « 013311 ») d'une empreinte ; vide s'ils n'ont pas été lus. */
export const stampOf = (key: string) => (key.split(' | ')[0] ?? '').replace(/\D/g, '');

/**
 * Deux empreintes du même combat malgré le bruit de l'OCR : même butin, même durée et mêmes tours (une faute de
 * lecture), mêmes chiffres de ligne (deux fautes). La durée est indispensable : deux combats d'affilée peuvent
 * rapporter exactement la même expérience.
 */
export function sameFight(a: string, b: string): boolean {
  if (a === b) return true;
  const [, da, la] = a.split(' | '), [, db, lb] = b.split(' | ');
  if (la !== lb) return false;
  const sa = stampOf(a), sb = stampOf(b);
  if (sa.length < 3 || sb.length < 3 || levenshtein(sa, sb, 1) > 1) return false;
  return levenshtein((da ?? '').replace(/\D/g, ''), (db ?? '').replace(/\D/g, ''), 2) <= 2;
}

/**
 * Compte chaque fenêtre de fin de combat une fois : une lecture n'est retenue que confirmée (deux fois la même
 * de suite) ; ensuite, tant que la fenêtre reste à l'écran (ou qu'on change d'onglet), plus rien. Une fenêtre
 * fermée puis rouverte avec la même empreinte (même durée et mêmes tours, même expérience, même butin) n'est pas
 * recomptée ; un nouveau combat, apparu après une absence de la fenêtre, a une autre durée ou d'autres tours.
 */
export class CombatFollower<T extends Named = Named> {
  private pending: CombatReading<T> | null = null;
  /** La fenêtre est à l'écran depuis une lecture retenue (remis à faux après ABSENT captures sans elle). */
  private open = false;
  private missing = 0;

  constructor(private last = '') {}

  /** Empreinte du dernier combat compté (gardée par l'overlay, pour ne pas recompter après un rechargement). */
  get lastKey() { return this.last; }

  /** Une capture : la lecture de la fenêtre (null si absente). Renvoie la lecture à compter, une seule fois. */
  push(r: CombatReading<T> | null): CombatReading<T> | null {
    if (!r) {
      this.pending = null;
      if (++this.missing >= ABSENT) this.open = false;
      return null;
    }
    this.missing = 0;
    // sans durée ni tours lisibles, pas d'empreinte fiable : on attend une meilleure lecture plutôt que risquer
    // de recompter (ou de confondre deux combats à la même expérience)
    if (this.open || stampOf(r.key).length < 3) return null;
    if (!this.pending || !sameFight(this.pending.key, r.key)) { this.pending = r; return null; }
    this.pending = null;
    this.open = true;
    if (this.last && sameFight(this.last, r.key)) return null;
    this.last = r.key;
    return r;
  }
}
/** Captures sans la fenêtre avant de la considérer fermée (une lecture ratée ne la ferme pas). */
export const ABSENT = 2;
