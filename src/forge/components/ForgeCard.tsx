import { useEffect, useRef } from 'react';
import { useFlash } from '../../overlay/hooks';
import { jetPercent, type ForgeState } from '../model';
import type { ForgeLine } from '../parse';
import { ago } from '../hooks';

function Anvil() {
  return (
    <svg className="anvil" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M2.5 7.5h13.5c0 2.6 2 4 5.5 4v1.6c-2.6 0-4.3.9-5 2.4l1.2 3H6.3l1.3-3.2C5.4 14.2 3.6 12.3 2.5 9.8Z" />
    </svg>
  );
}

function Line({ line }: { line: ForgeLine }) {
  const ratio = line.max ? Math.min(1, line.value / line.max) : 1;
  const unit = line.pct ? '%' : '';
  return (
    <li className={line.exo ? 'exo' : undefined} data-testid="forge-line">
      <span className="v">{line.value}{unit}</span>
      <span className="n">{line.stat}</span>
      <span className="bar"><i style={{ width: `${Math.round(ratio * 100)}%` }} /></span>
      <span className="m">{line.exo ? 'exo' : line.max != null ? `${line.max}${unit}` : ''}</span>
    </li>
  );
}

interface Props {
  state: ForgeState;
  now: number;
  auto: boolean;
  onClick?: () => void;
}

/** La carte affichée à l'antenne : l'objet, son jet, les runes, et le dernier exo passé. */
export function ForgeCard({ state, now, auto, onClick }: Props) {
  const [runesRef, flashRunes] = useFlash<HTMLDivElement>();
  const [exoRef, flashExo] = useFlash<HTMLDivElement>();
  const prev = useRef<{ runes: number; at: number } | null>(null);
  useEffect(() => {
    const p = prev.current;
    if (p && state.fx) {
      if (state.runes > p.runes) flashRunes();
      if ((state.lastExo?.at ?? 0) > p.at) flashExo();
    }
    prev.current = { runes: state.runes, at: state.lastExo?.at ?? 0 };
  }, [state.runes, state.lastExo, state.fx, flashRunes, flashExo]);

  const jet = jetPercent(state.lines);
  const lines = state.lines.slice(0, state.maxLines);
  const cls = ['panel', 'forge', state.theme, !state.fx && 'no-fx', auto && 'is-auto'];
  const cells = state.showRunes || state.showExos || state.showLastExo;
  return (
    <div className={cls.filter(Boolean).join(' ')} data-testid="forge-card" onClick={onClick}
      title={onClick ? 'Clique pour ouvrir les réglages' : undefined} style={onClick ? undefined : { cursor: 'default' }}>
      <div className="top">
        <Anvil />
        <span className="title" data-testid="title">{state.title}</span>
        {state.showReliquat && state.reliquat != null && <span className="diff" data-testid="reliquat">Reliquat {state.reliquat.toLocaleString('fr-FR')}</span>}
      </div>
      <div className="main">
        <span className="item" data-testid="item">{state.item || (state.lines.length ? 'Objet en forgemagie' : 'En attente de la forge…')}</span>
        {state.showJet && jet != null && <div className="tier"><small>Jet</small><b data-testid="jet">{jet} %</b></div>}
      </div>
      {state.showLines && lines.length > 0 && <ul className="lines">{lines.map((l) => <Line key={l.stat + l.pct} line={l} />)}</ul>}
      {cells && <div className="stats">
        {state.showRunes && <div className="cell runs" ref={runesRef}><small>Runes</small><b data-testid="runes">{state.runes}</b></div>}
        {state.showExos && <div className="cell runs"><small>Exos</small><b data-testid="exos">{state.exoCount}</b></div>}
        {state.showLastExo && <div className="cell last" ref={exoRef}>
          <div className={'icon' + (state.lastExo ? ' lit' : '')}>
            <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 2l2.6 6.6L21.5 9l-5.3 4.4 1.7 6.8L12 16.5 6.1 20.2l1.7-6.8L2.5 9l6.9-.4Z" fill="#7fd0ff" />
            </svg>
          </div>
          <div className="txt">
            <small>Dernier exo{state.lastExo ? ' · ' + ago(state.lastExo.at, now) : ''}</small>
            <b data-testid="last-exo">{state.lastExo?.label || '—'}</b>
            {state.lastExo && <span className="sub" data-testid="last-exo-item">sur {state.lastExo.item || 'un objet inconnu'}</span>}
          </div>
        </div>}
      </div>}
    </div>
  );
}

/** Annonce plein cadre d'un exo passé ; la clé change à chaque exo pour rejouer l'animation. */
export function ExoBurst({ label }: { label: string }) {
  return (
    <div className="exo-burst" role="status" data-testid="exo-burst">
      <small>Exo passé !</small>
      <b>{label}</b>
    </div>
  );
}
