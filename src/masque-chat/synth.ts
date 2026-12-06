// Images de chat synthétiques pour les tests : fond sombre, lignes de « texte » faites de traits verticaux,
// avec des bords anti-aliasés (mélange à moitié avec le fond) comme une vraie police.

import { hexToRgb, type Rgb } from './color';
import type { Img } from './algorithm';

export function blankImg(w: number, h: number, bg: string | ((x: number, y: number) => Rgb)): Img {
  const data = new Uint8ClampedArray(w * h * 4);
  const fixed = typeof bg === 'string' ? hexToRgb(bg) : null;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = fixed ?? (bg as (x: number, y: number) => Rgb)(x, y);
    const i = (y * w + x) * 4;
    data[i] = Math.round(c.r * 255); data[i + 1] = Math.round(c.g * 255); data[i + 2] = Math.round(c.b * 255); data[i + 3] = 255;
  }
  return { width: w, height: h, data };
}

export function getPx(img: Img, x: number, y: number): [number, number, number, number] {
  const i = (y * img.width + x) * 4;
  return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]];
}

function blend(img: Img, x: number, y: number, c: Rgb, a: number) {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  const i = (y * img.width + x) * 4, d = img.data;
  d[i] = Math.round(d[i] * (1 - a) + c.r * 255 * a);
  d[i + 1] = Math.round(d[i + 1] * (1 - a) + c.g * 255 * a);
  d[i + 2] = Math.round(d[i + 2] * (1 - a) + c.b * 255 * a);
}

/**
 * Une ligne de « texte » centrée sur la rangée `cy` : des lettres de 6 px (deux traits pleins de 2 px et une barre),
 * hauteur ≈ 0,6 × lineHeight, de x0 à x1. `aaOnly` : seulement les bords anti-aliasés, sans cœur plein.
 */
export function drawLine(img: Img, cy: number, lineHeight: number, hex: string, x0: number, x1: number, aaOnly = false) {
  const c = hexToRgb(hex);
  const half = Math.round(lineHeight * 0.3);
  for (let x = x0; x + 6 <= x1; x += 8) {
    if (((x - x0) / 8) % 7 === 6) continue;   // un espace tous les 7 caractères
    for (let y = cy - half; y <= cy + half; y++) {
      for (const sx of [x, x + 4]) {
        if (!aaOnly) { blend(img, sx, y, c, 1); blend(img, sx + 1, y, c, 1); }
        blend(img, sx - 1, y, c, 0.45); blend(img, sx + 2, y, c, 0.45);
      }
      if (y === cy && !aaOnly) for (let bx = x + 2; bx < x + 4; bx++) blend(img, bx, y, c, 1);
    }
  }
}
