import { useCallback, useEffect, useRef, useState } from 'react';
import { applyGains, DEMO_STATE, demoStep, loadSaved, normalize, parseSaved, save, STORAGE_KEY, type FarmState } from './model';
import { FarmTracker, TICK_MS, type FarmSnapshot } from './tracker';
import { searchItems, MIN_QUERY, slugQuery, type CategoryFilter, type ItemInfo } from './dofusdb';
import { onImages } from '../lib/api';
import { useSharedObs, type Reader, type SharedLoop } from '../multi/sharedLoop';

export type FarmPatch = Partial<FarmState> | ((s: FarmState) => Partial<FarmState>);

/**
 * État de l'overlay ; hors démo, gardé dans le navigateur d'OBS à chaque changement. Les sources et docks d'OBS
 * partagent ce stockage : un changement fait dans un dock « Farm » (page de contrôle) arrive dans la source, et
 * inversement (événement « storage »).
 */
export function useFarmState(demo: boolean) {
  const [state, setState] = useState<FarmState>(() => (demo ? DEMO_STATE : loadSaved()));
  const loaded = useRef(false);
  const fromOther = useRef(false);
  useEffect(() => {
    if (demo) return;
    if (!loaded.current) { loaded.current = true; return; }
    if (fromOther.current) { fromOther.current = false; return; }   // déjà écrit par l'autre page
    save(state);
  }, [state, demo]);
  useEffect(() => {
    if (demo) return;
    const on = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || e.newValue == null) return;
      fromOther.current = true;
      setState(parseSaved(e.newValue));
    };
    addEventListener('storage', on);
    return () => removeEventListener('storage', on);
  }, [demo]);
  const update = useCallback((p: FarmPatch) => {
    setState((s) => normalize({ ...s, ...(typeof p === 'function' ? p(s) : p) }));
  }, []);
  return { state, update, setState };
}

/** Démo (accueil, aperçu de l'atelier) : un item gagne quelques unités toutes les 3 s (parfois deux, fin de combat). */
export function useFarmDemo(enabled: boolean, setState: (f: (s: FarmState) => FarmState) => void) {
  useEffect(() => {
    if (!enabled) return;
    const slow = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const id = setInterval(() => setState((s) => demoStep(s, Math.random(), Date.now())), slow ? 5000 : 3000);
    return () => clearInterval(id);
  }, [enabled, setState]);
}

/**
 * Fait tourner le comptage automatique ; renvoie son état et de quoi capturer l'écran pour le cadrage.
 * Avec `shared` (overlay multi), la capture vient de la boucle commune : le farm y est inscrit comme suivi, et il y
 * compte comme « vu » à chaque gain nouveau (le chat, lui, est toujours à l'écran).
 */
export function useFarmTrack(state: FarmState, update: (p: FarmPatch) => void, enabled: boolean, shared?: SharedLoop | null, chars: string[] = []) {
  const stateRef = useRef(state);
  stateRef.current = state;
  const charsRef = useRef(chars);
  charsRef.current = chars;
  const tracker = useRef<FarmTracker | null>(null);
  const [snap, setSnap] = useState<FarmSnapshot | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const t = new FarmTracker({
      getState: () => stateRef.current,
      onGains: (gains, fight) => update((s) => ({ ...applyGains(s, gains, Date.now()), ...(fight ? { lastFight: fight } : {}) })),
      getChars: () => charsRef.current,
    });
    tracker.current = t;
    (window as unknown as { __farm: FarmTracker }).__farm = t;   // débogage depuis la console d'OBS
    if (shared) {
      const reader: Reader = { feed: (img, engine, now) => t.feed(img, engine, now), snapshot: () => ({ seenAt: t.snapshot().gainAt }) };
      const off = shared.register('farm', reader);
      const id = setInterval(() => setSnap({ ...t.snapshot(), ...shared.loopSnapshot() }), TICK_MS);
      return () => { clearInterval(id); off(); t.dispose(); tracker.current = null; };
    }
    const id = setInterval(() => { void t.tick(); setSnap(t.snapshot()); }, TICK_MS);
    return () => { clearInterval(id); t.dispose(); tracker.current = null; };
  }, [enabled, update, shared]);
  useSharedObs(enabled ? shared : null, state, update);
  const reconnect = useCallback(() => (shared ?? tracker.current)?.reset(), [shared]);
  const capture = useCallback(() => (shared ?? tracker.current)?.capture() ?? Promise.resolve(null), [shared]);
  return { snap, reconnect, capture };
}

const NO_CHARS: string[] = [];

/**
 * Lu une fois à l'ouverture sur Mon overlay : l'adresse du fichier d'apparence de l'atelier (onglet Farm) et les
 * personnages du streamer (ceux des Songes), dont seul le butin de fin de combat compte.
 */
export function useFarmMine(key: string | null) {
  const [mine, setMine] = useState<{ styleUrl: string | null; chars: string[] }>({ styleUrl: null, chars: NO_CHARS });
  useEffect(() => {
    if (!key) return;
    return onImages(key, (d) => setMine({ styleUrl: d.styles?.farm ?? null, chars: d.chars?.length ? d.chars : NO_CHARS }));
  }, [key]);
  return mine;
}

export interface SearchState { items: ItemInfo[]; loading: boolean; error: string }

/** Recherche DofusDB, lancée 300 ms après la dernière frappe ; la recherche précédente est annulée. */
export function useItemSearch(query: string, cat: CategoryFilter, delay = 300): SearchState {
  const [res, setRes] = useState<SearchState>({ items: [], loading: false, error: '' });
  useEffect(() => {
    if (slugQuery(query).length < MIN_QUERY) { setRes({ items: [], loading: false, error: '' }); return; }
    const ctrl = new AbortController();
    setRes((r) => ({ ...r, loading: true, error: '' }));
    const id = setTimeout(() => {
      searchItems(query, cat, { signal: ctrl.signal }).then(
        (items) => { if (!ctrl.signal.aborted) setRes({ items, loading: false, error: '' }); },
        (e) => { if (!ctrl.signal.aborted) setRes({ items: [], loading: false, error: (e as Error)?.message?.startsWith('DofusDB') ? (e as Error).message : 'DofusDB ne répond pas. Réessaie dans un instant.' }); },
      );
    }, delay);
    return () => { clearTimeout(id); ctrl.abort(); };
  }, [query, cat, delay]);
  return res;
}
