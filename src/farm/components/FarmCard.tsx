import { useRef } from 'react';
import { progress, type FarmItem } from '../model';
import type { FarmStyle } from '../../lib/style';

const fmt = (n: number) => n.toLocaleString('fr-FR');

function Sack() {
  return (
    <svg className="sack" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 3.5h6l-1.6 3.2c3.9 1.5 6.6 5.2 6.6 9.1 0 3-2.4 4.7-8 4.7s-8-1.7-8-4.7c0-3.9 2.7-7.6 6.6-9.1Z" />
      <path className="tie" d="M8.6 7.2h6.8" />
    </svg>
  );
}

function Item({ item, look, since, lit }: { item: FarmItem; look: FarmStyle; since: number; lit: boolean }) {
  const p = progress(item);
  const done = p === 1;
  const goal = look.showGoal && item.goal > 0;
  // l'animation « +N » ne se joue que pour un gain arrivé pendant que la source est ouverte
  const gain = item.lastGain && item.lastGain.at > since ? item.lastGain : null;
  return (
    <li className={'farm-item' + (done && goal ? ' done' : '') + (lit ? ' lit' : '')} data-testid="farm-item">
      {look.showIcons && (
        <span className="ic">{item.img ? <img src={item.img} alt="" loading="lazy" /> : null}</span>
      )}
      <span className="nm">
        <span className="name" data-testid="farm-name">{item.name}</span>
        {look.showLevel && item.level > 0 && <small className="lvl">niv. {item.level}</small>}
      </span>
      <span className="ct" data-testid="farm-count">
        <b>{fmt(item.count)}</b>{goal && <i> / {fmt(item.goal)}</i>}
      </span>
      {goal && look.showBar && <span className="bar"><i style={{ width: `${Math.round((p ?? 0) * 100)}%` }} /></span>}
      {gain && look.fx && <span className="pop" key={gain.at} data-testid="farm-pop">+{fmt(gain.n)}</span>}
    </li>
  );
}

interface Props {
  items: FarmItem[];
  look: FarmStyle;
  auto: boolean;
  /** Items mis en valeur (dernier drop) : leur ligne s'éclaire, à sa place. */
  lit?: number[];
  /** Ouverture de la source : seuls les gains arrivés après s'animent. */
  since?: number;
  onClick?: () => void;
}

/** La carte affichée à l'antenne : les items suivis, leur compteur et leur objectif. */
export function FarmCard({ items, look, auto, lit, since: given, onClick }: Props) {
  const opened = useRef(Date.now()).current;
  const since = given ?? opened;
  const cls = ['panel', 'farm', look.theme, 'l-' + look.layout, !look.fx && 'no-fx', auto && 'is-auto'];
  return (
    <div className={cls.filter(Boolean).join(' ')} data-testid="farm-card" onClick={onClick}
      title={onClick ? 'Clique pour ouvrir les réglages' : undefined} style={onClick ? undefined : { cursor: 'default' }}>
      {look.title && (
        <div className="top">
          <Sack />
          <span className="title" data-testid="farm-title">{look.title}</span>
        </div>
      )}
      {items.length ? (
        <ul className="farm-list">{items.map((i) => <Item key={i.id} item={i} look={look} since={since} lit={!!lit?.includes(i.id)} />)}</ul>
      ) : (
        <p className="farm-empty" data-testid="farm-empty">Aucun item suivi{onClick ? ' : clique ici pour en ajouter.' : '.'}</p>
      )}
    </div>
  );
}
