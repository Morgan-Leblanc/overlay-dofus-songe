import { useEffect, type CSSProperties } from 'react';

/** Durée totale de l'apparition d'une légende droppée par le streamer (en ms) ; le CSS suit les mêmes étapes. */
export const BIG_DROP_MS = 5200;

export interface DropTarget { x: number; y: number; size: number }

interface Props {
  img: string;
  name: string;
  run: number;
  /** Centre et taille de l'endroit où la légende se range à la fin (griffes du dragon ou case « Dernier drop »), en px dans le compteur. */
  target: DropTarget;
  /** Centre et côté de la grande apparition, en px dans le compteur. */
  stage: DropTarget;
  onDone: () => void;
}

/**
 * Légende droppée par le streamer : elle surgit en grand en tournant au milieu de l'overlay, entourée de rayons,
 * puis se réduit et file se ranger là où elle restera affichée.
 */
export function BigDrop({ img, name, run, target, stage, onDone }: Props) {
  useEffect(() => {
    const id = setTimeout(onDone, BIG_DROP_MS);
    return () => clearTimeout(id);
  }, [onDone]);
  const vars = {
    '--sx': `${stage.x}px`, '--sy': `${stage.y}px`, '--ss': `${stage.size}px`,
    '--dx': `${target.x - stage.x}px`, '--dy': `${target.y - stage.y}px`, '--k': String(target.size / (stage.size * 0.62)),
    '--ms': `${BIG_DROP_MS}ms`,
  } as CSSProperties;
  return (
    <div className="bigdrop" style={vars} data-testid="bigdrop" aria-hidden="true">
      <div className="bd-rays" />
      <div className="bd-ring" />
      <div className="bd-fly">
        <div className="bd-spin">{img && <img src={img} alt="" />}</div>
      </div>
      <div className="bd-sparks">{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ '--a': `${i * 30}deg` } as CSSProperties} />)}</div>
      <div className="bd-name"><b>{name}</b>{run > 0 && <span>Run {run}</span>}</div>
    </div>
  );
}
