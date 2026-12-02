// Lecture du bandeau des Songes (« Palier V · Profondeur 26 », « Paradoxe 4 ») dans le texte reconnu par l'OCR.
import { TIERS, ROOMS, type Difficulty, type OverlayState } from './model';

export interface Reading { depth: number; diff: Difficulty | ''; level: number }

/** Corrige les confusions courantes de l'OCR sur les chiffres (l → 1, O → 0, S → 5…). */
export const fixNum = (t: string) =>
  parseInt(t.replace(/[Il|!]/g, '1').replace(/[Oo]/g, '0').replace(/[Ss]/g, '5').replace(/[Gb]/g, '6').replace(/[Zz]/g, '2').replace(/B/g, '8'), 10);

export function parseBanner(text: string): Reading {
  const out: Reading = { depth: 0, diff: '', level: 0 };
  let m = /Pro\w*ndeur\s*[:.]?\s*([0-9IlOoSsGbZzB|!]{1,2})(?![0-9A-Za-z])/.exec(text);
  if (m) out.depth = fixNum(m[1]) || 0;
  m = /(R.ve|Parad\w*|Cauch\w*)\s*([0-9Il|!])/.exec(text);
  if (m) {
    out.diff = /^R/.test(m[1]) ? 'Rêve' : /^P/.test(m[1]) ? 'Paradoxe' : 'Cauchemar';
    out.level = fixNum(m[2]) || 0;
  }
  m = /Pa[l1I]ier\s*([IVX1l|]{1,3})(?![A-Za-z])/.exec(text);
  if (m && out.depth) {
    // contrôle : la profondeur doit coller au palier affiché
    const pal = ({ I: 1, II: 2, III: 3, IV: 4, V: 5 } as Record<string, number>)[m[1].replace(/[1l|]/g, 'I')];
    if (pal) {
      const { from, to } = TIERS[pal - 1];
      if (out.depth < from || out.depth > to) out.depth = 0;
    }
  }
  if (out.depth < 1 || out.depth > ROOMS) out.depth = 0;
  return out;
}

/**
 * N'accepte une lecture qu'après deux lectures identiques de suite, et une seule fois :
 * une lecture ratée isolée ne fait pas sauter le compteur.
 */
export class ReadingFilter {
  private candidate = '';
  private seen = 0;

  push(r: Reading): Reading | null {
    if (!r.depth) return null;
    const key = r.depth + '|' + r.diff + '|' + r.level;
    if (key === this.candidate) this.seen++;
    else { this.candidate = key; this.seen = 1; }
    return this.seen === 2 ? r : null;
  }
}

/** Ce qu'une lecture confirmée change au compteur. La profondeur qui redescend signale une nouvelle run. */
export function applyReading(s: OverlayState, r: Reading): { patch: Partial<OverlayState>; newRun: boolean } {
  const patch: Partial<OverlayState> = {};
  const newRun = r.depth < s.room;
  if (newRun) patch.runs = s.runs + 1;
  if (r.depth !== s.room) patch.room = r.depth;
  if (r.diff && r.diff !== s.diff) patch.diff = r.diff;
  if (r.level && r.level !== s.level) patch.level = r.level;
  return { patch, newRun };
}
