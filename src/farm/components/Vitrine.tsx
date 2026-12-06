import { useMemo, useState, type CSSProperties } from 'react';
import type { FarmItem } from '../model';
import { vitrineSlots } from '../vitrine';

interface Props {
  items: FarmItem[];
  theme: string;
  fx: boolean;
  /** Ouverture de la source : seul un gain arrivé après fait « sauter » les images de l'item. */
  since: number;
}

/**
 * Vitrine décorative au-dessus de la carte Farm (option de l'atelier) : les images DofusDB des items suivis,
 * disposées en éventail autour d'un item vedette, à la manière du dragon des Songes. Rien à régler de plus.
 * Une image qui ne charge pas est retirée (l'éventail se recompose sans elle).
 */
export function Vitrine({ items, theme, fx, since }: Props) {
  const [bad, setBad] = useState<ReadonlySet<string>>(() => new Set());
  const [ok, setOk] = useState<ReadonlySet<string>>(() => new Set());
  const usable = useMemo(() => items.filter((i) => i.img && !bad.has(i.img)), [items, bad]);
  const slots = useMemo(() => vitrineSlots(usable), [usable]);
  if (!slots.length) return null;
  const add = (set: ReadonlySet<string>, src: string) => (set.has(src) ? set : new Set(set).add(src));
  return (
    <div className={'vitrine ' + theme + (fx ? '' : ' still')} data-testid="vitrine" aria-hidden="true">
      <span className="v-floor" />
      {slots.map((s) => {
        const gain = s.item.lastGain && s.item.lastGain.at > since ? s.item.lastGain : null;
        const style = {
          width: s.size, height: s.size, marginLeft: -s.size / 2, marginTop: -s.size / 2, zIndex: s.z,
          transform: `translate(${s.x}px, ${s.y}px) rotate(${s.rot}deg)`, '--delay': `${s.delay}s`,
        } as CSSProperties;
        const cls = ['v-slot', s.hero && 'hero', s.echo && 'echo', ok.has(s.item.img) && 'ok'];
        return (
          <div key={s.key} className={cls.filter(Boolean).join(' ')} style={style} data-testid="vitrine-slot">
            <div className="v-float">
              <div className={'v-pop' + (gain && fx ? ' on' : '')} key={gain && fx ? gain.at : 0}>
                <img src={s.item.img} alt="" loading="lazy" decoding="async" draggable={false}
                  onLoad={() => setOk((o) => add(o, s.item.img))} onError={() => setBad((b) => add(b, s.item.img))} />
              </div>
              {s.hero && <><i /><i /><i /></>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
