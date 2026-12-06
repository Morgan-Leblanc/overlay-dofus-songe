// Comptage automatique de l'overlay Farm : à chaque capture du jeu (voir captureLoop), on lit la ou les zones cadrées
// (le chat), on ne garde que les lignes nouvelles (ChatFollower) et on y cherche les gains des items suivis.
import { ObsCaptureLoop, loopProblem, pickSource, type LoopDeps, type LoopSnapshot } from '../overlay/captureLoop';
import type { OcrEngine } from '../overlay/ocr';
import type { Region } from '../forge/ocr';
import { readZones } from './ocr';
import { ChatFollower } from './chat';
import { gainsIn, type Gain } from './parse';
import type { FarmItem, FarmState } from './model';

export const TICK_MS = 1500;

export interface FarmSnapshot extends LoopSnapshot {
  /** Lignes lues à la dernière capture, toutes zones confondues. */
  lines: number;
  /** Dernière capture où la zone a donné du texte (0 : jamais). */
  seenAt: number;
  /**
   * Dernière capture où un gain nouveau a été compté (0 : jamais). Pour l'overlay multi, c'est ce qui compte
   * comme « écran du farm vu » : le chat est toujours à l'écran, seule l'activité dit qu'on farme.
   */
  gainAt: number;
}

export interface FarmDeps extends LoopDeps {
  getState: () => FarmState;
  /** Gains lus dans des lignes nouvelles, confirmées par une double lecture. */
  onGains: (gains: Gain<FarmItem>[]) => void;
  read?: (imageData: string, engine: OcrEngine, regions: Region[]) => Promise<string[][]>;
}

const zonesKey = (r: Region[]) => JSON.stringify(r);

export class FarmTracker extends ObsCaptureLoop {
  private followers: ChatFollower[] = [];
  private zones = '';
  private lines = 0;
  private seenAt = 0;
  private gainAt = 0;

  constructor(private deps: FarmDeps) { super(deps); }

  protected settings() { return this.deps.getState(); }

  snapshot(): FarmSnapshot {
    return { ...this.loopSnapshot(), lines: this.lines, seenAt: this.seenAt, gainAt: this.gainAt };
  }

  /** Mode « nourri de l'extérieur » (boucle partagée, tests). */
  feed(imageData: string, engine: OcrEngine, now: number) { return this.handle(imageData, engine, now); }

  protected async handle(imageData: string, engine: OcrEngine, now: number) {
    const s = this.deps.getState();
    if (!s.autoCount || !s.regions.length || !s.items.length) return;
    // zones recadrées : on repart de zéro (le fil de lecture d'avant ne vaut plus)
    if (zonesKey(s.regions) !== this.zones) {
      this.zones = zonesKey(s.regions);
      this.followers = s.regions.map(() => new ChatFollower());
    }
    const zones = await (this.deps.read ?? readZones)(imageData, engine, s.regions);
    this.lines = zones.reduce((t, z) => t + z.length, 0);
    if (this.lines) this.seenAt = now;
    const gains: Gain<FarmItem>[] = [];
    zones.forEach((lines, i) => {
      const fresh = this.followers[i]?.push(lines);
      if (fresh?.size) gains.push(...gainsIn(lines, fresh, this.deps.getState().items));
    });
    if (gains.length && !this.disposed) {
      this.gainAt = now;
      this.deps.onGains(gains);
    }
  }
}

/** La ligne « Suivi auto » du panneau. */
export function farmStatus(snap: FarmSnapshot, state: FarmState, now: number): { text: string; ok: boolean } {
  const ok = snap.connected && snap.ocrReady && !snap.error;
  if (!state.autoCount) return { text: 'Comptage auto : coupé (compteurs à la main).', ok: false };
  const problem = loopProblem(snap, state);
  if (problem) return { text: problem, ok };
  if (!state.regions.length) return { text: 'Suivi auto : connecté à OBS. Cadre la zone du chat (bouton ci-dessous).', ok: false };
  if (!state.items.length) return { text: 'Suivi auto : connecté à OBS. Ajoute au moins un item à suivre.', ok: false };
  const src = snap.source || pickSource(snap.sources, state.obsSource) || '…';
  const seen = snap.seenAt && now - snap.seenAt < 10_000 ? `chat lu : ${snap.lines} lignes` : 'pas de texte dans la zone (chat visible et bien cadré ?)';
  return { text: `Suivi auto : connecté à OBS · source « ${src} » · ${seen}`, ok };
}
