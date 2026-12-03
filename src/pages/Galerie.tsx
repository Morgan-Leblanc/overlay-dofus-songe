import { useEffect, useState } from 'react';
import { applyDesign, fetchGallery, type Design, type OverlayKind } from '../lib/api';
import { storedKey } from '../lib/overlayKey';
import { DesignInfo, DesignView, Layout } from '../site/Layout';
import { ConfirmDialog } from '../site/ConfirmDialog';
import './forgemagie.css';

type Load = { status: 'loading' } | { status: 'ok'; designs: Design[] } | { status: 'error' };

const kindFromUrl = (): OverlayKind => (new URLSearchParams(location.search).get('o') === 'forge' ? 'forge' : 'songes');
const TEXTS = {
  songes: { intro: 'Les habillages créés par la communauté pour le compteur des Songes Infinis.', mine: '/reglages' },
  forge: { intro: "Les habillages créés par la communauté pour l'overlay de forgemagie : images autour de la carte, police et couleurs.", mine: '/reglages?o=forge' },
};

function UseButton({ design, mine, onAsk }: { design: Design; mine: string; onAsk: (d: Design) => Promise<boolean> }) {
  const [label, setLabel] = useState<string | null>(null);
  const use = async () => {
    const key = storedKey();
    if (!key) { location.href = mine; return; }
    if (!(await onAsk(design))) return;
    setLabel('Application…');
    try {
      await applyDesign(key, design.id);
      setLabel('Appliqué à ton overlay');
    } catch {
      setLabel('Échec, réessaie');
    }
    setTimeout(() => setLabel(null), 2500);
  };
  return <button disabled={label !== null} onClick={use}>{label ?? 'Utiliser ce design'}</button>;
}

/** Galerie des designs d'un overlay : Songes Infinis (par défaut) ou forgemagie (?o=forge). */
export function Galerie() {
  const [kind] = useState(kindFromUrl);
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [question, setQuestion] = useState<{ text: string; answer: (yes: boolean) => void } | null>(null);
  const t = TEXTS[kind];

  useEffect(() => {
    // chaque galerie dans le design de son overlay : nuit astrale pour les Songes, parchemin pour la forge
    document.documentElement.classList.toggle('theme-forge', kind === 'forge');
    document.documentElement.classList.toggle('theme-songes', kind === 'songes');
    fetchGallery(kind).then((designs) => setLoad({ status: 'ok', designs }), () => setLoad({ status: 'error' }));
  }, [kind]);

  const ask = (d: Design) => new Promise<boolean>((answer) =>
    setQuestion({ text: `Appliquer « ${d.name} » à ton overlay ? Tes images actuelles${d.style ? ', ta police et tes couleurs' : ''} seront remplacées.`, answer }));

  return (
    <Layout page={kind === 'forge' ? 'forge-galerie' : 'galerie'}>
      <h1>Galerie des designs</h1>
      <p className="muted">{t.intro} Choisis-en un pour ton overlay, ou propose le tien.</p>
      <div className="row" style={{ margin: '0 0 30px' }}><a className="btn" href={t.mine}>Proposer mon design</a></div>
      <div className="grid">
        {load.status === 'ok' && load.designs.map((d) => (
          <div className="design" key={d.id}>
            <DesignView design={{ ...d, kind }} />
            <DesignInfo design={d}><UseButton design={d} mine={t.mine} onAsk={ask} /></DesignInfo>
          </div>
        ))}
      </div>
      {load.status === 'ok' && !load.designs.length && (
        <p className="empty">Aucun design publié pour l'instant. Sois le premier : crée ton overlay, ajoute tes images et propose-les à la galerie.</p>
      )}
      {load.status === 'error' && <p className="empty">La galerie est indisponible pour le moment.</p>}
      <p className="muted" style={{ marginTop: 34 }}>Un design qui pose problème ? Signale-le à l'administrateur du site.</p>
      <ConfirmDialog
        text={question?.text ?? null}
        confirmLabel="Remplacer mes images"
        onAnswer={(yes) => { question?.answer(yes); setQuestion(null); }}
      />
    </Layout>
  );
}
