// Lecture des zones cadrées du chat dans une capture du jeu : découpe, agrandissement, texte clair → sombre, OCR.
// (La fenêtre de fin de combat est lue par le moteur de butin commun : src/lib/loot/.)
import type { OcrEngine } from '../overlay/ocr';
import { cut, type Region } from '../forge/ocr';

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
