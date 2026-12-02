import { useEffect, useState } from 'react';
import { applyDesign, fetchGallery, type Design } from '../lib/api';
import { storedKey } from '../lib/overlayKey';
import { DesignInfo, DesignView, Layout } from '../site/Layout';
import { ConfirmDialog } from '../site/ConfirmDialog';

type Load = { status: 'loading' } | { status: 'ok'; designs: Design[] } | { status: 'error' };

function UseButton({ design, onAsk }: { design: Design; onAsk: (d: Design) => Promise<boolean> }) {
  const [label, setLabel] = useState<string | null>(null);
  const use = async () => {
    const key = storedKey();
    if (!key) { location.href = '/reglages'; return; }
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

export function Galerie() {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [question, setQuestion] = useState<{ text: string; answer: (yes: boolean) => void } | null>(null);

  useEffect(() => {
    fetchGallery().then((designs) => setLoad({ status: 'ok', designs }), () => setLoad({ status: 'error' }));
  }, []);

  const ask = (d: Design) => new Promise<boolean>((answer) =>
    setQuestion({ text: `Appliquer « ${d.name} » à ton overlay ? Tes images actuelles seront remplacées.`, answer }));

  return (
    <Layout page="galerie">
      <h1>Galerie des designs</h1>
      <p className="muted">Les habillages créés par la communauté pour le compteur des Songes Infinis. Choisis-en un pour ton overlay, ou propose le tien.</p>
      <div className="row" style={{ margin: '0 0 30px' }}><a className="btn" href="/reglages">Proposer mon design</a></div>
      <div className="grid">
        {load.status === 'ok' && load.designs.map((d) => (
          <div className="design" key={d.id}>
            <DesignView design={d} />
            <DesignInfo design={d}><UseButton design={d} onAsk={ask} /></DesignInfo>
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
