// Overlay multi (/multi) : une seule connexion OBS et une seule capture par passage, lue par chaque suivi
// (bandeau des Songes, fenêtre de forgemagie cadrée, zone du chat du farm).
import { useEffect, useRef } from 'react';
import { ObsCaptureLoop, type LoopDeps, type ObsSettings } from '../overlay/captureLoop';
import type { OcrEngine } from '../overlay/ocr';
import type { MultiMode } from '../lib/style';

/** Un suivi branché sur la boucle partagée (AutoTracker, ForgeTracker, FarmTracker). */
export interface Reader {
  feed(imageData: string, engine: OcrEngine, now: number): Promise<void>;
  snapshot(): { seenAt: number };
}

const OBS_KEYS = ['obsOn', 'obsPort', 'obsPass', 'obsSource'] as const;
export const obsFields = (s: ObsSettings): ObsSettings => ({ obsOn: s.obsOn, obsPort: s.obsPort, obsPass: s.obsPass, obsSource: s.obsSource });
const same = (a: ObsSettings, b: ObsSettings) => OBS_KEYS.every((k) => a[k] === b[k]);

export class SharedLoop extends ObsCaptureLoop {
  private readers = new Map<string, Reader>();
  /** Durée de la dernière lecture de chaque suivi, en ms (débogage depuis la console d'OBS : __multi.timings()). */
  private lastMs: Record<string, number> = {};
  /** Connexion OBS commune aux overlays (null : aucun ne l'a encore donnée). */
  private obs: ObsSettings | null = null;

  constructor(deps: LoopDeps = {}) { super(deps); }

  protected settings(): ObsSettings {
    return this.obs ?? { obsOn: false, obsPort: 4455, obsPass: '', obsSource: '' };
  }

  /** Réglages OBS actuels (pour aligner le panneau de l'autre overlay). */
  current() { return this.obs; }

  /**
   * Un overlay propose ses réglages OBS. Au chargement (initial), un réglage sans mot de passe ne remplace pas
   * celui de l'autre overlay ; ensuite, la dernière modification faite dans un panneau l'emporte.
   * Renvoie vrai si la connexion commune a changé.
   */
  offer(s: ObsSettings, initial: boolean): boolean {
    const next = obsFields(s);
    if (this.obs && same(this.obs, next)) return false;
    if (initial && this.obs && !next.obsPass && this.obs.obsPass) return false;
    this.obs = next;
    return true;
  }

  register(name: string, r: Reader): () => void {
    this.readers.set(name, r);
    return () => { if (this.readers.get(name) === r) { this.readers.delete(name); delete this.lastMs[name]; } };
  }

  /** Dernière fois que ce suivi a reconnu son écran (0 : jamais). */
  seenAt(name: string) { return this.readers.get(name)?.snapshot().seenAt ?? 0; }

  /** Durées de la dernière capture lue : par suivi, et au total (à comparer à l'intervalle entre deux passages). */
  timings(): { total: number; readers: Record<string, number> } {
    const readers = { ...this.lastMs };
    return { total: Object.values(readers).reduce((t, ms) => t + ms, 0), readers };
  }

  protected async handle(imageData: string, engine: OcrEngine, now: number) {
    // une lecture ratée d'un côté ne doit pas empêcher les autres de lire
    for (const [name, r] of this.readers) {
      const t0 = performance.now();
      try { await r.feed(imageData, engine, now); } catch { /* lecture suivante au prochain passage */ }
      this.lastMs[name] = Math.round(performance.now() - t0);
    }
  }
}

export type { MultiMode };

/** Réglages de bascule (onglet Multi de la page Mon overlay). */
export interface SwitchRules {
  defaultMode: MultiMode | 'rien';
  /** Ordre de priorité quand plusieurs écrans sont lus, du premier au dernier. */
  order: readonly MultiMode[];
  /** Un écran compte comme « vu » pendant ce délai après sa dernière lecture. */
  holdMs: number;
}

/**
 * Quel overlay montrer (null : rien). L'écran lu dans la capture gagne, l'ordre de priorité départage ;
 * sinon l'overlay par défaut. `seen` : dernière fois que chaque suivi a reconnu son écran (pour le farm, son dernier gain).
 * Sans suivi actif on ne sait pas où est le joueur : l'overlay par défaut
 * (les Songes si le défaut est « rien », pour ne pas laisser la source vide).
 */
export function pickMode(now: number, seen: Partial<Record<MultiMode, number>>, active: boolean, rules: SwitchRules): MultiMode | null {
  const fallback = rules.defaultMode === 'rien' ? null : rules.defaultMode;
  if (!active) return fallback ?? 'songes';
  const fresh = (m: MultiMode) => { const t = seen[m] ?? 0; return !!t && now - t < rules.holdMs; };
  return rules.order.find(fresh) ?? fallback;
}

/**
 * Branche le panneau d'un overlay sur la connexion commune : une modification faite dans ce panneau devient
 * la connexion de tous, et celle faite dans un autre panneau est recopiée ici.
 */
export function useSharedObs(shared: SharedLoop | null | undefined, state: ObsSettings, update: (p: Partial<ObsSettings>) => void) {
  const first = useRef(true);
  const { obsOn, obsPort, obsPass, obsSource } = state;
  useEffect(() => {
    if (!shared) return;
    const initial = first.current;
    first.current = false;
    if (shared.offer({ obsOn, obsPort, obsPass, obsSource }, initial) && !initial) shared.reset();
  }, [shared, obsOn, obsPort, obsPass, obsSource]);
  useEffect(() => {
    if (!shared) return;
    const id = setInterval(() => {
      const cur = shared.current();
      if (cur && !same(cur, { obsOn, obsPort, obsPass, obsSource })) update(cur);
    }, 500);
    return () => clearInterval(id);
  }, [shared, update, obsOn, obsPort, obsPass, obsSource]);
}
