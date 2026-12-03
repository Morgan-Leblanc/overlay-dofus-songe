import { useCallback, useEffect, useRef, useState } from 'react';
import { applyReading, DEMO_EXO, DEMO_STATE, demoStep, loadSaved, normalize, save, type ForgeState } from './model';
import { ForgeTracker, TICK_MS, type ForgeSnapshot } from './tracker';
import { fetchImages } from '../lib/api';
import { useSharedObs, type SharedLoop } from '../multi/sharedLoop';

export type ForgePatch = Partial<ForgeState> | ((s: ForgeState) => Partial<ForgeState>);

/** État de l'overlay ; hors démo, gardé dans le navigateur (donc dans OBS) à chaque changement. */
export function useForgeState(demo: boolean) {
  const [state, setState] = useState<ForgeState>(() => (demo ? DEMO_STATE : loadSaved()));
  const loaded = useRef(false);
  useEffect(() => {
    if (demo) return;
    if (!loaded.current) { loaded.current = true; return; }
    save(state);
  }, [state, demo]);
  const update = useCallback((p: ForgePatch) => {
    setState((s) => normalize({ ...s, ...(typeof p === 'function' ? p(s) : p) }));
  }, []);
  return { state, update, setState };
}

/** Démo de la page d'accueil : une rune toutes les 2,5 s, et un exo de temps en temps. */
export function useForgeDemo(enabled: boolean, setState: (f: (s: ForgeState) => ForgeState) => void, onExo: (label: string) => void) {
  useEffect(() => {
    if (!enabled) return;
    const slow = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id = setInterval(() => {
      const roll = Math.random();
      setState((s) => demoStep(s, roll).state);
      if (roll < DEMO_EXO) onExo('1 PM');
    }, slow ? 5000 : 2500);
    return () => clearInterval(id);
  }, [enabled, setState, onExo]);
}

/** Fait tourner le suivi OBS de la forgemagie ; renvoie son état et de quoi capturer l'écran pour le cadrage. */
export function useForgeTrack(state: ForgeState, update: (p: ForgePatch) => void, onExo: (label: string) => void, enabled: boolean, shared?: SharedLoop | null) {
  const stateRef = useRef(state);
  stateRef.current = state;
  const tracker = useRef<ForgeTracker | null>(null);
  const [snap, setSnap] = useState<ForgeSnapshot | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const t = new ForgeTracker({
      getState: () => stateRef.current,
      onReading: (r, prev) => {
        const { patch, exos } = applyReading(stateRef.current, prev, r, Date.now());
        update(patch);
        if (exos.length && patch.lastExo) onExo(patch.lastExo.label);
      },
    });
    tracker.current = t;
    (window as unknown as { __forge: ForgeTracker }).__forge = t;   // débogage depuis la console d'OBS
    if (shared) {
      const off = shared.register('forge', t);
      const id = setInterval(() => setSnap({ ...t.snapshot(), ...shared.loopSnapshot() }), TICK_MS);
      return () => { clearInterval(id); off(); t.dispose(); tracker.current = null; };
    }
    const id = setInterval(() => { void t.tick(); setSnap(t.snapshot()); }, TICK_MS);
    return () => { clearInterval(id); t.dispose(); tracker.current = null; };
  }, [enabled, update, onExo, shared]);
  useSharedObs(enabled ? shared : null, state, update);

  const reconnect = useCallback(() => (shared ?? tracker.current)?.reset(), [shared]);
  const capture = useCallback(() => (shared ?? tracker.current)?.capture() ?? Promise.resolve(null), [shared]);
  return { snap, reconnect, capture };
}

/** « à l'instant », « il y a 5 min », « il y a 3 h », « il y a 2 j ». */
export function ago(at: number, now: number) {
  const s = Math.max(0, (now - at) / 1000);
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  return `il y a ${Math.floor(s / 86400)} j`;
}

export interface ForgeImages { back: string | null; front: string | null; style?: string | null }

/** Images envoyées depuis la page Mon overlay (onglet Forgemagie) ; relues chaque minute. */
export function useForgeImages(key: string | null): ForgeImages {
  const [imgs, setImgs] = useState<ForgeImages>({ back: null, front: null });
  useEffect(() => {
    if (!key) return;
    let alive = true;
    const load = async () => {
      const d = await fetchImages(key).catch(() => null);
      if (!alive || !d) return;
      const next = { back: d.forgeBack ?? null, front: d.forgeFront ?? null, style: d.styles?.forge ?? null };
      setImgs((cur) => (cur.back === next.back && cur.front === next.front && cur.style === next.style ? cur : next));
    };
    void load();
    const id = setInterval(load, 60_000);
    return () => { alive = false; clearInterval(id); };
  }, [key]);
  return imgs;
}
