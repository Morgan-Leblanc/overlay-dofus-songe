// Mise en valeur de l'item qui vient de tomber (option « Mettre en valeur l'item qui drop » de l'apparence Farm).
// Un gain compté (chat, fin de combat, bouton +) éclaire la ligne de l'item quelques secondes et le fait passer au
// centre de la vitrine ; le gain suivant prend la place. Une fin de combat donne le même instant à tous les items de
// son butin (applyGains) : ils sont tous mis en valeur, la place centrale va au plus gros butin.
import { useEffect, useState } from 'react';
import type { FarmItem } from './model';

/** Durée de la mise en valeur après un gain. */
export const HIGHLIGHT_MS = 8000;

export interface Highlight {
  /** Items du dernier gain (plusieurs pour un butin de fin de combat). */
  ids: number[];
  /** Celui qui prend la place centrale de la vitrine : la plus grosse quantité (le premier suivi à égalité). */
  hero: number;
  /** Instant du gain. */
  at: number;
  /** Fin de la mise en valeur. */
  until: number;
}

type Dropped = Pick<FarmItem, 'id' | 'lastGain'>;

/** Le dernier gain arrivé après `since` (ouverture de la source), s'il est encore à mettre en valeur à `now`. */
export function latestDrop(items: Dropped[], since: number, now: number, ms = HIGHLIGHT_MS): Highlight | null {
  let at = 0;
  for (const i of items) if (i.lastGain && i.lastGain.n > 0 && i.lastGain.at > since && i.lastGain.at > at) at = i.lastGain.at;
  if (!at || now >= at + ms) return null;
  const batch = items.filter((i) => i.lastGain && i.lastGain.n > 0 && i.lastGain.at === at);
  let hero = batch[0];
  for (const i of batch) if (i.lastGain!.n > hero.lastGain!.n) hero = i;
  return { ids: batch.map((i) => i.id), hero: hero.id, at, until: at + ms };
}

const REDUCED = '(prefers-reduced-motion: reduce)';

/** « Réduire les animations » du système : la mise en valeur reste, mais rien ne change de place. */
export function useReducedMotion(): boolean {
  const [on, setOn] = useState(() => typeof matchMedia === 'function' && matchMedia(REDUCED).matches);
  useEffect(() => {
    if (typeof matchMedia !== 'function') return;
    const mq = matchMedia(REDUCED);
    const change = () => setOn(mq.matches);
    mq.addEventListener?.('change', change);
    return () => mq.removeEventListener?.('change', change);
  }, []);
  return on;
}

/**
 * La mise en valeur en cours (null : aucune). La page se redessine d'elle-même à la fin, sans attendre un autre gain.
 * Avec « réduire les animations », `hero` est null : la vitrine garde son ordre, seules les lignes s'éclairent.
 */
export function useHighlight(items: Dropped[], since: number, enabled: boolean): { ids: number[]; hero: number | null } | null {
  const calm = useReducedMotion();
  const [, redraw] = useState(0);
  const h = enabled ? latestDrop(items, since, Date.now()) : null;
  const until = h?.until ?? 0;
  useEffect(() => {
    if (!until) return;
    const id = setTimeout(() => redraw((n) => n + 1), Math.max(0, until - Date.now()) + 20);
    return () => clearTimeout(id);
  }, [until]);
  return h ? { ids: h.ids, hero: calm ? null : h.hero } : null;
}

/**
 * L'ordre de la vitrine pendant une mise en valeur : l'item mis en valeur échange sa place avec la vedette habituelle
 * (le premier suivi). Seuls ces deux-là bougent ; les autres restent où ils sont.
 */
export function withHero<T extends { id: number }>(items: T[], hero: number | null | undefined): T[] {
  const i = hero == null ? -1 : items.findIndex((x) => x.id === hero);
  if (i <= 0) return items;
  const out = [...items];
  [out[0], out[i]] = [out[i], out[0]];
  return out;
}
