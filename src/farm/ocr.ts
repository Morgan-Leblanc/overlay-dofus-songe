// Lecture des zones cadrées (le chat, la fenêtre de fin de combat) dans une capture du jeu : découpe, agrandissement, texte clair → sombre, OCR.
import type { OcrEngine } from '../overlay/ocr';
import { cut, type Region } from '../forge/ocr';
import { crop, readCombat, thumb, thumbDiff, windowBox, windowShare, WINDOW_SHARE, type CombatOcr, type CombatReading, type IconRef, type Img, type ReadOptions } from './loot';
import type { Named } from './match';
import type { FarmItem } from './model';

/** Toute la zone cadrée. */
const WHOLE = { x0: 0, y0: 0, x1: 1, y1: 1 };

/** Les lignes de texte d'une zone de la capture, de haut en bas. */
export async function readZone(img: HTMLImageElement, engine: OcrEngine, region: Region): Promise<string[]> {
  const { grey } = cut(img, region, WHOLE);
  return (await engine.recognize(grey)).split('\n').map((l) => l.trim()).filter(Boolean);
}

/** Lit chaque zone de la capture (une liste de lignes par zone). */
export async function readZones(imageData: string, engine: OcrEngine, regions: Region[]): Promise<string[][]> {
  const img = new Image();
  img.src = imageData;
  await img.decode();
  const out: string[][] = [];
  for (const r of regions) out.push(await readZone(img, engine, r));
  return out;
}

// ---------- fenêtre de fin de combat (butin) : le canvas et Tesseract branchés sur les fonctions pures de loot.ts ----------

/** Pixels d'une zone de la capture. */
export async function grabRegion(imageData: string, region: Region): Promise<Img> {
  const img = new Image();
  img.src = imageData;
  await img.decode();
  const W = img.naturalWidth, H = img.naturalHeight;
  const sx = Math.round(region.x * W), sy = Math.round(region.y * H);
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(region.w * W));
  c.height = Math.max(1, Math.round(region.h * H));
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(img, sx, sy, c.width, c.height, 0, 0, c.width, c.height);
  return ctx.getImageData(0, 0, c.width, c.height);
}

function toCanvas(img: Img): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  return c;
}

/** Le moteur OCR du site, vu par loot.ts : lignes et mots avec leur position. */
export function combatOcr(engine: OcrEngine): CombatOcr {
  return {
    rows: async (img) => (engine.lines ? await engine.lines(toCanvas(img)) : [])
      .map((l) => ({ text: l.text, bbox: l.bbox, words: l.words ?? [] })),
  };
}

/**
 * Icône DofusDB en pixels. api.dofusdb.fr répond « Access-Control-Allow-Origin: * » : chargée en crossOrigin, elle
 * se lit dans un canvas sans le « salir ». Null si elle ne se charge pas.
 */
export async function loadIcon(url: string): Promise<Img | null> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0);
    return ctx.getImageData(0, 0, c.width, c.height);
  } catch {
    return null;
  }
}

/**
 * Lecture de la fenêtre de fin de combat à chaque capture. Test des couleurs d'abord (sans OCR) ; si la zone n'a
 * pas bougé depuis la capture précédente (fenêtre restée ouverte, autre fenêtre immobile), la lecture précédente
 * resservit sans relancer l'OCR. `opts` : réglages de lecture (les Songes lisent toutes les lignes des gagnants).
 */
export function combatReader<T extends Named = FarmItem>(opts: ReadOptions = {}) {
  let last: { thumb: Float32Array; key: string; reading: CombatReading<T> | null } | null = null;
  return async (imageData: string, engine: OcrEngine, region: Region, refs: IconRef<T>[], chars: string[]) => {
    const zone = await grabRegion(imageData, region);
    // test rapide sans OCR : une fenêtre violet-gris assez grande dans la zone (ou dans toute la capture)
    const box = windowBox(zone);
    const win = box ? crop(zone, box) : null;
    if (!win || windowShare(win) < WINDOW_SHARE) { last = null; return null; }
    const t = thumb(win), key = refs.map((r) => r.item.id).join(',') + '|' + chars.join(',');
    if (last && last.key === key && thumbDiff(last.thumb, t) < STILL) return last.reading;
    const reading = await readCombat(zone, refs, chars, combatOcr(engine), opts);
    last = { thumb: t, key, reading };
    return reading;
  };
}
/** Écart moyen de luminosité (sur 255) en dessous duquel la zone n'a pas bougé. */
const STILL = 3;
