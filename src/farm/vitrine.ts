// « Vitrine » de l'overlay Farm : les images des items suivis, disposées au-dessus de la carte comme le dragon
// des Songes au-dessus du compteur. Un item vedette au centre (halo, étincelles), les autres en éventail de part et
// d'autre, plus petits et inclinés vers l'extérieur. Avec un seul item, ses reflets remplissent l'éventail.
// Positions en px dans la zone de l'overlay (560 de large), x mesuré depuis le centre.

/** Hauteur réservée au-dessus de la carte quand la vitrine est affichée. */
export const VITRINE_SPACE = 146;
/** Ligne où les images se posent : le haut du cadre de la carte (la vedette déborde un peu dessus, devant). */
const SHELF = VITRINE_SPACE - 2;
/** Taille de la vedette ; les autres images sont la même boîte réduite (transform), pour glisser d'une place à l'autre. */
export const HERO_SIZE = 106;
const HERO = { size: HERO_SIZE, y: SHELF + 6 - HERO_SIZE / 2 };
/** Au plus 4 paires autour de la vedette (8 items suivis au maximum). */
const MAX_PAIRS = 4;

export interface VitrineSlot<T> {
  /** Stable pour un item (« 12 », puis « 12~1 » pour ses reflets) : l'image glisse quand l'item change de place. */
  key: string;
  item: T;
  x: number;
  y: number;
  size: number;
  /** Inclinaison en degrés (vers l'extérieur de l'éventail). */
  rot: number;
  /** Ordre d'empilement : la vedette devant, les plus éloignés derrière. */
  z: number;
  hero: boolean;
  /** Reflet d'un item déjà montré (plus discret). */
  echo: boolean;
  /** Décalage de l'animation de flottement (s, négatif) pour que les images ne bougent pas ensemble. */
  delay: number;
}

/**
 * Les emplacements de la vitrine pour ces items (ceux sans image sont ignorés). Toujours un nombre impair
 * d'emplacements, symétriques : 5 au minimum, 9 au plus.
 */
export function vitrineSlots<T extends { id: number; img: string }>(items: T[]): VitrineSlot<T>[] {
  const shown: T[] = [];
  for (const it of items) if (it.img && !shown.some((s) => s.id === it.id)) shown.push(it);
  if (!shown.length) return [];
  const [hero, ...others] = shown;
  const pairs = Math.min(MAX_PAIRS, Math.max(2, Math.ceil(others.length / 2)));
  const seen = new Map<number, number>();
  const keyOf = (id: number) => { const n = seen.get(id) ?? 0; seen.set(id, n + 1); return n ? `${id}~${n}` : String(id); };
  const slots: VitrineSlot<T>[] = [
    { key: keyOf(hero.id), item: hero, x: 0, y: HERO.y, size: HERO.size, rot: 0, z: 10, hero: true, echo: false, delay: 0 },
  ];
  const queue = [...others];
  let echoes = 0;
  const xMax = [0, 0, 196, 226, 244][pairs];
  for (let p = 1; p <= pairs; p++) {
    // deux items différents de part et d'autre, ou le même des deux côtés pour garder la symétrie
    let left: T, right: T, echo = false;
    if (queue.length >= 2) { left = queue.shift()!; right = queue.shift()!; }
    else if (queue.length === 1) { left = right = queue.shift()!; }
    else { left = right = shown[echoes++ % shown.length]; echo = true; }
    const t = (p - 1) / (pairs - 1);
    const x = Math.round(106 + (xMax - 106) * t);
    const size = Math.round(66 - 26 * t);
    const y = Math.round(SHELF - size / 2 + 2 * t);
    const rot = Math.round(5 + 9 * t);
    for (const side of [-1, 1] as const) {
      const item = side < 0 ? left : right;
      slots.push({
        key: keyOf(item.id), item, x: side * x, y, size, rot: side * rot, z: 10 - p,
        hero: false, echo, delay: -Math.round((p * 0.9 + (side > 0 ? 0.45 : 0)) * 100) / 100,
      });
    }
  }
  return slots;
}
