import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { fetchGallery, type Design } from '../../lib/api';
import { TIERS, ROOMS } from '../../overlay/model';
import { DesignInfo, DesignView, Layout } from '../../site/Layout';
import '../home.css';

const OVERLAY_W = 580, OVERLAY_H = 312;

/** Jauge des 26 salles sur le bord gauche : elle se remplit quand on descend dans la page. */
export function Gauge() {
  const [room, setRoom] = useState(1);
  const ticks = useRef<(HTMLElement | null)[]>([]);
  const [labelTop, setLabelTop] = useState(0);
  useEffect(() => {
    const fill = () => {
      const max = document.documentElement.scrollHeight - innerHeight;
      setRoom(Math.min(ROOMS, 1 + Math.floor((max > 0 ? scrollY / max : 0) * ROOMS)));
    };
    fill();
    addEventListener('scroll', fill, { passive: true });
    return () => removeEventListener('scroll', fill);
  }, []);
  useEffect(() => { setLabelTop((ticks.current[room - 1]?.offsetTop ?? 4) - 4); }, [room]);
  const tier = TIERS.find((t) => room >= t.from && room <= t.to)!;
  return (
    <div className="gauge" aria-hidden="true" data-testid="gauge">
      {TIERS.map((t, ti) => [
        ti > 0 && <i key={'gap' + ti} className="gap" />,
        ...Array.from({ length: t.to - t.from + 1 }, (_, i) => {
          const r = t.from + i;
          return <i key={r} ref={(el) => { ticks.current[r - 1] = el; }} className={r < room ? 'on' : r === room ? 'now' : undefined} />;
        }),
      ])}
      <b style={{ top: labelTop }}>Salle {room}, {tier.name}</b>
    </div>
  );
}

/** Largeur disponible d'un élément, suivie au redimensionnement de la fenêtre. */
function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(OVERLAY_W);
  useEffect(() => {
    const measure = () => { if (ref.current) setW(ref.current.clientWidth); };
    measure();
    addEventListener('resize', measure);
    return () => removeEventListener('resize', measure);
  }, []);
  return [ref, w] as const;
}

/** La vraie démo du compteur (/overlay?demo=1), réduite pour tenir dans sa colonne. */
function HeroDemo() {
  const [ref, w] = useWidth<HTMLDivElement>();
  const k = Math.min(1, w / OVERLAY_W);
  return (
    <div className="stage" ref={ref}>
      <svg viewBox="0 0 600 440" preserveAspectRatio="none" aria-hidden="true">
        <path d="M30 60L150 22L290 48L430 14L570 70M570 70L590 220L540 400M30 60L8 230L70 410L250 432L420 404L540 400" />
        {[[30, 60, 3.5], [150, 22, 2.5], [290, 48, 3], [430, 14, 4], [570, 70, 3], [590, 220, 2.5], [540, 400, 3.5], [420, 404, 2.5], [250, 432, 3], [70, 410, 4], [8, 230, 2.5]]
          .map(([cx, cy, r]) => <circle key={cx + '-' + cy} cx={cx} cy={cy} r={r} />)}
      </svg>
      <div className="fit" style={{ width: OVERLAY_W * k, height: OVERLAY_H * k }}>
        <iframe src="/overlay?demo=1" title="Démonstration du compteur : une run qui avance salle après salle" loading="eager" tabIndex={-1}
          style={{ transform: `scale(${k})` }} />
      </div>
    </div>
  );
}

const EGG_COLORS = [['#ff8a3c', '#b3261e'], ['#d6e04f', '#5a6b12'], ['#9fd8ff', '#2b6f8f'], ['#ff5a4a', '#5e1410'], ['#aef3ff', '#1f8a93'], ['#ffb347', '#c2410c'],
  ['#e6b8c9', '#6b3a4a'], ['#ffffff', '#5b6b80'], ['#ffc87a', '#7a3d10'], ['#d8ffb0', '#6fae4a'], ['#fff1cf', '#d9a86a'], ['#ffe07a', '#b27d0a']];

/** Un œuf dessiné en CSS, remplacé par /oeufs/N.png quand l'image existe. */
function Egg({ n, c1, c2 }: { n: number; c1: string; c2: string }) {
  const [has, setHas] = useState(false);
  return (
    <span className={has ? 'has' : undefined} style={{ '--c1': c1, '--c2': c2 } as CSSProperties}>
      <img src={`/oeufs/${n}.png`} alt="" style={has ? undefined : { display: 'none' }} onLoad={() => setHas(true)} />
    </span>
  );
}

