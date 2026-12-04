// Mode double overlay (/multi) : une seule connexion OBS et une seule capture par passage, lue par les deux suivis
// (bandeau des Songes, puis fenêtre de forgemagie cadrée).
import { useEffect, useRef } from 'react';
import { ObsCaptureLoop, type LoopDeps, type ObsSettings } from '../overlay/captureLoop';
import type { OcrEngine } from '../overlay/ocr';

/** Un suivi branché sur la boucle partagée (AutoTracker, ForgeTracker). */
export interface Reader {
  feed(imageData: string, engine: OcrEngine, now: number): Promise<void>;
  snapshot(): { seenAt: number };
}

const OBS_KEYS = ['obsOn', 'obsPort', 'obsPass', 'obsSource'] as const;
export const obsFields = (s: ObsSettings): ObsSettings => ({ obsOn: s.obsOn, obsPort: s.obsPort, obsPass: s.obsPass, obsSource: s.obsSource });
const same = (a: ObsSettings, b: ObsSettings) => OBS_KEYS.every((k) => a[k] === b[k]);

export class SharedLoop extends ObsCaptureLoop {
  private readers = new Map<string, Reader>();
  /** Connexion OBS commune aux deux overlays (null : aucun ne l'a encore donnée). */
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
    return () => { if (this.readers.get(name) === r) this.readers.delete(name); };
  }

  /** Dernière fois que ce suivi a reconnu son écran (0 : jamais). */
  seenAt(name: string) { return this.readers.get(name)?.snapshot().seenAt ?? 0; }

  protected async handle(imageData: string, engine: OcrEngine, now: number) {
    // une lecture ratée d'un côté ne doit pas empêcher l'autre de lire
    for (const r of this.readers.values()) {
      try { await r.feed(imageData, engine, now); } catch { /* lecture suivante au prochain passage */ }
    }
  }
}

export type MultiMode = 'songes' | 'forge';

/** Réglages de bascule (onglet Multi de la page Mon overlay). */
export interface SwitchRules {
  defaultMode: MultiMode | 'rien';
  priority: MultiMode;
  /** Un écran compte comme « vu » pendant ce délai après sa dernière lecture. */
  holdMs: number;
}

/**
 * Quel overlay montrer (null : rien). L'écran lu dans la capture gagne, la priorité départage les deux ;
 * sinon l'overlay par défaut. Sans suivi actif on ne sait pas où est le joueur : l'overlay par défaut
 * (les Songes si le défaut est « rien », pour ne pas laisser la source vide).
 */
export function pickMode(now: number, songesSeen: number, forgeSeen: number, active: boolean, rules: SwitchRules): MultiMode | null {
  const fallback = rules.defaultMode === 'rien' ? null : rules.defaultMode;
  if (!active) return fallback ?? 'songes';
  const seen = { songes: !!songesSeen && now - songesSeen < rules.holdMs, forge: !!forgeSeen && now - forgeSeen < rules.holdMs };
  const order: MultiMode[] = rules.priority === 'forge' ? ['forge', 'songes'] : ['songes', 'forge'];
  return order.find((m) => seen[m]) ?? fallback;
}

/**
 * Branche le panneau d'un overlay sur la connexion commune : une modification faite dans ce panneau devient
 * la connexion des deux, et celle faite dans l'autre panneau est recopiée ici.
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
