import { useEffect, useRef } from 'react';

/**
 * Fond de la page Mon overlay (onglet Multi) : la nuit des Songes à gauche, le parchemin de la forge à droite,
 * en transparence, qui se rejoignent en diagonale. Chaque calque défile à sa vitesse (parallaxe).
 */
export function MultiBackdrop() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const move = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => root.current?.style.setProperty('--sy', String(scrollY)));
    };
    move();
    addEventListener('scroll', move, { passive: true });
    return () => { cancelAnimationFrame(frame); removeEventListener('scroll', move); };
  }, []);
  return (
    <div className="multi-backdrop" ref={root} aria-hidden="true" data-testid="multi-backdrop">
      <div className="mb-layer mb-songes" />
      <div className="mb-layer mb-stars" />
      <div className="mb-layer mb-forge" />
      <div className="mb-layer mb-embers" />
      <div className="mb-seam" />
    </div>
  );
}
