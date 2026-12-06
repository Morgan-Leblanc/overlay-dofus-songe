import { useMemo, useState, type CSSProperties } from 'react';
import type { FarmItem } from '../model';
import { HERO_SIZE, vitrineSlots } from '../vitrine';
import { withHero } from '../highlight';

interface Props {
  items: FarmItem[];
  theme: string;
  fx: boolean;
  /** Ouverture de la source : seul un gain arrivé après fait « sauter » les images de l'item. */
  since: number;
  /** Items mis en valeur (dernier drop) : leurs images s'éclairent. */
  lit?: number[];
  /** Item mis en valeur qui prend la place centrale (sinon : le premier suivi). */
  hero?: number | null;
}

/**
 * Vitrine décorative au-dessus de la carte Farm (option de l'atelier) : les images DofusDB des items suivis,
 * disposées en éventail autour d'un item vedette, à la manière du dragon des Songes. Rien à régler de plus.
 * Une image qui ne charge pas est retirée (l'éventail se recompose sans elle).
 */
export function Vitrine({ items, theme, fx, since, lit, hero }: Props) {
  const [bad, setBad] = useState<ReadonlySet<string>>(() => new Set());
  const [ok, setOk] = useState<ReadonlySet<string>>(() => new Set());
  const usable = useMemo(() => items.filter((i) => i.img && !bad.has(i.img)), [items, bad]);
  const slots = useMemo(() => vitrineSlots(withHero(usable, hero)), [usable, hero]);
  if (!slots.length) return null;
  const add = (set: ReadonlySet<string>, src: string) => (set.has(src) ? set : new Set(set).add(src));
  return (
    <div className={'vitrine ' + theme + (fx ? '' : ' still')} data-testid="vitrine" aria-hidden="true">
      <span className="v-floor" />
      {slots.map((s) => {
        const gain = s.item.lastGain && s.item.lastGain.at > since ? s.item.lastGain : null;
        // même boîte pour toutes, réduite : une image qui change de place glisse (transform seulement)
        const style = {
          width: HERO_SIZE, height: HERO_SIZE, marginLeft: -HERO_SIZE / 2, marginTop: -HERO_SIZE / 2, zIndex: s.z,
          transform: `translate(${s.x}px, ${s.y}px) rotate(${s.rot}deg) scale(${s.size / HERO_SIZE})`, '--delay': `${s.delay}s`,
        } as CSSProperties;
        const cls = ['v-slot', s.hero && 'hero', s.echo && 'echo', ok.has(s.item.img) && 'ok', !s.echo && lit?.includes(s.item.id) && 'lit'];
        return (
          <div key={s.key} className={cls.filter(Boolean).join(' ')} style={style} data-testid="vitrine-slot">
            <div className="v-float">
              <span className="v-halo" />
              <div className={'v-pop' + (gain && fx ? ' on' : '')} key={gain && fx ? gain.at : 0}>
                <img src={s.item.img} alt="" loading="lazy" decoding="async" draggable={false}
                  onLoad={() => setOk((o) => add(o, s.item.img))} onError={() => setBad((b) => add(b, s.item.img))} />
              </div>
              <i /><i /><i />
            </div>
          </div>
        );
      })}
    </div>
  );
}
