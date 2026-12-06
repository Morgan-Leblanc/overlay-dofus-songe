import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEMO_STATE, demoStep, initialState, loadSaved, normalize, saveFields, DEFAULTS,
  type MyImages, type OverlayState,
} from './model';
import { cachedLegends, fetchLegends, type Legend } from './legends';
import { AutoTracker, TICK_MS, type TrackerSnapshot } from './tracker';
import { applyReading } from './banner';
import { onImages } from '../lib/api';
import { useSharedObs, type SharedLoop } from '../multi/sharedLoop';

type Patch = Partial<OverlayState> | ((s: OverlayState) => Partial<OverlayState>);

/**
 * État du compteur. Hors démo, chaque champ modifié est gardé dans le navigateur (donc dans OBS)
 * et survit à un redémarrage.
 */
export function useOverlayState(demo: boolean) {
  const [state, setState] = useState<OverlayState>(() => (demo ? DEMO_STATE : initialState(loadSaved())));
  const savedKeys = useRef(new Set(demo ? [] : (Object.keys(loadSaved()) as (keyof OverlayState)[])));
  const loaded = useRef(false);

  useEffect(() => {
    if (demo) return;
    if (!loaded.current) { loaded.current = true; return; }   // rien de neuf à écrire au chargement
    saveFields(state, savedKeys.current);
  }, [state, demo]);

  const update = useCallback((patch: Patch) => {
    setState((s) => {
      const p = typeof patch === 'function' ? patch(s) : patch;
      for (const k of Object.keys(p) as (keyof OverlayState)[]) savedKeys.current.add(k);
      return normalize({ ...s, ...p });
    });
  }, []);

  const reset = useCallback(() => {
    savedKeys.current.clear();
    setState({ ...DEFAULTS });
  }, []);

  // démo de la page d'accueil : la run avance toute seule
  useEffect(() => {
    if (!demo) return;
    const slow = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id = setInterval(() => setState(demoStep), slow ? 4000 : 1500);
    return () => clearInterval(id);
  }, [demo]);

  return { state, update, reset };
}

/** Images et personnages envoyés depuis la page Mon overlay, lus une fois à l'ouverture de l'overlay. */
export function useMyImages(key: string | null): MyImages | null {
  const [mine, setMine] = useState<MyImages | null>(null);
  useEffect(() => {
    if (!key) return;
    return onImages(key, (d) => {
      const style = d.styles?.songes ?? null;
      setMine(d.back || d.front || style || d.chars?.length ? { back: d.back, front: d.front, chars: d.chars || [], style } : null);
    });
  }, [key]);
  return mine;
}

export function useLegends(enabled: boolean): Legend[] {
  const [list, setList] = useState<Legend[]>(() => (enabled ? cachedLegends() : []));
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    void fetchLegends().then((l) => { if (alive && l.length) setList(l); });
    return () => { alive = false; };
  }, [enabled]);
  return list;
}

/** Drops auto (fin de combat) : la liste des légendes, mes persos, et le drop de l'overlay (le même que le bouton). */
export interface AutoDrops {
  legends: Legend[];
  chars: string[];
  /** `mine` : un de mes persos (grande apparition, comptée), sinon le groupe (reflet). */
  onDrop: (l: Legend, mine: boolean) => void;
}

/** Fait tourner le suivi automatique OBS et renvoie son état pour la ligne « Suivi auto ». */
export function useAutoTrack(
  state: OverlayState,
  update: (p: Patch) => void,
  onNewRun: () => void,
  enabled: boolean,
  /** Mode double overlay : la capture vient de la boucle partagée. */
  shared?: SharedLoop | null,
  drops?: AutoDrops,
) {
  const stateRef = useRef(state);
  stateRef.current = state;
  const dropsRef = useRef(drops);
  dropsRef.current = drops;
  const tracker = useRef<AutoTracker | null>(null);
  const [snap, setSnap] = useState<TrackerSnapshot | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const t = new AutoTracker({
      getState: () => stateRef.current,
      onReading: (r) => {
        const { patch, newRun } = applyReading(stateRef.current, r);
        if (newRun) onNewRun();
        if (Object.keys(patch).length) update(patch);
      },
      getLegends: () => dropsRef.current?.legends ?? [],
      getChars: () => dropsRef.current?.chars ?? [],
      onDrops: (found, fight) => {
        // l'empreinte d'abord : un rechargement de la source pendant l'animation ne recompte pas ce combat
        update({ lastFight: fight });
        // le groupe d'abord, puis mes drops : la grande apparition passe par-dessus le reflet
        for (const d of [...found].sort((a, b) => Number(a.mine) - Number(b.mine))) dropsRef.current?.onDrop(d.legend, d.mine);
      },
    });
    tracker.current = t;
    (window as unknown as { __obs: AutoTracker }).__obs = t;   // pour le débogage depuis la console d'OBS
    if (shared) {
      const off = shared.register('songes', t);
      const id = setInterval(() => setSnap({ ...t.snapshot(), ...shared.loopSnapshot() }), TICK_MS);
      return () => { clearInterval(id); off(); t.dispose(); tracker.current = null; };
    }
    const id = setInterval(() => { void t.tick(); setSnap(t.snapshot()); }, TICK_MS);
    return () => { clearInterval(id); t.dispose(); tracker.current = null; };
  }, [enabled, update, onNewRun, shared]);
  useSharedObs(enabled ? shared : null, state, update);

  /** À appeler quand le port ou le mot de passe change : reconnexion immédiate. */
  const reconnect = useCallback(() => (shared ?? tracker.current)?.reset(), [shared]);
  return { snap, reconnect };
}

/** Vrai quand l'image `src` a fini de charger (et faux dès qu'elle change). */
export function useImageStatus(src: string) {
  const [done, setDone] = useState<{ src: string; ok: boolean } | null>(null);
  return {
    loaded: !!src && done?.src === src && done.ok,
    onLoad: () => setDone({ src, ok: true }),
    onError: () => setDone({ src, ok: false }),
  };
}

/** Charge une image hors de la page pour savoir si elle existe (image de fond). */
export function useImageProbe(src: string) {
  const [ok, setOk] = useState('');
  useEffect(() => {
    if (!src) return;
    const img = new Image();
    img.onload = () => setOk(src);
    img.src = src;
    return () => { img.onload = null; };
  }, [src]);
  return !!src && ok === src;
}

/** Rejoue l'animation « flash » d'un élément. */
export function useFlash<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const flash = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.classList.remove('flash');
    void el.offsetWidth;   // force le navigateur à oublier l'animation précédente
    el.classList.add('flash');
  }, []);
  return [ref, flash] as const;
}
