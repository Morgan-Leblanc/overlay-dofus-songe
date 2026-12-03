import { Layout } from '../site/Layout';
import { useCopy } from '../site/useCopy';
import { LiveDemo } from './Library';
import './forgemagie.css';

/** Ce que l'overlay montre à l'antenne. */
const SHOWS: [string, string, string][] = [
  ['item', "L'objet et son jet", 'Le nom de l’objet et le pourcentage du jet parfait, ligne par ligne, avec une barre jusqu’au max.'],
  ['rune', 'Les runes passées', 'Chaque rune qui fait bouger une ligne est comptée. Le reliquat s’affiche à côté.'],
  ['burst', "L'annonce d'exo", 'Un sceau bleu éclate au milieu de la carte quand un exo qui compte passe. Impossible à rater.'],
  ['last', 'Le dernier exo', 'Il reste affiché, avec l’objet sur lequel il est passé et depuis combien de temps.'],
];

const EXOS: [string, string][] = [['PA', 'dès 1'], ['PM', 'dès 1'], ['PO', 'dès 1'], ['% Dommages distance', 'dès 2 %'], ['% Dommages aux sorts', 'dès 2 %']];



function Icon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    item: 'M12 3l7 4v6c0 4-3 7-7 8-4-1-7-4-7-8V7Z',
    rune: 'M12 2l6 5-2 13H8L6 7Zm0 5v9m-3-6h6',
    burst: 'M12 2l2.2 6.3L21 9l-5.2 4.2L17.6 20 12 16.3 6.4 20l1.8-6.8L3 9l6.8-.7Z',
    last: 'M12 4a8 8 0 1 0 8 8M12 8v4l3 2M17 3v4h4',
  };
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} /></svg>;
}

/** Présentation et installation de l'overlay de forgemagie : ambiance atelier (bois, braises, parchemin). */
export function Forgemagie() {
  const url = location.origin + '/forge';
  const [copyLabel, copy] = useCopy("Copier l'adresse de démo");

  return (
    <Layout page="forgemagie">
      <section className="fg-hero">
        <div>
          <h1>Ta forgemagie en direct sur ton stream</h1>
          <p className="lede">Tes viewers suivent chaque rune : l'objet, son jet, le reliquat. Et quand un exo PA, PM ou PO passe, tout le monde le voit.</p>
          <div className="row">
            <a className="btn" href="/reglages?o=forge">Créer mon overlay</a>
            <button type="button" className="ghost" onClick={() => copy(url)}>{copyLabel}</button>
          </div>
          <p className="fine">Gratuit, rien à installer : l'overlay lit ta fenêtre de forgemagie dans OBS.</p>
        </div>
        <div className="pinned">
          <LiveDemo src="/forge?demo=1" height={430} title="Démonstration de l'overlay de forgemagie : des runes passent, puis un exo PM" />
          <span className="seal" aria-hidden="true" />
        </div>
      </section>

      <h2>Ce que voient tes viewers</h2>
      <div className="fg-cards">
        {SHOWS.map(([icon, title, text]) => (
          <article key={icon} className="sheet">
            <Icon name={icon} />
            <h3>{title}</h3>
            <p>{text}</p>
          </article>
        ))}
      </div>

      <h2>Les exos qui déclenchent l'annonce</h2>
      <p className="muted">Dans la fenêtre de forgemagie, une ligne écrite en bleu, c'est un exo. Par défaut, l'overlay ne fête que ceux qui comptent ; tu choisis la liste et les seuils.</p>
      <ul className="seals">
        {EXOS.map(([s, d]) => <li key={s}><b>{s}</b><span>{d}</span></li>)}
      </ul>

    </Layout>
  );
}
