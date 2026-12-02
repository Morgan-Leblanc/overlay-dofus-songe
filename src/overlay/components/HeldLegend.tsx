import { useState } from 'react';
import { useImageStatus } from '../hooks';

interface Props {
  src: string;
  /** Jouer l'apparition (« pop ») une fois l'image chargée : vrai pour un drop, faux au chargement de la page. */
  pop: boolean;
}

/**
 * La dernière légende tenue entre les griffes du dragon (option « Légende dans les griffes »).
 * Le parent lui donne une `key` par image : chaque nouveau drop remonte le composant et rejoue l'apparition.
 */
export function HeldLegend({ src, pop }: Props) {
  const img = useImageStatus(src);
  const [animate] = useState(pop);
  const cls = ['held', img.loaded && 'has', img.loaded && animate && 'pop'];
  return (
    <div className={cls.filter(Boolean).join(' ')} data-testid="held">
      {src && <img src={src} alt="" onLoad={img.onLoad} onError={img.onError} />}
      <i /><i /><i />
    </div>
  );
}
