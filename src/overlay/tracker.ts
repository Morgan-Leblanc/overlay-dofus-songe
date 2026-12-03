// Suivi automatique des Songes : à chaque capture du jeu (voir captureLoop), on lit le bandeau des Songes.
import { ObsCaptureLoop, loopProblem, pickSource, type LoopDeps, type LoopSnapshot } from './captureLoop';
import { readBanner, type OcrEngine } from './ocr';
import { parseBanner, ReadingFilter, type Reading } from './banner';
import type { OverlayState } from './model';

export { pickSource, type TrackerError } from './captureLoop';

export const TICK_MS = 1500;
/** Sans bandeau des Songes lu pendant ce délai, on considère que le joueur n'est plus en songe. */
export const AWAY_MS = 20000;

export interface TrackerSnapshot extends LoopSnapshot {
  last: Reading | null;
  /** Moment de la dernière lecture du bandeau des Songes (0 : jamais). */
  seenAt: number;
}

export interface TrackerDeps extends LoopDeps {
  getState: () => OverlayState;
  /** Une lecture confirmée (deux fois la même de suite). */
  onReading: (r: Reading) => void;
  read?: (imageData: string, engine: OcrEngine) => Promise<string>;
}

export class AutoTracker extends ObsCaptureLoop {
  private filter = new ReadingFilter();
  private last: Reading | null = null;
  private seenAt = 0;

  constructor(private deps: TrackerDeps) { super(deps); }

  protected settings() { return this.deps.getState(); }

  snapshot(): TrackerSnapshot {
    return { ...this.loopSnapshot(), last: this.last, seenAt: this.seenAt };
  }

  /** Mode double overlay : la capture vient de la boucle partagée (src/multi/sharedLoop.ts). */
  feed(imageData: string, engine: OcrEngine, now: number) { return this.handle(imageData, engine, now); }

  protected async handle(imageData: string, engine: OcrEngine, now: number) {
    const text = await (this.deps.read ?? readBanner)(imageData, engine);
    const r = parseBanner(text);
    if (!r.depth) return;
    this.last = r;
    this.seenAt = now;
    const confirmed = this.filter.push(r);
    if (confirmed && !this.disposed) this.deps.onReading(confirmed);
  }
}

/**
 * Option « Seulement en songe » : vrai quand le suivi lit bien les captures mais n'a pas vu le bandeau des Songes
 * depuis AWAY_MS. Une lecture ratée isolée ne suffit pas, et sans suivi actif on ne sait pas où est le joueur :
 * le compteur reste alors affiché.
 */
export function isAway(snap: Pick<TrackerSnapshot, 'seenAt' | 'activeSince'>, state: Pick<OverlayState, 'onlySongs'>, now: number) {
  return state.onlySongs && snap.activeSince > 0 && now - Math.max(snap.seenAt, snap.activeSince) > AWAY_MS;
}

/** La ligne « Suivi auto » du panneau : une consigne précise par cas plutôt qu'un message unique. */
export function statusText(snap: TrackerSnapshot, state: Pick<OverlayState, 'obsOn' | 'obsPort' | 'obsSource'>): { text: string; ok: boolean } {
  const ok = snap.connected && snap.ocrReady && !snap.error;
  const problem = loopProblem(snap, state);
  if (problem) return { text: problem, ok };
  const src = snap.source || pickSource(snap.sources, state.obsSource) || '…';
  const read = snap.last ? `lu : salle ${snap.last.depth}, ${snap.last.diff || '?'} ${snap.last.level || ''}` : 'bandeau des Songes pas encore vu';
  return { text: `Suivi auto : connecté à OBS · source « ${src} » · ` + read, ok };
}
