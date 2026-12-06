// Le moteur de butin branché sur le navigateur : pixels d'une zone de la capture (canvas), Tesseract du site, icônes
// DofusDB. Commun au Farm et aux Songes.
import type { OcrEngine } from '../../overlay/ocr';
import type { Region } from '../../forge/ocr';
import type { Named } from '../../farm/match';
import { crop, findWindow, readCombat, thumb, thumbDiff, type CombatOcr, type CombatReading, type IconRef, type Img, type ReadOptions } from './engine';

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

/** Le moteur OCR du site, vu par le moteur de butin : lignes et mots avec leur position. */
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

/** Lecture de la fenêtre de fin de combat dans une capture (zone en fractions de la capture). */
export type CombatRead<T extends Named = Named> = (imageData: string, engine: OcrEngine, region: Region, refs: IconRef<T>[], chars: string[]) => Promise<CombatReading<T> | null>;

/**
 * Lecture de la fenêtre de fin de combat à chaque capture. Recherche de la fenêtre d'abord (sans OCR, quelques
 * millisecondes) ; si elle n'a pas bougé depuis la capture précédente (fenêtre restée ouverte, autre fenêtre
 * immobile), la lecture précédente resservit sans relancer l'OCR. `opts` : le mode de lecture (FARM ou SONGES).
 */
export function combatReader<T extends Named = Named>(opts: ReadOptions = {}): CombatRead<T> {
  let last: { thumb: Float32Array; key: string; reading: CombatReading<T> | null } | null = null;
  return async (imageData, engine, region, refs, chars) => {
    const zone = await grabRegion(imageData, region);
    const found = findWindow(zone);
    if (!found) { last = null; return null; }
    const t = thumb(crop(zone, found.box)), key = refs.map((r) => r.item.id).join(',') + '|' + chars.join(',');
    if (last && last.key === key && thumbDiff(last.thumb, t) < STILL) return last.reading;
    const reading = await readCombat(zone, refs, chars, combatOcr(engine), opts);
    last = { thumb: t, key, reading };
    return reading;
  };
}
/** Écart moyen de luminosité (sur 255) en dessous duquel la zone n'a pas bougé. */
export const STILL = 3;
