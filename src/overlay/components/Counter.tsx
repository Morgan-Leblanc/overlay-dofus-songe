import { useEffect, useRef } from 'react';
import { FOUNTAINS, ROOMS, ROMAN, TIERS, cleanSrc, difficultyLabel, shortLegendName, tierIndex, tierLabel, type OverlayState } from '../model';
import { useFlash, useImageProbe, useImageStatus } from '../hooks';
import { Stars } from './Stars';
import { Marquee } from './Marquee';

/** Frise des 26 salles : un tube par palier, losanges pour les fontaines, rond pour le boss. */
export function Track({ room }: { room: number }) {
  return (
    <div className="track" data-testid="track">
      {TIERS.map((t, ti) => [
        ti > 0 && <span key={'gap' + ti} className="gap" />,
        ...Array.from({ length: t.to - t.from + 1 }, (_, i) => {
          const r = t.from + i;
          const cls = ['dot', FOUNTAINS.includes(r) && 'fountain', r === ROOMS && 'boss', r < room && 'done', r === room && 'now'];
          return <span key={r} data-room={r} className={cls.filter(Boolean).join(' ')} />;
        }),
      ])}
    </div>
  );
}

function StarIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2l2.6 6.6L21.5 9l-5.3 4.4 1.7 6.8L12 16.5 6.1 20.2l1.7-6.8L2.5 9l6.9-.4Z" fill="#ffcf5a" />
    </svg>
  );
}

interface CounterProps {
  state: OverlayState;
  /** Change à chaque nouvelle run détectée ou demandée : la case « Runs » clignote. */
  runPulse: number;
  /** Dernière légende droppée par quelqu'un du groupe : un reflet doré traverse le compteur et un bandeau la nomme. */
  groupDrop?: { id: number; img: string; name: string } | null;
  auto: boolean;
  onClick?: () => void;
}

/** Le compteur affiché à l'antenne. */
export function Counter({ state, runPulse, groupDrop = null, auto, onClick }: CounterProps) {
  const [runsRef, flashRuns] = useFlash<HTMLDivElement>();
  const [legRef, flashLeg] = useFlash<HTMLDivElement>();
  const [lastRef, flashLast] = useFlash<HTMLDivElement>();
  const [chestsRef, flashChests] = useFlash<HTMLDivElement>();

  // une case clignote quand sa valeur monte (sauf au chargement)
  const prev = useRef<Pick<OverlayState, 'leg' | 'last' | 'chests'> | null>(null);
  useEffect(() => {
    const p = prev.current;
    if (p && state.fx) {
      if (state.leg > p.leg) flashLeg();
      if (state.last !== p.last && state.last) flashLast();
      if (state.chests > p.chests) flashChests();
    }
    prev.current = { leg: state.leg, last: state.last, chests: state.chests };
  }, [state.leg, state.last, state.chests, state.fx, flashLeg, flashLast, flashChests]);
  useEffect(() => { if (runPulse) flashRuns(); }, [runPulse, flashRuns]);

  const bgSrc = cleanSrc(state.bgImg);
  const hasBg = useImageProbe(bgSrc);
  const iconSrc = cleanSrc(state.lastImg);
  const icon = useImageStatus(iconSrc);
  const ti = tierIndex(state.room);

  const cls = ['panel', hasBg && 'has-bg', !state.showLeg && 'hide-leg', !state.showLast && 'hide-last',
    !state.showChests && 'hide-chests', !state.fx && 'no-fx', auto && 'is-auto'];
  return (
    <div
      className={cls.filter(Boolean).join(' ')}
      data-testid="panel"
      title={onClick ? 'Clique pour ouvrir les réglages' : undefined}
      style={onClick ? undefined : { cursor: 'default' }}
      onClick={onClick}
    >
      {groupDrop && state.fx && <span key={'s' + groupDrop.id} className="sweep" data-testid="sweep" aria-hidden="true" />}
      {groupDrop && state.fx && (
        <div key={'t' + groupDrop.id} className="group-toast" data-testid="group-toast" aria-hidden="true">
          <span className="gt-icon">{groupDrop.img && <img src={groupDrop.img} alt="" />}</span>
          <span className="gt-txt"><small>Légende dans le groupe</small><b>{groupDrop.name}</b></span>
        </div>
      )}
      <div className="bg" style={hasBg ? { backgroundImage: `url("${bgSrc}")` } : undefined} />
      <Stars fx={state.fx} />
      <div className="top">
        <svg className="moon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20 14.5A9 9 0 0 1 9.5 4 9 9 0 1 0 20 14.5Z" fill="#fff" /><circle cx="17.5" cy="5.5" r="1.3" fill="#fff" />
        </svg>
        <span className="title">Songes infinis</span>
        <span className="diff" data-testid="diff">{difficultyLabel(state)}</span>
      </div>
      <div className="main">
        <span className="room" data-testid="room">{state.room}</span><span className="of">/ {ROOMS}</span>
        <div className="tier"><small data-testid="tier-n">{tierLabel(state.room)}</small><b data-testid="tier">{TIERS[ti].name}</b></div>
      </div>
      <Track room={state.room} />
      <div className="ticks">{ROMAN.map((r) => <span key={r}>{r}</span>)}</div>
      <div className="stats">
        <div className="cell runs" ref={runsRef}><small>Runs</small><b data-testid="runs">{state.runs}</b></div>
        <div className="cell leg" ref={legRef}>
          <small>Légendes</small>
          <b data-testid="leg">{state.leg}{state.legTotal > 0 && <i> / {state.legTotal}</i>}</b>
        </div>
        <div className="cell last" ref={lastRef}>
          <div className={'icon' + (icon.loaded ? ' has' : '')}>
            {iconSrc && <img src={iconSrc} alt="" onLoad={icon.onLoad} onError={icon.onError} />}
            <StarIcon />
          </div>
          <div className="txt"><small>Dernier drop</small><Marquee testId="last" text={shortLegendName(state.last) || '—'} />
            {state.lastRun > 0 && shortLegendName(state.last) && <span className="run-pill" data-testid="last-run">Run {state.lastRun}</span>}</div>
        </div>
        <div className="cell chests" ref={chestsRef}><small>{state.chestLabel || 'Coffres'}</small><b data-testid="chests">{state.chests}</b></div>
      </div>
    </div>
  );
}
