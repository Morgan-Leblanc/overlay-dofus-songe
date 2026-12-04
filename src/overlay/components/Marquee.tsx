import { useLayoutEffect, useRef, useState } from 'react';

/** Vitesse du défilement, en pixels par seconde : très lent, pour se lire sans effort à l'antenne. */
const SPEED = 9;

/** Texte sur une ligne ; s'il dépasse sa case, il glisse très lentement jusqu'au bout puis revient. */
export function Marquee({ text, testId }: { text: string; testId?: string }) {
  const box = useRef<HTMLElement>(null);
  const inner = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0);

  useLayoutEffect(() => {
    const measure = () => {
      const b = box.current, i = inner.current;
      if (!b || !i) return;
      setShift(Math.max(0, Math.ceil(i.scrollWidth - b.clientWidth)));
    };
    measure();
    if (typeof ResizeObserver === 'undefined' || !box.current) return;
    const ro = new ResizeObserver(measure);
    ro.observe(box.current);
    return () => ro.disconnect();
  }, [text]);

  const moving = shift > 2;
  // aller + retour, avec une pause à chaque bout (gérée dans l'animation)
  const style = moving ? ({ '--shift': `-${shift}px`, '--dur': `${Math.max(8, (2 * shift) / SPEED / 0.7)}s` } as React.CSSProperties) : undefined;
  return (
    <b ref={box} className={'marquee' + (moving ? ' moving' : '')} data-testid={testId} title={text}>
      <span ref={inner} style={style}>{text}</span>
    </b>
  );
}
