import { useEffect, useRef, useState } from 'react';
import { OVERLAYS, type OverlayEntry } from '../site/catalog';
import { Layout } from '../site/Layout';
import './library.css';

const OVERLAY_W = 580;

/** La vraie démo d'un overlay (iframe 580 px de large), réduite à la largeur de sa case. */
export function LiveDemo({ src, height, title }: { src: string; height: number; title: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(OVERLAY_W);
  useEffect(() => {
    const measure = () => { if (ref.current) setW(ref.current.clientWidth); };
    measure();
    addEventListener('resize', measure);
    return () => removeEventListener('resize', measure);
  }, []);
  const k = Math.min(1, w / OVERLAY_W);
  return (
    <div className="live" ref={ref} style={{ height: height * k }}>
      <iframe src={src} title={title} tabIndex={-1} loading="lazy" style={{ width: OVERLAY_W, height, transform: `scale(${k})` }} />
    </div>
  );
}

/** Un overlay = un monde : son panneau prend l'ambiance de l'overlay, et s'élargit quand on le survole. */
function World({ o }: { o: OverlayEntry }) {
  return (
    <section className={'world ' + o.theme} data-testid={'overlay-' + o.id}>
      <a className="w-name" href={o.page}>{o.name}</a>
      <a className="w-demo" href={o.page} aria-hidden="true" tabIndex={-1}>
        <LiveDemo src={o.demo} height={o.demoHeight} title={`Démonstration de l'overlay ${o.name}`} />
      </a>
      <p className="w-pitch">{o.pitch}</p>
      <div className="w-links">
        <a className="w-go" href={o.page}>Ouvrir</a>
        <a className="w-go" href={o.setup}>Mon overlay</a>
      </div>
    </section>
  );
}

/** Page de garde : deux mondes côte à côte, un par overlay ; le rail du lanceur à gauche. */
export function Library() {
  return (
    <Layout page="home" bleed>
      <h1 className="sr">Des overlays OBS qui lisent ton jeu</h1>
      <div className="worlds">
        {OVERLAYS.map((o) => <World key={o.id} o={o} />)}
      </div>
      <div className="cover-how">
        <h2>Comment ça marche</h2>
        <ol className="steps">
          <li><b>Choisis un overlay</b><span>Et crée ton adresse personnelle depuis « Mon overlay ».</span></li>
          <li><b>Colle l'adresse dans OBS</b><span>En source Navigateur, 580 × 1000.</span></li>
          <li><b>Active le serveur WebSocket d'OBS</b><span>Une fois par PC, pour tous les overlays. <a href="/aide">Le pas-à-pas</a>.</span></li>
        </ol>
        <h2 className="tools-title">Les outils</h2>
        <a className="tool" href="/masque-chat">
          <span className="tool-ic" aria-hidden="true">
            <svg viewBox="0 0 24 24"><path d="M4 5h16v11H9l-5 4Z" /><path d="M8 9h8M8 12.5h5" /><path d="M3 3l18 18" /></svg>
          </span>
          <span><b>Masque du chat</b><span>Cache à l'antenne tes messages privés, de guilde ou d'alliance, d'après leur couleur. Un filtre OBS, sans délai.</span></span>
        </a>
        <p className="muted soon">Il te manque un overlay pour ton stream ? D'autres arrivent : dis-nous lequel.</p>
      </div>
    </Layout>
  );
}
