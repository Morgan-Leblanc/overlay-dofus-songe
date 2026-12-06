// Lecture de la fenêtre de forgemagie dans une capture du jeu. Le streamer cadre une fois la fenêtre (zone en
// fractions de la capture) ; on y découpe le tableau des effets, le nom de l'objet et le reliquat.
import type { OcrEngine } from '../overlay/ocr';
import { parseItem, parseReliquat, parseRow, type ForgeLine, type ForgeReading, type LineColor } from './parse';

/** Zone de la capture, en fractions de sa largeur et de sa hauteur (0 à 1). */
export interface Region { x: number; y: number; w: number; h: number }

export interface Part { x0: number; y0: number; x1: number; y1: number }

/** Disposition de la fenêtre de forgemagie de Dofus 3, en fractions de la fenêtre. */
export const LAYOUT = {
  table: { x0: 0.27, y0: 0.22, x1: 0.8, y1: 1 },
  item: { x0: 0, y0: 0.17, x1: 0.25, y1: 0.25 },
  reliquat: { x0: 0.35, y0: 0.05, x1: 0.7, y1: 0.13 },
  /** Dans le tableau : la colonne « Effets » (valeur et nom), où on regarde la couleur du texte. */
  effects: { x0: 0.37, x1: 0.8 },
};

/** Couleur dominante d'un texte : on ne garde que les pixels vifs et colorés (le fond est sombre et terne). */
export function classifyColor(px: Uint8ClampedArray | number[]): LineColor {
  const count = { blue: 0, green: 0, red: 0, other: 0 };
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx < 110 || (mx - mn) / mx < 0.35) continue;
    let h: number;
    if (mx === r) h = (60 * ((g - b) / (mx - mn)) + 360) % 360;
    else if (mx === g) h = 60 * ((b - r) / (mx - mn)) + 120;
    else h = 60 * ((r - g) / (mx - mn)) + 240;
    if (h >= 185 && h <= 255) count.blue++;
    else if (h >= 70 && h < 170) count.green++;
    else if (h <= 20 || h >= 335) count.red++;
    else count.other++;
  }
  // le bleu d'un exo compte même minoritaire (cadre vert de la ligne sélectionnée, icône d'une autre couleur)
  const total = count.blue + count.green + count.red + count.other;
  if (count.blue >= 10 && count.blue >= total * 0.25) return 'blue';
  const [best, n] = Object.entries(count).sort((a, b) => b[1] - a[1])[0];
  return n >= 6 ? (best as LineColor) : 'other';
}

export function cut(img: CanvasImageSource & { naturalWidth: number; naturalHeight: number }, region: Region, part: Part) {
  const W = img.naturalWidth, H = img.naturalHeight;
  const sx = (region.x + part.x0 * region.w) * W, sy = (region.y + part.y0 * region.h) * H;
  const sw = (part.x1 - part.x0) * region.w * W, sh = (part.y1 - part.y0) * region.h * H;
  const k = Math.max(1.5, Math.min(4, 1000 / Math.max(1, sw)));
  const color = document.createElement('canvas');
  color.width = Math.max(1, Math.round(sw * k));
  color.height = Math.max(1, Math.round(sh * k));
  const ctx = color.getContext('2d', { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, color.width, color.height);
  // pour la lecture : niveaux de gris inversés (texte clair du jeu → texte sombre sur fond clair)
  const grey = document.createElement('canvas');
  grey.width = color.width;
  grey.height = color.height;
  const d = ctx.getImageData(0, 0, color.width, color.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) p[i] = p[i + 1] = p[i + 2] = 255 - Math.max(p[i], p[i + 1], p[i + 2]);
  grey.getContext('2d')!.putImageData(d, 0, 0);
  return { color: ctx, grey, width: color.width };
}

/** Lit la fenêtre de forgemagie dans la capture. Sans moteur de lignes, rien n'est lu. */
export async function readForge(imageData: string, engine: OcrEngine, region: Region): Promise<ForgeReading> {
  const img = new Image();
  img.src = imageData;
  await img.decode();
  const table = cut(img, region, LAYOUT.table);
  const rows = engine.lines ? await engine.lines(table.grey) : [];
  const lines: ForgeLine[] = [];
  for (const row of rows) {
    const x0 = Math.round(table.width * LAYOUT.effects.x0), x1 = Math.round(table.width * LAYOUT.effects.x1);
    // le cœur de la ligne seulement : pas le cadre (vert) de la ligne sélectionnée
    const pad = Math.round((row.bbox.y1 - row.bbox.y0) * 0.15);
    const y0 = row.bbox.y0 + pad, y1 = row.bbox.y1 - pad;
    const px = y1 > y0 ? table.color.getImageData(x0, y0, x1 - x0, y1 - y0).data : [];
    const line = parseRow({ text: row.text, color: classifyColor(px) });
    if (line && !lines.some((l) => l.stat === line.stat && l.pct === line.pct)) lines.push(line);
  }
  const item = parseItem(await engine.recognize(cut(img, region, LAYOUT.item).grey));
  const reliquat = parseReliquat(await engine.recognize(cut(img, region, LAYOUT.reliquat).grey));
  return { item, lines, reliquat };
}
