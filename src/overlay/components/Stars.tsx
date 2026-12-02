import { useEffect, useRef } from 'react';

interface Star { x: number; y: number; r: number; p: number; s: number }
const makeStars = (): Star[] =>
  Array.from({ length: 46 }, () => ({ x: Math.random(), y: Math.random(), r: 0.5 + Math.random() * 1.3, p: Math.random() * 6.3, s: 0.6 + Math.random() * 1.6 }));

/** Étoiles qui scintillent derrière le compteur (fixes quand les animations sont coupées). */
export function Stars({ fx }: { fx: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const fxRef = useRef(fx);
  fxRef.current = fx;

  useEffect(() => {
    const cv = canvas.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx) return;   // pas de canvas (tests)
    const stars = makeStars();
    let raf = 0;
    const draw = (now: number) => {
      const box = cv.parentElement!;
      const w = box.offsetWidth, h = box.offsetHeight;
      if (cv.width !== w * 2 || cv.height !== h * 2) { cv.width = w * 2; cv.height = h * 2; }
      const t = now / 1000;
      ctx.setTransform(2, 0, 0, 2, 0, 0);
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        const a = fxRef.current ? 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(t * s.s + s.p)) : 0.5;
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h, s.r, 0, 6.3);
        ctx.fillStyle = `rgba(255,255,255,${a})`;
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  return <canvas className="stars" ref={canvas} />;
}
