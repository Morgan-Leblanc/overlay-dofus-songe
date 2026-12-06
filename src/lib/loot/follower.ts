// Une seule lecture comptée par combat : la fenêtre de fin de combat reste à l'écran plusieurs captures, peut être
// fermée puis rouverte, et l'overlay peut être rechargé entre deux. Commun au Farm et aux Songes.
import { levenshtein } from '../../farm/match';
import type { Named } from '../../farm/match';
import type { CombatReading } from './engine';

/** Chiffres de la durée et des tours (« 01:33 • 11 » → « 013311 ») d'une empreinte ; vide s'ils n'ont pas été lus. */
export const stampOf = (key: string) => (key.split(' | ')[0] ?? '').replace(/\D/g, '');

/**
 * Deux empreintes du même combat malgré le bruit de l'OCR : même butin, même durée et mêmes tours (une faute de
 * lecture), mêmes chiffres de ligne (deux fautes). La durée est indispensable : deux combats d'affilée peuvent
 * rapporter exactement la même expérience.
 */
export function sameFight(a: string, b: string): boolean {
  if (a === b) return true;
  const [, da, la] = a.split(' | '), [, db, lb] = b.split(' | ');
  if (la !== lb) return false;
  const sa = stampOf(a), sb = stampOf(b);
  if (sa.length < 3 || sb.length < 3 || levenshtein(sa, sb, 1) > 1) return false;
  return levenshtein((da ?? '').replace(/\D/g, ''), (db ?? '').replace(/\D/g, ''), 2) <= 2;
}

/**
 * Compte chaque fenêtre de fin de combat une fois : une lecture n'est retenue que confirmée (deux fois la même
 * de suite) ; ensuite, tant que la fenêtre reste à l'écran (ou qu'on change d'onglet), plus rien. Une fenêtre
 * fermée puis rouverte avec la même empreinte (même durée et mêmes tours, même expérience, même butin) n'est pas
 * recomptée ; un nouveau combat, apparu après une absence de la fenêtre, a une autre durée ou d'autres tours.
 */
export class CombatFollower<T extends Named = Named> {
  private pending: CombatReading<T> | null = null;
  /** La fenêtre est à l'écran depuis une lecture retenue (remis à faux après ABSENT captures sans elle). */
  private open = false;
  private missing = 0;

  constructor(private last = '') {}

  /** Empreinte du dernier combat compté (gardée par l'overlay, pour ne pas recompter après un rechargement). */
  get lastKey() { return this.last; }

  /** Une capture : la lecture de la fenêtre (null si absente). Renvoie la lecture à compter, une seule fois. */
  push(r: CombatReading<T> | null): CombatReading<T> | null {
    if (!r) {
      this.pending = null;
      if (++this.missing >= ABSENT) this.open = false;
      return null;
    }
    this.missing = 0;
    // sans durée ni tours lisibles, pas d'empreinte fiable : on attend une meilleure lecture plutôt que risquer
    // de recompter (ou de confondre deux combats à la même expérience)
    if (this.open || stampOf(r.key).length < 3) return null;
    if (!this.pending || !sameFight(this.pending.key, r.key)) { this.pending = r; return null; }
    this.pending = null;
    this.open = true;
    if (this.last && sameFight(this.last, r.key)) return null;
    this.last = r.key;
    return r;
  }
}
/** Captures sans la fenêtre avant de la considérer fermée (une lecture ratée ne la ferme pas). */
export const ABSENT = 2;
