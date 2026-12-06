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

/** Aperçu du masque : un chat Dofus dont les lignes privées et de guilde sont recouvertes. */
function MaskPreview() {
  const lines: [string, string, boolean][] = [
    ['(Commerce) Nayz', 'Vends 500x Blé, mp', false],
    ['(Privé) de Cabalex', 'tu viens au donjon ?', true],
    ['', 'Vous avez obtenu 12 Blé.', false],
    ['(Guilde) Einolef', 'rdv à la percepteur', true],
    ['', 'Dofus Pourpre équipé.', false],
  ];
  return (
    <span className="w-mask">
      <span className="m-bar">Chat</span>
      {lines.map(([who, msg, hidden], i) => (
        <span key={i} className={'m-line' + (hidden ? ' hidden' : '') + (who ? '' : ' info')}>
          <i>[09:4{7 + (i > 2 ? 1 : 0)}]</i> {who && <b>{who} :</b>} {msg}
        </span>
      ))}
    </span>
  );
}

/** Un overlay = un monde : sa carte prend l'ambiance de l'overlay. */
function World({ o }: { o: OverlayEntry }) {
  return (
    <section className={'world ' + o.theme} data-testid={'overlay-' + o.id}>
      <div className="w-head">
        <a className="w-name" href={o.page}>{o.name}</a>
        {o.badge && <span className="w-badge">{o.badge}</span>}
      </div>
      <a className="w-demo" href={o.page} aria-hidden="true" tabIndex={-1}>
        {o.demo
          ? <LiveDemo src={o.demo} height={o.demoHeight} title={`Démonstration de l'overlay ${o.name}`} />
          : <MaskPreview />}
      </a>
      <p className="w-pitch">{o.pitch}</p>
      <ul className="w-tracks">{o.tracks.map((t) => <li key={t}>{t}</li>)}</ul>
      <div className="w-links">
        <a className="w-go" href={o.page}>Ouvrir</a>
        {o.setup && <a className="w-go" href={o.setup}>Mon overlay</a>}
      </div>
    </section>
  );
}

/** Page de garde : la promesse, tous les overlays et le masque du chat en cartes, puis la marche à suivre. */
export function Library() {
  return (
    <Layout page="home" bleed>
      <header className="cover-hero">
        <p className="kicker">Overlays Dofus · OBS</p>
        <h1>Des overlays qui lisent ton jeu</h1>
        <p className="lede">Songes Infinis, Forgemagie, Farm… chaque overlay suit ta partie tout seul, directement dans ta capture de jeu, et le masque du chat protège tes messages à l'antenne. Rien à installer.</p>
        <nav className="cover-chips" aria-label="Aller à">
          {OVERLAYS.map((o) => <a key={o.id} href={o.page}>{o.name}</a>)}
        </nav>
      </header>

      <h2 className="sr">Les overlays</h2>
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
        <p className="muted soon">Tu joues sur les deux overlays Songes et Forgemagie ? L'option <a href="/aide#multi">Multi</a> les réunit dans une seule source OBS.</p>
        <p className="muted soon">Il te manque un overlay pour ton stream ? D'autres arrivent : dis-nous lequel.</p>
      </div>
    </Layout>
  );
}
