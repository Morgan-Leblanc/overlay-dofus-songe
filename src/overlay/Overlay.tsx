import { useCallback, useEffect, useRef, useState } from 'react';
import { COLORS, cleanSrc, dragonSources, shortLegendName } from './model';
import type { Legend } from './legends';
import { useAutoTrack, useImageStatus, useLegends, useMyImages, useOverlayState } from './hooks';
import { isAway, statusText } from './tracker';
import { Counter } from './components/Counter';
import { HeldLegend } from './components/HeldLegend';
import { Settings } from './components/Settings';

interface Props {
  /** Mode démo de la page d'accueil : la run avance seule, rien n'est sauvegardé, pas de réglages. */
  demo: boolean;
  /** Clé personnelle (?k=) : les images envoyées depuis Mon overlay s'affichent. */
  myKey: string | null;
}

/**
 * Overlay OBS : source Navigateur 580 × 1000, fond transparent.
 * Clic droit sur la source > Interagir, puis clic sur le compteur pour ouvrir les réglages.
 */
export function Overlay({ demo, myKey }: Props) {
  const { state, update, reset } = useOverlayState(demo);
  const mine = useMyImages(myKey);
  const legends = useLegends(!demo);
  const [open, setOpen] = useState(false);
  const [runPulse, setRunPulse] = useState(0);
  const app = useRef<HTMLDivElement>(null);

  const pulseRun = useCallback(() => setRunPulse((n) => n + 1), []);
  const newRun = useCallback(() => { update((s) => ({ runs: s.runs + 1, room: 1 })); pulseRun(); }, [update, pulseRun]);
  const { snap, reconnect } = useAutoTrack(state, update, pulseRun, !demo);
  const status = snap ? statusText(snap, state) : null;   // null : premier passage pas encore fait

  const drop = (l: Legend) => update((s) => ({ lastImg: l.img, last: shortLegendName(l.name), leg: s.leg + 1 }));

  // couleur de la difficulté, utilisée par toute la feuille de style
  useEffect(() => { document.documentElement.style.setProperty('--c', COLORS[state.diff]); }, [state.diff]);
  // pour piloter la salle depuis la console d'OBS
  useEffect(() => {
    const w = window as unknown as { setRoom?: (n: number) => void };
    w.setRoom = (n) => update({ room: n });
    return () => { delete w.setRoom; };
  }, [update]);

  const dragon = dragonSources(state, mine);
  const back = useImageStatus(dragon.back);
  const heldSrc = cleanSrc(state.lastImg);
  // la légende tenue n'apparaît en « pop » que pour un drop, pas au chargement de la page
  const mounted = useRef(false);
  useEffect(() => { mounted.current = true; }, []);

  // « Seulement en songe » : le compteur s'efface hors des Songes (il reste cliquable, et revient quand les réglages sont ouverts)
  const away = !!snap && isAway(snap, state, Date.now());
  const wrapCls = ['wrap', back.loaded && 'has-drac', !state.fx && 'no-fx-w', state.clawLeg && 'claw-leg', away && 'away'];
  return (
    <div id="app" ref={app} className={open ? 'open' : undefined}>
      <div className={wrapCls.filter(Boolean).join(' ')} style={{ zoom: state.scale / 100 }} data-testid="wrap">
        {dragon.back && <img className="drac" src={dragon.back} alt="" onLoad={back.onLoad} onError={back.onError} />}
        <HeldLegend key={heldSrc} src={heldSrc} pop={mounted.current && state.fx} />
        {dragon.back && dragon.front && <img className="drac front" src={dragon.front} alt="" />}
        <Counter state={state} runPulse={runPulse} auto={!!status?.ok} onClick={demo ? undefined : () => setOpen((o) => !o)} />
      </div>
      {open && (
        <Settings
          state={state}
          update={update}
          legends={legends}
          sources={snap?.sources ?? []}
          status={status}
          onDrop={drop}
          onNewRun={newRun}
          onReconnect={reconnect}
          onClose={() => { setOpen(false); if (app.current) app.current.scrollTop = 0; }}
          onReset={reset}
        />
      )}
    </div>
  );
}
