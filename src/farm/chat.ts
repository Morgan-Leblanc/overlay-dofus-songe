// Anti-doublon de la lecture du chat. Une même ligne reste à l'écran plusieurs captures de suite, puis remonte quand
// le chat défile : on garde le fil des lignes déjà lues et on ne compte que celles qui le prolongent.
// Comme ailleurs (bandeau des Songes, forgemagie), une capture n'est prise en compte qu'une fois lue deux fois pareil.
import { norm, similar } from './match';

/** Lignes gardées en mémoire (le chat de Dofus en montre une quinzaine). */
const HISTORY = 120;
/** Au-delà de ce nombre de lignes toutes inconnues, c'est un saut (pas des gains arrivés d'un coup). */
const JUMP = 4;

/** Deux lectures « pareilles » : même nombre de lignes, chacune semblable malgré le bruit de l'OCR. */
export function sameFrame(a: string[], b: string[]) {
  return a.length === b.length && a.every((l, i) => similar(l, b[i]));
}

/**
 * Où la capture `next` se raccroche au fil `known` : le plus long début de `next` qu'on retrouve d'affilée dans
 * `known` (une ligne mal lue au milieu est tolérée). Renvoie le nombre de lignes de `next` déjà connues.
 * À longueur égale, l'endroit le plus récent du fil l'emporte.
 */
export function overlap(known: string[], next: string[]): number {
  let best = 0;
  for (let p = 0; p < known.length; p++) {
    let j = 0;
    while (j < next.length && p + j < known.length) {
      if (similar(known[p + j], next[j])) { j++; continue; }
      // une ligne mal lue, encadrée par des lignes reconnues
      if (j > 0 && j + 1 < next.length && p + j + 1 < known.length && similar(known[p + j + 1], next[j + 1])) { j += 2; continue; }
      break;
    }
    if (j >= best && j > 0) best = j;
  }
  return best;
}

export class ChatFollower {
  private pending: string[] | null = null;
  private known: string[] | null = null;

  /** Oublie tout (zone recadrée, suivi relancé) : la prochaine capture confirmée sert de point de départ. */
  reset() { this.pending = null; this.known = null; }

  /**
   * Une lecture de la zone. Renvoie les indices des lignes nouvelles une fois la lecture confirmée (deux fois la même
   * de suite), sinon null. La toute première lecture confirmée sert de point de départ : ce qui est déjà dans le chat
   * à l'ouverture ne compte pas.
   */
  push(raw: string[]): Set<number> | null {
    const lines = raw.map((l) => l.trim()).filter((l) => norm(l).length >= 3);
    if (!lines.length) { this.pending = null; return null; }
    if (!this.pending || !sameFrame(this.pending, lines)) { this.pending = lines; return null; }
    this.pending = null;
    if (!this.known) { this.known = lines.slice(-HISTORY); return new Set(); }
    const seen = overlap(this.known, lines);
    // rien de commun avec ce qu'on a lu, sur un chat bien rempli : autre onglet du chat, fenêtre posée dessus…
    // On repart de là sans rien compter, plutôt que recompter tout ce qui est affiché.
    if (!seen && lines.length >= JUMP) { this.known = [...this.known, ...lines].slice(-HISTORY); return new Set(); }
    const fresh = new Set<number>();
    for (let i = seen; i < lines.length; i++) fresh.add(i);
    if (fresh.size) this.known = [...this.known, ...lines.slice(seen)].slice(-HISTORY);
    return fresh;
  }
}