function ObsPreview() {
  const [ref, w] = useWidth<HTMLDivElement>();
  return (
    <div className="obs">
      <div className="bar"><i /><i /><i /><em>Logiciel de stream · scène Dofus</em></div>
      <div className="view">
        <div className="floor" /><div className="game">Ta capture de jeu</div>
        <div className="read">Profondeur 5<small>Palier II · Paradoxe 2</small></div>
        <div className="cam">Ta cam</div>
        <div className="ov" ref={ref}>
          <iframe src="/overlay?demo=1" title="Le compteur posé sur une scène de stream" loading="lazy" tabIndex={-1} style={{ transform: `scale(${w / OVERLAY_W})` }} />
        </div>
      </div>
      <div className="docks">
        <div><b>Scènes</b><span className="sel">Dofus</span><span>Pause</span></div>
        <div><b>Sources</b><span className="sel">Songes Infinis (navigateur)</span><span>Cam</span><span>Capture de jeu</span></div>
        <div><b>Commandes</b><span className="live">● En direct</span><span>Serveur WebSocket activé</span></div>
      </div>
    </div>
  );
}

/** Les trois derniers designs de la galerie. */
function LatestDesigns() {
  const [designs, setDesigns] = useState<Design[] | null>(null);
  useEffect(() => { fetchGallery().then((d) => setDesigns(d.slice(0, 3)), () => setDesigns([])); }, []);
  return (
    <>
      <div className="grid">
        {designs?.map((d) => (
          <a key={d.id} className="design" href="/galerie" style={{ textDecoration: 'none', color: 'inherit' }}>
            <DesignView design={d} />
            <DesignInfo design={d} />
          </a>
        ))}
      </div>
      {designs && !designs.length && <p className="empty">La galerie attend son premier design. <a href="/reglages">Propose le tien</a>.</p>}
    </>
  );
}

const FOLLOWS: [string, string][] = [
  ['La salle, sur 26', 'Lue dans le bandeau du jeu, en haut à gauche.'],
  ['Le palier', 'Des Pensées oniriques aux Abstractions chimériques.'],
  ['La difficulté', 'Rêve, Paradoxe ou Cauchemar, avec son niveau.'],
  ['Les runs', 'Une nouvelle run est comptée dès que la profondeur repart de 1.'],
  ['Les légendes', 'Le total, et la dernière droppée avec son icône.'],
  ['Les coffres', 'Un bouton, un de plus.'],
];

export function Home() {
  return (
    <>
      <Gauge />
      <Layout page="home">
        <section className="hero">
          <div>
            <h1>Ta run des Songes <span>en direct sur ton stream</span></h1>
            <p className="lede">Un compteur pour OBS qui lit la salle, le palier et la difficulté directement dans ta capture de jeu. Rien à installer.</p>
            <div className="row"><a className="btn" href="/reglages">Créer mon overlay</a><a className="btn alt" href="/galerie">Voir les designs</a></div>
          </div>
          <HeroDemo />
        </section>

        <div className="eggs" aria-hidden="true">
          {EGG_COLORS.map(([c1, c2], i) => <Egg key={i} n={i + 1} c1={c1} c2={c2} />)}
        </div>

        <h2>Ce que ça donne dans OBS</h2>
        <ObsPreview />

        <h2>Trois gestes, une fois pour toutes</h2>
        <ol className="steps">
          <li><b>Crée ton overlay</b><span>Tu indiques tes personnages, et tu reçois ton adresse personnelle pour OBS.</span></li>
          <li><b>Colle l'adresse dans OBS</b><span>Une source Navigateur, 580 par 1000. Le compteur apparaît sur ta scène.</span></li>
          <li><b>Active le serveur WebSocket d'OBS</b><span>Dans le menu Outils, puis colle son mot de passe dans le compteur. <a href="/aide">Le pas-à-pas</a>.</span></li>
        </ol>

        <h2>Ce que le compteur suit</h2>
        <dl className="follows">
          {FOLLOWS.map(([t, d]) => <div key={t}><dt>{t}</dt><dd>{d}</dd></div>)}
        </dl>

        <div className="more"><h2>Habille-le à ta façon</h2><a href="/galerie">Toute la galerie</a></div>
        <p className="muted">Ajoute ta propre image autour du compteur, ou prends un design proposé par un autre joueur.</p>
        <LatestDesigns />
      </Layout>
    </>
  );
}
