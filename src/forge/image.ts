// Image de décor de l'overlay de forgemagie : une adresse, ou une image choisie dans le panneau et gardée dans OBS.

/** Plus grand côté gardé pour une image choisie dans le panneau : assez net à l'antenne, assez léger pour le navigateur. */
export const MAX_SIDE = 1400;

/** Adresse d'image acceptée : http(s), chemin du site, ou image gardée (data:image/…). Sinon, rien. */
export function cleanImage(src: string): string {
  const s = (src || '').trim();
  if (/^data:image\/(png|jpeg|webp|gif);base64,/.test(s)) return s;
  if (/^https?:\/\/[^\s"'<>]+$/i.test(s) || /^\/[^\s"'<>]*$/.test(s)) return s;
  return '';
}

/** Taille réduite d'une image pour que son plus grand côté ne dépasse pas `max`. */
export function fitSize(w: number, h: number, max = MAX_SIDE) {
  const k = Math.min(1, max / Math.max(w, h, 1));
  return { w: Math.round(w * k), h: Math.round(h * k) };
}

/** Lit un fichier image choisi dans le panneau et le renvoie réduit, en data URL PNG (la transparence est gardée). */
export async function fileToDataUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const { w, h } = fitSize(img.naturalWidth, img.naturalHeight);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d')!.drawImage(img, 0, 0, w, h);
    return c.toDataURL('image/png');
  } finally {
    URL.revokeObjectURL(url);
  }
}
