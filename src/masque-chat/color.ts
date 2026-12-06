// Couleurs du masque de chat : conversions et distance entre couleurs.
// La même formule est écrite en HLSL dans le shader (voir shader.ts) : les deux doivent rester identiques.

/** Couleur en composantes 0..1, comme dans un shader. */
export interface Rgb { r: number; g: number; b: number }

export function hexToRgb(hex: string): Rgb {
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) throw new Error('Couleur invalide : ' + hex);
  const n = parseInt(h, 16);
  return { r: ((n >> 16) & 255) / 255, g: ((n >> 8) & 255) / 255, b: (n & 255) / 255 };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const c = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}

export function isHex(s: string): boolean {
  return /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(s.trim());
}

/** Poids de la luminosité dans la distance : faible, pour que les bords plus sombres des lettres comptent encore. */
export const LUMA_WEIGHT = 0.05;

/**
 * Distance entre deux couleurs, dans l'espace luminosité / chrominance (Y, Cb, Cr de la Rec. 709) :
 * la teinte compte beaucoup, la luminosité peu. Deux lettres de la même couleur, plus ou moins claires,
 * restent proches ; l'or pâle de l'alliance et le jaune pâle des infos système, de même luminosité, s'écartent.
 * 0 = même couleur ; ≈ 0,22 entre noir et blanc ; jusqu'à ≈ 0,7 entre deux couleurs vives opposées.
 * En HLSL : colorDist() dans le shader, même formule.
 */
export function colorDistance(a: Rgb, b: Rgb): number {
  const ya = luma(a), yb = luma(b);
  const dy = ya - yb;
  const dcb = ((a.b - ya) - (b.b - yb)) * 0.5389;
  const dcr = ((a.r - ya) - (b.r - yb)) * 0.635;
  return Math.sqrt(LUMA_WEIGHT * dy * dy + dcb * dcb + dcr * dcr);
}

/** Luminosité perçue (Rec. 709), 0..1. */
export function luma(c: Rgb): number {
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
}

/** Vrai si la couleur est à moins de `tolerance` d'une des cibles. */
export function matchesAny(c: Rgb, targets: Rgb[], tolerance: number): boolean {
  for (const t of targets) if (colorDistance(c, t) <= tolerance) return true;
  return false;
}
