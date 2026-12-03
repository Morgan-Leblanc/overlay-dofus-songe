// Suivi automatique de la forgemagie : à chaque capture du jeu, on lit la fenêtre de forgemagie cadrée.
import { ObsCaptureLoop, loopProblem, pickSource, type LoopDeps, type LoopSnapshot } from '../overlay/captureLoop';
import type { OcrEngine } from '../overlay/ocr';
import { readForge, type Region } from './ocr';
import { ForgeFilter, type ForgeReading } from './parse';
import type { ForgeState } from './model';

/** La lecture de trois zones prend plus de temps que le bandeau des Songes. */
export const TICK_MS = 2000;

export interface ForgeSnapshot extends LoopSnapshot {
  last: ForgeReading | null;
  /** Dernière fois que la fenêtre de forgemagie a été lue (0 : jamais). */
  seenAt: number;
}

export interface ForgeDeps extends LoopDeps {
  getState: () => ForgeState;
  /** Lecture confirmée (deux fois la même de suite), avec la précédente pour comparer. */
  onReading: (r: ForgeReading, prev: ForgeReading | null) => void;
  read?: (imageData: string, engine: OcrEngine, region: Region) => Promise<ForgeReading>;
}

export class ForgeTracker extends ObsCaptureLoop {
  private filter = new ForgeFilter();
  private confirmed: ForgeReading | null = null;
  private last: ForgeReading | null = null;
  private seenAt = 0;

  constructor(private deps: ForgeDeps) { super(deps); }

  protected settings() { return this.deps.getState(); }

  snapshot(): ForgeSnapshot {
    return { ...this.loopSnapshot(), last: this.last, seenAt: this.seenAt };
  }

  /** Mode double overlay : la capture vient de la boucle partagée (src/multi/sharedLoop.ts). */
  feed(imageData: string, engine: OcrEngine, now: number) { return this.handle(imageData, engine, now); }

  protected async handle(imageData: string, engine: OcrEngine, now: number) {
    const region = this.deps.getState().region;
    if (!region) return;
    const r = await (this.deps.read ?? readForge)(imageData, engine, region);
    if (!r.lines.length) return;
    this.last = r;
    this.seenAt = now;
    const ok = this.filter.push(r);
    if (!ok || this.disposed) return;
    const prev = this.confirmed;
    this.confirmed = ok;
    this.deps.onReading(ok, prev);
  }
}

/** La ligne « Suivi auto » du panneau. */
export function forgeStatus(snap: ForgeSnapshot, state: ForgeState, now: number): { text: string; ok: boolean } {
  const ok = snap.connected && snap.ocrReady && !snap.error;
  const problem = loopProblem(snap, state);
  if (problem) return { text: problem, ok };
  if (!state.region) return { text: 'Suivi auto : connecté à OBS. Cadre la fenêtre de forgemagie (bouton ci-dessous).', ok: false };
  const src = snap.source || pickSource(snap.sources, state.obsSource) || '…';
  const seen = snap.seenAt && now - snap.seenAt < 10_000
    ? `forgemagie lue : ${snap.last?.lines.length ?? 0} lignes`
    : 'fenêtre de forgemagie pas vue (ouverte et bien cadrée ?)';
  return { text: `Suivi auto : connecté à OBS · source « ${src} » · ${seen}`, ok };
}
